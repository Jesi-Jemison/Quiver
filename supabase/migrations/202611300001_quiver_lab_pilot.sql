-- Additive read-only lab pilot and private ingestion queue. No dashboard rows rewritten.
create table public.quiver_lab_audit (
  audit_id bigint generated always as identity primary key,
  actor uuid references auth.users(id), action text not null, record_key text not null,
  before_value jsonb, after_value jsonb, reason text not null,
  rules_version text not null default 'quiver-lab-1', created_at timestamptz not null default now()
);
create index quiver_lab_audit_actor on public.quiver_lab_audit(actor);
create table public.quiver_lab_event_reviews (
  version_id uuid primary key default gen_random_uuid(),
  event_key text not null references public.quiver_events(event_key),
  league_status text not null check(league_status in ('league','non-league','unreviewed')),
  reason text not null check(length(reason)>=8), source_reference text not null check(length(source_reference)>=8),
  supersedes uuid unique references public.quiver_lab_event_reviews(version_id),
  actor uuid not null references auth.users(id), created_at timestamptz not null default clock_timestamp()
);
create index quiver_lab_event_reviews_event on public.quiver_lab_event_reviews(event_key,created_at desc);
create index quiver_lab_event_reviews_actor on public.quiver_lab_event_reviews(actor);
create table public.quiver_lab_policy_drafts (
  version_id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('points','league','mapping','award','handicap')),
  payload jsonb not null check(jsonb_typeof(payload)='object'),
  status text not null default 'preview' check(status='preview'),
  reason text not null check(length(reason)>=8), source_reference text not null check(length(source_reference)>=8),
  actor uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create index quiver_lab_policy_drafts_actor on public.quiver_lab_policy_drafts(actor);
create table public.quiver_ingest_runs (
  run_id uuid primary key default gen_random_uuid(), request_key text not null,
  scope jsonb not null, requested_by uuid references auth.users(id),
  status text not null default 'queued' check(status in ('queued','running','partial','failed','successful')),
  lease_token uuid, lease_until timestamptz, attempts integer not null default 0,
  created_at timestamptz not null default now(), started_at timestamptz, finished_at timestamptz,
  report jsonb, error_code text,
  check(jsonb_typeof(scope)='object')
);
create unique index quiver_ingest_one_active_scope on public.quiver_ingest_runs(request_key) where status in ('queued','running');
create index quiver_ingest_runs_requester on public.quiver_ingest_runs(requested_by);
create table public.quiver_ingest_observations (
  observation_id uuid primary key default gen_random_uuid(), run_id uuid not null references public.quiver_ingest_runs(run_id),
  source_key text not null, parent_key text, grain text not null check(grain in
    ('source_page','event','section','member','registration','result','card','stage','end','arrow','award_occurrence','claim','exception')),
  source_url text not null check(source_url ~ '^https://(www\.)?archersdiary\.com/'),
  content_hash text not null check(content_hash ~ '^[0-9a-f]{64}$'), parser_version text not null,
  collected_at timestamptz not null, payload jsonb not null, complete boolean not null,
  unique(source_key,grain,content_hash)
);
create index quiver_ingest_observations_run on public.quiver_ingest_observations(run_id);
create index quiver_ingest_observations_parent on public.quiver_ingest_observations(parent_key);
do $$ declare t text; begin
  foreach t in array array['quiver_lab_audit','quiver_lab_event_reviews','quiver_lab_policy_drafts','quiver_ingest_runs','quiver_ingest_observations'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy lab_staff_read on public.%I for select to authenticated using (auth.uid() is not null and public.quiver_has_role(''organizer''))',t);
  end loop;
end $$;
create or replace function public.quiver_lab_read(p_kind text,p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare data jsonb; total bigint; n integer:=250;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Organiser or Data Mage required' using errcode='42501'; end if;
  if p_offset<0 or p_offset>1000000 or (p_from is not null and p_to is not null and p_from>p_to) then raise exception 'Invalid range'; end if;
  if p_kind='results' then
    select count(*) into total from quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
    select coalesce(jsonb_agg(to_jsonb(r)),'[]') into data from (select * from quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to) order by event_date,result_id limit n offset p_offset) r;
  elsif p_kind='events' then
    select count(*) into total from quiver_events where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
    select coalesce(jsonb_agg(to_jsonb(e)),'[]') into data from (
      select e.*,coalesce(v.league_status,'unreviewed') league_status,v.version_id as review_version from quiver_events e
      left join lateral(select * from quiver_lab_event_reviews v where v.event_key=e.event_key and not exists(select 1 from quiver_lab_event_reviews s where s.supersedes=v.version_id) limit 1)v on true
      where (p_from is null or e.event_date>=p_from) and (p_to is null or e.event_date<=p_to) order by e.event_date,e.event_key limit n offset p_offset)e;
  elsif p_kind='cards' then
    -- A confirmed card must reconcile to a single card's complete verified ends and result totals.
    select count(*) into total from quiver_scorecards where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from (
      select c.card_id,c.member_number,c.event_key,c.event_date,a.total,
        coalesce(a.all_verified and a.total>0 and a.total=r.total and a.ends=c.reported_end_count and siblings.n=1,false) confirmed,
        not coalesce(a.all_verified and a.ends=c.reported_end_count,false) partial
      from (select * from quiver_scorecards where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to) order by event_date,card_id limit n offset p_offset)c
      left join lateral(select sum(end_score) total,count(*) ends,bool_and(lower(verification)='verified' and end_score is not null) all_verified from quiver_ends e where e.card_id=c.card_id)a on true
      left join lateral(select sum(score) total from quiver_results r where r.event_key=c.event_key and r.member_number=c.member_number)r on true
      left join lateral(select count(*) n from quiver_scorecards s where s.event_key=c.event_key and s.member_number=c.member_number)siblings on true
    )x;
  elsif p_kind='runs' then
    select count(*) into total from quiver_ingest_runs;
    select coalesce(jsonb_agg(to_jsonb(x)-'lease_token'),'[]') into data from(select * from quiver_ingest_runs order by created_at desc limit n offset p_offset)x;
  elsif p_kind='policies' then
    select count(*) into total from quiver_lab_policy_drafts;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from(select * from quiver_lab_policy_drafts order by created_at desc limit n offset p_offset)x;
  elsif p_kind='quality' then
    select count(*) into total from quiver_data_quality;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from(select * from quiver_data_quality order by issue_id limit n offset p_offset)x;
  else raise exception 'Unsupported private dataset';
  end if;
  return jsonb_build_object('rows',data,'total',total,'next_offset',case when p_offset+n<total then p_offset+n else null end,'version','quiver-lab-1');
