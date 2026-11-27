-- Additive, Quiver-only. Run first on a disposable database. No source captures
-- or swfa tables are modified. No coefficient or classification is activated.
create table public.quiver_calculation_state (
  singleton boolean primary key default true check(singleton),
  source_version bigint not null default 0
);
insert into public.quiver_calculation_state values(true,0);

create table public.quiver_source_assignments (
  source_fingerprint text primary key,
  source_url text not null,
  issue_id text not null references public.quiver_data_quality(issue_id),
  event_key text not null references public.quiver_events(event_key),
  event_date date not null,
  member_number char(6) not null references public.quiver_members(member_number),
  source_evidence jsonb not null,
  reason text not null check(length(btrim(reason))>=8),
  actor_user_id uuid not null references auth.users(id),
  verified_at timestamptz not null default now(),
  version_id uuid not null unique,
  algorithm_version text not null default 'quiver-intelligence-1'
);
-- Append-only commands pass through the existing prepare/review/commit RPCs.
create table public.quiver_match_changes (
  change_id uuid primary key,
  operation text not null check(operation in ('assign','rollback')),
  issue_id text not null references public.quiver_data_quality(issue_id),
  event_key text,
  event_date date,
  member_number char(6),
  expected_version uuid,
  reason text not null check(length(btrim(reason))>=8),
  evidence jsonb not null,
  before_value jsonb,
  after_value jsonb,
  actor_user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.quiver_classification_versions (
  mapping_id uuid primary key,
  event_key text not null references public.quiver_events(event_key),
  round_name text not null check(length(btrim(round_name))>0),
  competition_division text not null check(length(btrim(competition_division))>0),
  effective_from date not null,
  effective_to date check(effective_to>=effective_from),
  source_reference text not null check(length(btrim(source_reference))>=8),
  reason text not null check(length(btrim(reason))>=8),
  original_values jsonb not null default '{}'::jsonb,
  supersedes uuid references public.quiver_classification_versions(mapping_id),
  enabled boolean not null default false,
  actor_user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index quiver_classification_single_successor on public.quiver_classification_versions(supersedes) where supersedes is not null;

create table public.quiver_bow_mapping_versions (
  mapping_id uuid primary key,
  source_division text not null,
  bow_type text not null,
  effective_from date not null,
  effective_to date check(effective_to>=effective_from),
  source_reference text not null check(length(btrim(source_reference))>=8),
  reason text not null check(length(btrim(reason))>=8),
  enabled boolean not null default false,
  supersedes uuid references public.quiver_bow_mapping_versions(mapping_id),
  actor_user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index quiver_bow_mapping_single_successor on public.quiver_bow_mapping_versions(supersedes) where supersedes is not null;

create table public.quiver_scoring_versions (
  config_id uuid primary key,
  dimensions jsonb not null,
  round_maximum numeric not null check(round_maximum>0),
  coefficient numeric check(coefficient>0),
  effective_from date not null,
  effective_to date check(effective_to>=effective_from),
  source_reference text not null check(length(btrim(source_reference))>=8),
  reason text not null check(length(btrim(reason))>=8),
  enabled boolean not null default false,
  supersedes uuid references public.quiver_scoring_versions(config_id),
  actor_user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check(not enabled or coefficient is not null),
  check(dimensions ?& array['round_name','distance','competition_division','class_name','bow_type','arrow_count','target_face'])
);
create unique index quiver_scoring_single_successor on public.quiver_scoring_versions(supersedes) where supersedes is not null;
create table public.quiver_recalculation_jobs (
  job_id uuid primary key default gen_random_uuid(),
  source_version bigint not null,
  calculation_version text not null default 'quiver-intelligence-1',
  status text not null default 'queued' check(status in ('queued','completed','failed','superseded')),
  affected jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique(source_version,calculation_version)
);
create table public.quiver_derived_versions (
  version_id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.quiver_recalculation_jobs(job_id),
  source_version bigint not null,
  calculation_version text not null,
  payload jsonb not null,
  actor_user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(source_version,calculation_version)
);
create table public.quiver_recalculation_changes (
  change_id uuid primary key,
  job_id uuid not null references public.quiver_recalculation_jobs(job_id),
  expected_source_version bigint not null,
  reason text not null check(length(btrim(reason))>=8),
  actor_user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

do $$declare t text;begin
 foreach t in array array['quiver_calculation_state','quiver_source_assignments','quiver_match_changes','quiver_classification_versions','quiver_bow_mapping_versions','quiver_scoring_versions','quiver_recalculation_jobs','quiver_derived_versions','quiver_recalculation_changes'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy quiver_mage_read on public.%I for select to authenticated using (public.quiver_has_role(''data_mage''))',t);
 end loop;
end;$$;

-- Artwork/display columns are reversible presentation settings. Catalogue
-- definitions themselves can only change via the reviewed definer workflow.
revoke insert,update,delete on public.quiver_milestone_catalogue from authenticated;
grant update(badge_url,display_in_master,display_as_badge) on public.quiver_milestone_catalogue to authenticated;

create function public.quiver_admin_dependency_rows(p_table text,p_key text,p_child text,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare relationship record; records jsonb; n bigint;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 if public.quiver_admin_table_key(p_table) is null or p_offset<0 then raise exception 'Unsupported dependency review';end if;
 select ns.nspname schema_name,cl.relname table_name,a.attname column_name into relationship
 from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_namespace ns on ns.oid=cl.relnamespace
 join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
 where c.contype='f' and c.confrelid=format('public.%I',p_table)::regclass and ns.nspname||'.'||cl.relname=p_child;
 if not found then raise exception 'This table is not a dependent relationship';end if;
 execute format('select count(*) from %I.%I where %I::text=$1',relationship.schema_name,relationship.table_name,relationship.column_name) into n using p_key;
 execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from (select * from %I.%I where %I::text=$1 order by to_jsonb(%I.*)::text limit 100 offset $2) t',relationship.schema_name,relationship.table_name,relationship.column_name,relationship.table_name) into records using p_key,p_offset;
 return jsonb_build_object('records',records,'offset',p_offset,'total',n,'has_more',p_offset+100<n);
end;$$;
revoke all on function public.quiver_admin_dependency_rows(text,text,text,integer) from public;
grant execute on function public.quiver_admin_dependency_rows(text,text,text,integer) to authenticated;

-- Safe source identity, including parameter order, case of keys and fragments.
create function public.quiver_canonical_source(p_url text) returns text
language sql immutable set search_path=pg_catalog as $$
 select case when p_url ~* '^https://(www\.)?archersdiary\.com/[^?#]+' then
  lower(regexp_replace(split_part(split_part(p_url,'?',1),'#',1),'^https://www\.','https://','i')) ||
  coalesce((select '?'||string_agg(lower(split_part(v,'=',1))||'='||substring(v from position('=' in v)+1),'&' order by lower(split_part(v,'=',1)),substring(v from position('=' in v)+1))
    from unnest(string_to_array(split_part(split_part(p_url,'?',2),'#',1),'&')) v
    where v<>'' and position('=' in v)>0 and lower(v) not like 'utm_%'),'')
 else null end;
$$;
revoke all on function public.quiver_canonical_source(text) from public;

create function public.quiver_source_fingerprint(p_url text) returns text
language sql immutable set search_path=pg_catalog,public as $$
 select encode(sha256(convert_to(public.quiver_canonical_source(p_url),'UTF8')),'hex');
$$;
revoke all on function public.quiver_source_fingerprint(text) from public;

-- Preserve the original API and all fourteen existing editor keys.
alter function public.quiver_admin_table_key(text) rename to quiver_admin_table_key_base;
create function public.quiver_admin_table_key(p_table text) returns text
language sql immutable set search_path=pg_catalog,public as $$
 select coalesce(public.quiver_admin_table_key_base(p_table),case p_table
 when 'quiver_match_changes' then 'change_id'
 when 'quiver_classification_versions' then 'mapping_id'
 when 'quiver_bow_mapping_versions' then 'mapping_id'
 when 'quiver_scoring_versions' then 'config_id'
 when 'quiver_recalculation_changes' then 'change_id' end);
$$;
revoke all on function public.quiver_admin_table_key(text) from public;

create function public.quiver_enqueue_recalculation() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v bigint; r jsonb;
begin
 r=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 update public.quiver_calculation_state set source_version=source_version+1 returning source_version into v;
 insert into public.quiver_recalculation_jobs(source_version,affected)
 values(v,jsonb_build_object('table',tg_table_name,'member_number',r->>'member_number','event_key',r->>'event_key'))
 on conflict(source_version,calculation_version) do nothing;
 return null;
end;$$;
revoke all on function public.quiver_enqueue_recalculation() from public;
do $$declare t text;begin
 foreach t in array array['quiver_results','quiver_ends','quiver_scorecards','quiver_events','quiver_members','quiver_milestone_catalogue','quiver_milestones','quiver_source_assignments','quiver_classification_versions','quiver_bow_mapping_versions','quiver_scoring_versions'] loop
  execute format('create trigger quiver_invalidate_calculation after insert or update or delete on public.%I for each row execute function public.quiver_enqueue_recalculation()',t);
 end loop;
end;$$;
insert into public.quiver_recalculation_jobs(source_version) values(0);

-- Consequential source values cannot bypass the reviewed workflow via REST.
-- The definer RPC is still gated by auth.uid(), live role lookup, exact phrase,
-- ownership, expiry, stale-row checks and a one-use request lock.
do $$declare t text;begin
 foreach t in array array['quiver_members','quiver_events','quiver_results','quiver_scorecards','quiver_ends','quiver_source_urls','quiver_data_quality','quiver_milestones'] loop
  execute format('create policy quiver_require_reviewed_insert on public.%I as restrictive for insert to authenticated with check(false)',t);
  execute format('create policy quiver_require_reviewed_update on public.%I as restrictive for update to authenticated using(false) with check(false)',t);
 end loop;
end;$$;

create function public.quiver_apply_match_change() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare issue public.quiver_data_quality; event public.quiver_events; current_assignment public.quiver_source_assignments;
 fingerprint text; source text; next_row jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 if tg_op<>'INSERT' then raise exception 'Match history is append-only; submit a correction or rollback';end if;
 select * into strict issue from public.quiver_data_quality where issue_id=new.issue_id for update;
 source=public.quiver_canonical_source(issue.scorecard_url);fingerprint=public.quiver_source_fingerprint(source);
 if fingerprint is null then raise exception 'A canonical Archer''s Diary scorecard source is required';end if;
 perform pg_advisory_xact_lock(hashtextextended(fingerprint,0));
 select * into current_assignment from public.quiver_source_assignments where source_fingerprint=fingerprint for update;
 if current_assignment.version_id is distinct from new.expected_version then raise exception 'Source assignment changed since review';end if;
 if jsonb_typeof(new.evidence) is distinct from 'object' or length(coalesce(new.evidence->>'source_reference',''))<8 then raise exception 'Source evidence and rationale are required';end if;
 new.before_value=case when current_assignment.version_id is null then null else to_jsonb(current_assignment) end;
 new.actor_user_id=auth.uid();new.created_at=now();
 if new.operation='rollback' then
  if current_assignment.version_id is null then raise exception 'No active assignment to roll back';end if;
  delete from public.quiver_source_assignments where source_fingerprint=fingerprint;
  new.after_value=null;
 else
  select * into strict event from public.quiver_events where event_key=new.event_key for key share;
  perform 1 from public.quiver_members where member_number=new.member_number for key share;
  if not found then raise exception 'Select an existing member';end if;
  if new.event_date is distinct from event.event_date then raise exception 'Event date must match the selected event';end if;
  if exists(select 1 from public.quiver_scorecards c where public.quiver_canonical_source(c.scorecard_url)=source or exists(select 1 from unnest(c.scorecard_urls) u where public.quiver_canonical_source(u)=source)) then
   raise exception 'Source already belongs to a stored scorecard; review its existing links instead';
  end if;
  if current_assignment.version_id is not null and current_assignment.event_key=new.event_key and current_assignment.member_number=new.member_number then raise exception 'Duplicate assignment';end if;
  insert into public.quiver_source_assignments(source_fingerprint,source_url,issue_id,event_key,event_date,member_number,source_evidence,reason,actor_user_id,version_id)
  values(fingerprint,source,new.issue_id,new.event_key,new.event_date,new.member_number,new.evidence,new.reason,auth.uid(),new.change_id)
  on conflict(source_fingerprint) do update set event_key=excluded.event_key,event_date=excluded.event_date,member_number=excluded.member_number,source_evidence=excluded.source_evidence,reason=excluded.reason,actor_user_id=auth.uid(),verified_at=now(),version_id=excluded.version_id
  returning to_jsonb(quiver_source_assignments.*) into next_row;
  new.after_value=next_row;
 end if;
 return new;
end;$$;
revoke all on function public.quiver_apply_match_change() from public;
create trigger quiver_apply_match before insert or update or delete on public.quiver_match_changes for each row execute function public.quiver_apply_match_change();

-- Version rows never change in place. A disabled successor reverses a mapping
-- or coefficient without erasing earlier evidence or changing raw scores.
create function public.quiver_config_period(p_table text,p_id uuid) returns daterange
language plpgsql stable set search_path=pg_catalog,public as $$
declare first_date date; last_date date; next_date date; pk text;
begin
 if p_table not in ('quiver_classification_versions','quiver_bow_mapping_versions','quiver_scoring_versions') then raise exception 'Unsupported configuration table';end if;
 pk=case when p_table='quiver_scoring_versions' then 'config_id' else 'mapping_id' end;
 execute format('select c.effective_from,c.effective_to,s.effective_from from public.%I c left join public.%I s on s.supersedes=c.%I where c.%I=$1',p_table,p_table,pk,pk) into first_date,last_date,next_date using p_id;
 if first_date is null then return null;end if;
 if next_date<=first_date then return 'empty'::daterange;end if;
 return daterange(first_date,least(last_date,next_date-1),'[]');
end;$$;
revoke all on function public.quiver_config_period(text,uuid) from public;

create function public.quiver_validate_config_version() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare prior jsonb; conflict_count integer;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 if tg_op<>'INSERT' then raise exception 'Configuration versions are immutable; create a successor';end if;
 new.actor_user_id=auth.uid();new.created_at=now();
 perform pg_advisory_xact_lock(hashtextextended(tg_table_name,0));
 if new.supersedes is not null then
  execute format('select to_jsonb(t) from public.%I t where %I=$1',tg_table_name,case when tg_table_name='quiver_scoring_versions' then 'config_id' else 'mapping_id' end) into prior using new.supersedes;
  if prior is null then raise exception 'Previous version not found';end if;
  if new.effective_from<(prior->>'effective_from')::date then raise exception 'A successor cannot start before its previous version; use a separately reviewed historical correction';end if;
 end if;
 if tg_table_name='quiver_classification_versions' then
  if prior is not null and (prior->>'event_key'<>new.event_key or prior->>'round_name'<>new.round_name) then raise exception 'A successor must retain its event and round';end if;
  if not exists(select 1 from public.quiver_results where event_key=new.event_key and round_name=new.round_name) then raise exception 'Round not recorded at this event';end if;
  select jsonb_build_object('event',to_jsonb(e),'source_divisions',(select jsonb_agg(distinct r.division) from public.quiver_results r where r.event_key=new.event_key and r.round_name=new.round_name)) into new.original_values from public.quiver_events e where e.event_key=new.event_key;
  if new.enabled and exists(select 1 from public.quiver_classification_versions c where c.event_key=new.event_key and c.round_name=new.round_name and c.enabled and c.mapping_id is distinct from new.supersedes and public.quiver_config_period('quiver_classification_versions',c.mapping_id) && daterange(new.effective_from,new.effective_to,'[]')) then raise exception 'Conflicting active classification version';end if;
 elsif tg_table_name='quiver_scoring_versions' then
  if prior is not null and prior->'dimensions'<>new.dimensions then raise exception 'A successor must retain scoring dimensions';end if;
  if exists(select 1 from jsonb_each_text(new.dimensions) d where d.value is null or btrim(d.value)='') then raise exception 'All scoring dimensions need explicit validated values';end if;
  if new.enabled and exists(select 1 from public.quiver_scoring_versions c where c.dimensions=new.dimensions and c.enabled and c.config_id is distinct from new.supersedes and public.quiver_config_period('quiver_scoring_versions',c.config_id) && daterange(new.effective_from,new.effective_to,'[]')) then raise exception 'Conflicting active scoring version';end if;
 else
  if prior is not null and prior->>'source_division'<>new.source_division then raise exception 'A successor must retain its source division';end if;
  if new.enabled and exists(select 1 from public.quiver_bow_mapping_versions c where c.source_division=new.source_division and c.enabled and c.mapping_id is distinct from new.supersedes and public.quiver_config_period('quiver_bow_mapping_versions',c.mapping_id) && daterange(new.effective_from,new.effective_to,'[]')) then raise exception 'Conflicting active bow mapping';end if;
 end if;
 return new;
end;$$;
revoke all on function public.quiver_validate_config_version() from public;
create trigger quiver_validate_classification before insert or update or delete on public.quiver_classification_versions for each row execute function public.quiver_validate_config_version();
create trigger quiver_validate_bow_mapping before insert or update or delete on public.quiver_bow_mapping_versions for each row execute function public.quiver_validate_config_version();
create trigger quiver_validate_scoring before insert or update or delete on public.quiver_scoring_versions for each row execute function public.quiver_validate_config_version();

-- Private queue keeps source notes out of public views. Exact ID evidence is
-- preferred; a name alone never creates or automatically assigns a member.
create function public.quiver_intelligence_queue() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare answer jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 select jsonb_build_object(
 'candidates',coalesce((select jsonb_agg(jsonb_build_object('issue',to_jsonb(q),'source_fingerprint',public.quiver_source_fingerprint(q.scorecard_url),
  'assignment',(select to_jsonb(a) from public.quiver_source_assignments a where a.source_fingerprint=public.quiver_source_fingerprint(q.scorecard_url)),
  'candidate_events',coalesce((select jsonb_agg(jsonb_build_object('event_key',e.event_key,'event_date',e.event_date,'event_name',e.event_name)) from public.quiver_events e where e.event_id=q.event_id),'[]'::jsonb),
  'candidate_member',(select case when count(*)=1 then min(m.member_number::text) else null end from public.quiver_members m where m.member_number=q.member_number or (nullif(q.member_name,'') is not null and m.original_name=q.member_name)),
  'matching_rationale',jsonb_build_object('source_event_id',q.event_id,'source_alias',q.member_name,'requires_review',true),
  'confidence',case when (select count(*) from public.quiver_members m where m.member_number=q.member_number or (nullif(q.member_name,'') is not null and m.original_name=q.member_name))=1 and (select count(*) from public.quiver_events e where e.event_id=q.event_id)=1 then 'exact source ID and unique member ID/alias; verify evidence' else 'manual review' end,
  'duplicate',exists(select 1 from public.quiver_scorecards c where public.quiver_canonical_source(c.scorecard_url)=public.quiver_canonical_source(q.scorecard_url) or exists(select 1 from unnest(c.scorecard_urls) u where public.quiver_canonical_source(u)=public.quiver_canonical_source(q.scorecard_url))),
  'source_evidence',coalesce((select jsonb_agg(jsonb_build_object('source_id',s.source_id,'source_url',s.source_url,'event_id',s.event_id,'sha256',s.sha256,'capture_status',s.capture_status)) from public.quiver_source_urls s where s.event_id=q.event_id or public.quiver_canonical_source(s.source_url)=public.quiver_canonical_source(q.scorecard_url)),'[]'::jsonb),
  'algorithm_version','quiver-intelligence-1') order by q.event_date,q.issue_id) from public.quiver_data_quality q where q.scorecard_url is not null and q.issue ilike '%unmatch%'),'[]'::jsonb),
 'classifications',coalesce((select jsonb_agg(to_jsonb(c)) from public.quiver_classification_versions c),'[]'::jsonb),
 'bow_mappings',coalesce((select jsonb_agg(to_jsonb(c)) from public.quiver_bow_mapping_versions c),'[]'::jsonb),
 'scoring',coalesce((select jsonb_agg(to_jsonb(c)) from public.quiver_scoring_versions c),'[]'::jsonb),
 'jobs',coalesce((select jsonb_agg(to_jsonb(j) order by source_version desc) from (select * from public.quiver_recalculation_jobs order by source_version desc limit 50) j),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(h) order by created_at desc) from (select * from public.quiver_match_changes order by created_at desc limit 100) h),'[]'::jsonb),
 'source_version',(select source_version from public.quiver_calculation_state),
 'classification_conflicts',coalesce((select jsonb_agg(jsonb_build_object('event_key',r.event_key,'round_name',r.round_name,'source_bow_types',r.bows,'classes',r.classes,'reason',concat_ws('; ',
 case when not exists(select 1 from public.quiver_classification_versions c where c.event_key=r.event_key and c.round_name=r.round_name and c.enabled and not exists(select 1 from public.quiver_classification_versions s where s.supersedes=c.mapping_id)) then 'Competition division needs explicit assignment' end,
 case when jsonb_array_length(r.bows)>1 then 'Mixed equipment; review source evidence' end,
 case when r.classes @> '[null]'::jsonb or r.classes @> '[""]'::jsonb then 'Missing class' end,
 case when r.bows @> '[null]'::jsonb or r.bows @> '[""]'::jsonb then 'Missing source equipment classification' end))) from (
  select event_key,round_name,jsonb_agg(distinct division) bows,jsonb_agg(distinct class_name) classes from public.quiver_results group by event_key,round_name
 ) r where jsonb_array_length(r.bows)>1 or r.classes @> '[null]'::jsonb or r.classes @> '[""]'::jsonb or r.bows @> '[null]'::jsonb or r.bows @> '[""]'::jsonb or not exists(select 1 from public.quiver_classification_versions c where c.event_key=r.event_key and c.round_name=r.round_name and c.enabled and not exists(select 1 from public.quiver_classification_versions s where s.supersedes=c.mapping_id))),'[]'::jsonb)
 ) into answer;
 return answer;
end;$$;
revoke all on function public.quiver_intelligence_queue() from public;
grant execute on function public.quiver_intelligence_queue() to authenticated;

-- Public projection has no private queue notes, identity evidence or actors.
create function public.quiver_public_classifications() returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select jsonb_build_object('competition',coalesce((select jsonb_agg(jsonb_build_object('mapping_id',c.mapping_id,'event_key',c.event_key,'round_name',c.round_name,'competition_division',c.competition_division,'effective_from',c.effective_from,'effective_to',least(c.effective_to,s.effective_from-1),'enabled',c.enabled)) from public.quiver_classification_versions c left join public.quiver_classification_versions s on s.supersedes=c.mapping_id where c.enabled and (s.mapping_id is null or s.effective_from>c.effective_from)),'[]'::jsonb),
 'bow_types',coalesce((select jsonb_agg(jsonb_build_object('mapping_id',c.mapping_id,'source_division',c.source_division,'bow_type',c.bow_type,'effective_from',c.effective_from,'effective_to',least(c.effective_to,s.effective_from-1))) from public.quiver_bow_mapping_versions c left join public.quiver_bow_mapping_versions s on s.supersedes=c.mapping_id where c.enabled and (s.mapping_id is null or s.effective_from>c.effective_from)),'[]'::jsonb));
$$;
revoke all on function public.quiver_public_classifications() from public;
grant execute on function public.quiver_public_classifications() to anon,authenticated;

-- Audit the direct, low-impact artwork/display writes too. Immutable image URLs
-- prevent stale CDN/browser contents when the same filename is uploaded again.
create function public.quiver_audit_milestone_display() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is not null and (new.badge_url is distinct from old.badge_url or new.display_in_master is distinct from old.display_in_master or new.display_as_badge is distinct from old.display_as_badge) then
  if not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
  insert into public.quiver_admin_audit(actor_user_id,action,before_value,after_value) values(auth.uid(),'milestone_display',jsonb_build_object('milestone_id',old.milestone_id,'badge_url',old.badge_url,'display_in_master',old.display_in_master,'display_as_badge',old.display_as_badge),jsonb_build_object('milestone_id',new.milestone_id,'badge_url',new.badge_url,'display_in_master',new.display_in_master,'display_as_badge',new.display_as_badge));
 end if;return new;
end;$$;
revoke all on function public.quiver_audit_milestone_display() from public;
create trigger quiver_audit_milestone_art after update on public.quiver_milestone_catalogue for each row execute function public.quiver_audit_milestone_display();

create function public.quiver_public_source_links(p_event text default null,p_member text default null) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select coalesce(jsonb_agg(jsonb_build_object('source_url',a.source_url,'event_key',a.event_key,'event_date',a.event_date,'member_number',a.member_number,'member_name',m.name,'event_name',e.event_name,'status','Verified source relationship; arrow expansion separate') order by a.event_date desc),'[]'::jsonb)
 from public.quiver_source_assignments a join public.quiver_members m using(member_number) join public.quiver_events e using(event_key)
 where (p_event is null or a.event_key=p_event) and (p_member is null or a.member_number::text=p_member);
$$;
revoke all on function public.quiver_public_source_links(text,text) from public;
grant execute on function public.quiver_public_source_links(text,text) to anon,authenticated;

create function public.quiver_data_version() returns bigint
language sql stable security definer set search_path=pg_catalog,public as $$
 select source_version from public.quiver_calculation_state;
$$;
revoke all on function public.quiver_data_version() from public;
grant execute on function public.quiver_data_version() to anon,authenticated;