end $$;
create or replace function public.quiver_lab_review_event(p_event text,p_status text,p_expected uuid,p_reason text,p_source text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare previous quiver_lab_event_reviews; new_id uuid;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Staff required' using errcode='42501'; end if;
  perform 1 from quiver_events where event_key=p_event for update;
  if not found then raise exception 'Unknown event'; end if;
  select v.* into previous from quiver_lab_event_reviews v where event_key=p_event and not exists(select 1 from quiver_lab_event_reviews s where s.supersedes=v.version_id) limit 1;
  if previous.version_id is distinct from p_expected then raise exception 'Event review changed; reload before saving'; end if;
  insert into quiver_lab_event_reviews(event_key,league_status,supersedes,reason,source_reference,actor)
  values(p_event,p_status,previous.version_id,p_reason,p_source,auth.uid()) returning version_id into new_id;
  insert into quiver_lab_audit(actor,action,record_key,before_value,after_value,reason)
  values(auth.uid(),'league flag',p_event,to_jsonb(previous),jsonb_build_object('version_id',new_id,'status',p_status),p_reason);
  return new_id;
end $$;
create or replace function public.quiver_lab_save_draft(p_kind text,p_payload jsonb,p_reason text,p_source text)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Staff required' using errcode='42501'; end if;
  if p_payload ? 'enabled' or p_payload ? 'approved' then raise exception 'Drafts cannot activate policy'; end if;
  insert into quiver_lab_policy_drafts(kind,payload,reason,source_reference,actor) values(p_kind,p_payload,p_reason,p_source,auth.uid()) returning version_id into new_id;
  insert into quiver_lab_audit(actor,action,record_key,after_value,reason) values(auth.uid(),'save preview draft',new_id::text,p_payload,p_reason);
  return new_id;
end $$;
create or replace function public.quiver_ingest_request(p_scope jsonb)
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare k text; found_id uuid;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Staff required' using errcode='42501'; end if;
  if p_scope is null or jsonb_typeof(p_scope)<>'object' or not coalesce(p_scope->>'mode' in ('latest-three','event','range','year','incomplete','reconcile'),false) then raise exception 'Choose an approved request mode'; end if;
  if exists(select 1 from jsonb_object_keys(p_scope) as keys(key) where key not in ('mode','event_key','from','to','year')) then raise exception 'Unknown scope field'; end if;
  if p_scope->>'mode'='event' and not exists(select 1 from quiver_events where event_key=p_scope->>'event_key') then raise exception 'Known event required'; end if;
  if p_scope->>'mode'='year' and not coalesce((p_scope->>'year') ~ '^(201[4-9]|202[0-9])$',false) then raise exception 'Supported year required'; end if;
  if p_scope->>'mode'='range' and ((p_scope->>'from')::date is null or (p_scope->>'to')::date is null or (p_scope->>'from')::date>(p_scope->>'to')::date or (p_scope->>'to')::date-(p_scope->>'from')::date>366) then raise exception 'Range of at most 367 days required'; end if;
  k:=md5(p_scope::text);
  perform pg_advisory_xact_lock(hashtext('quiver-ingest-request'));
  select run_id into found_id from quiver_ingest_runs where request_key=k and status in ('queued','running');
  if found_id is not null then return found_id; end if;
  insert into quiver_ingest_runs(request_key,scope,requested_by) values(k,p_scope,auth.uid()) returning run_id into found_id;
  insert into quiver_lab_audit(actor,action,record_key,after_value,reason) values(auth.uid(),'request source refresh',found_id::text,p_scope,'Staff requested private source collection; no dashboard publication');
  return found_id;
end $$;
-- Worker-only durable lease. One worker across every scope, not just identical requests.
create or replace function public.quiver_ingest_claim()
returns jsonb language plpgsql security definer set search_path=public as $$
declare job quiver_ingest_runs;
begin
  perform pg_advisory_xact_lock(hashtext('quiver-ingest-worker'));
  if exists(select 1 from quiver_ingest_runs where status='running' and lease_until>now()) then return null; end if;
  update quiver_ingest_runs set status='failed',error_code='retry_limit',finished_at=now() where status='running' and lease_until<=now() and attempts>=3;
  select * into job from quiver_ingest_runs where (status='queued' or (status='running' and lease_until<=now())) and attempts<3 order by created_at for update skip locked limit 1;
  if not found then return null; end if;
  update quiver_ingest_runs set status='running',lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',attempts=attempts+1,started_at=now() where run_id=job.run_id returning * into job;
  return to_jsonb(job);
end $$;
create or replace function public.quiver_ingest_finish(p_run uuid,p_lease uuid,p_status text,p_report jsonb,p_observations jsonb default '[]')
returns void language plpgsql security definer set search_path=public as $$
declare job quiver_ingest_runs; item jsonb;
begin
  select * into job from quiver_ingest_runs where run_id=p_run for update;
  if job.status<>'running' or job.lease_token is distinct from p_lease or job.lease_until<=now() then raise exception 'Expired or superseded worker lease'; end if;
  if p_status not in ('successful','partial','failed') or jsonb_typeof(p_observations)<>'array' or jsonb_array_length(p_observations)>5000 then raise exception 'Invalid completion'; end if;
  if p_status='failed' and jsonb_array_length(p_observations)>0 then raise exception 'Failed runs cannot publish observations'; end if;
  for item in select * from jsonb_array_elements(p_observations) loop
    insert into quiver_ingest_observations(run_id,source_key,parent_key,grain,source_url,content_hash,parser_version,collected_at,payload,complete)
    values(p_run,item->>'source_key',item->>'parent_key',item->>'grain',item->>'source_url',item->>'content_hash',item->>'parser_version',(item->>'collected_at')::timestamptz,item->'payload',coalesce((item->>'complete')::boolean,false)) on conflict(source_key,grain,content_hash) do nothing;
  end loop;
  update quiver_ingest_runs set status=p_status,report=p_report,error_code=case when p_status='failed' then p_report->>'error_code' end,finished_at=now(),lease_token=null,lease_until=null where run_id=p_run;
end $$;
revoke all on function public.quiver_lab_read(text,date,date,integer),public.quiver_lab_review_event(text,text,uuid,text,text),public.quiver_lab_save_draft(text,jsonb,text,text),public.quiver_ingest_request(jsonb) from public,anon;
grant execute on function public.quiver_lab_read(text,date,date,integer),public.quiver_lab_review_event(text,text,uuid,text,text),public.quiver_lab_save_draft(text,jsonb,text,text),public.quiver_ingest_request(jsonb) to authenticated;
revoke all on function public.quiver_ingest_claim(),public.quiver_ingest_finish(uuid,uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.quiver_ingest_claim(),public.quiver_ingest_finish(uuid,uuid,text,jsonb,jsonb) to service_role;
