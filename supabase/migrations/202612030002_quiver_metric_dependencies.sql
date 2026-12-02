-- Evidence readiness is distinct from metric values and publication.
create table public.quiver_metric_registry (
 metric_key text primary key, system text not null check(system in ('native','swfa_rating','shirewood_ranking','milestones','data_coverage')),
 definition_version integer not null default 1, label text not null, dependencies jsonb not null check(jsonb_typeof(dependencies)='array')
);
create table public.quiver_dependency_checks (
 dependency_key text primary key, check_version integer not null default 1,
 label text not null, route text not null check(route in ('historical_infill','rescrape','reconciliation','development','calculation_retry'))
);
create table public.quiver_metric_evaluations (
 evaluation_id bigint generated always as identity primary key,
 metric_key text not null references public.quiver_metric_registry, scope text not null,
 source_version bigint not null, definition_version integer not null, evaluated_at timestamptz not null default now(),
 checks jsonb not null, state text not null check(state in ('ready','missing_evidence','rule_pending','insufficient_evidence','conflicting_evidence')),
 unique(metric_key,scope,source_version,definition_version)
);
create table public.quiver_dependency_issues (
 dependency_key text not null references public.quiver_dependency_checks, scope text not null, check_version integer not null,
 state text not null check(state in ('open','resolved')), reason text not null, evidence jsonb not null,
 first_seen timestamptz not null default now(), last_seen timestamptz not null default now(), resolved_at timestamptz,
 primary key(dependency_key,scope,check_version)
);
create table public.quiver_dependency_jobs (
 dependency_key text not null, scope text not null, check_version integer not null,
 route text not null, status text not null check(status in ('queued','manual_review','resolved')),
 source_version bigint not null, updated_at timestamptz not null default now(),
 primary key(dependency_key,scope,check_version),
 foreign key(dependency_key,scope,check_version) references public.quiver_dependency_issues
);
-- Definitions are deployed as code. No browser can register an executable check.
insert into public.quiver_dependency_checks(dependency_key,label,route) values
 ('source_gmb','Original %GMB for recorded results','historical_infill'),
 ('source_division','Header competition Division','historical_infill'),
 ('source_stages','Ordered distance and target face observations','rescrape'),
 ('rating_policy','Approved SWFA Rating calculation and publication','development'),
 ('ranking_policy','Shirewood Ranking calculation and annual policy','development'),
 ('milestone_engine','Versioned milestone calculation and evidence','development'),
 ('held_calendar','Verified complete held-event calendar','reconciliation');
insert into public.quiver_metric_registry(metric_key,system,label,dependencies) values
 ('native_gmb','native','Native %GMB source coverage','["source_gmb"]'),
 ('swfa_rating','swfa_rating','SWFA Rating readiness','["source_division","source_stages","rating_policy"]'),
 ('shirewood_ranking','shirewood_ranking','Shirewood Ranking readiness','["ranking_policy","held_calendar"]'),
 ('milestones','milestones','Milestone publication readiness','["milestone_engine"]'),
 ('annual_attendance','milestones','Annual attendance certification readiness','["held_calendar","milestone_engine"]'),
 ('coverage','data_coverage','Source enrichment coverage','["source_gmb","source_division","source_stages"]');

alter table public.quiver_metric_registry enable row level security;
alter table public.quiver_dependency_checks enable row level security;
alter table public.quiver_metric_evaluations enable row level security;
alter table public.quiver_dependency_issues enable row level security;
alter table public.quiver_dependency_jobs enable row level security;
revoke all on public.quiver_metric_registry,public.quiver_dependency_checks,public.quiver_metric_evaluations,public.quiver_dependency_issues,public.quiver_dependency_jobs from anon,authenticated;

-- Independent readiness revision: does not republish or mutate any other system.
create table public.quiver_dependency_revisions(year integer primary key, revision bigint not null default 0, pending boolean not null default true);
alter table public.quiver_dependency_revisions enable row level security;
revoke all on public.quiver_dependency_revisions from anon,authenticated;
create function public.quiver_queue_dependency_scan() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare row_data jsonb; dt date; yr integer;begin
 for row_data in select x from unnest(array[case when TG_OP<>'INSERT' then to_jsonb(old) end,case when TG_OP<>'DELETE' then to_jsonb(new) end]) x where x is not null loop
  dt:=null;
  if TG_TABLE_NAME in ('quiver_results','quiver_scorecards') then dt:=(row_data->>'event_date')::date;
  elsif TG_TABLE_NAME='quiver_result_source_details' then select event_date into dt from public.quiver_results where result_id=row_data->>'result_id';
  else select event_date into dt from public.quiver_scorecards where card_id=row_data->>'card_id';end if;
  yr:=extract(year from dt)::integer;
  if yr is not null then insert into public.quiver_dependency_revisions(year,revision,pending) values(yr,1,true) on conflict(year) do update set revision=quiver_dependency_revisions.revision+1,pending=true;end if;
 end loop;
 return null;
end $$;
revoke all on function public.quiver_queue_dependency_scan() from public,anon,authenticated;
create trigger quiver_dependency_scan after insert or update or delete on public.quiver_results for each row execute function public.quiver_queue_dependency_scan();
create trigger quiver_dependency_scan after insert or update or delete on public.quiver_scorecards for each row execute function public.quiver_queue_dependency_scan();
create trigger quiver_dependency_scan after insert or update or delete on public.quiver_result_source_details for each row execute function public.quiver_queue_dependency_scan();
create trigger quiver_dependency_scan after insert or update or delete on public.quiver_scorecard_stages for each row execute function public.quiver_queue_dependency_scan();

-- One bounded calendar-year scope; evidence always read by the server.
create function public.quiver_evaluate_dependencies(p_year integer) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v bigint; sc text; total bigint; gmb bigint; divs bigint; cards bigint; staged bigint;
 facts jsonb; d record; m record; checks jsonb; evaluation_state text; passed boolean; item jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 if p_year<2014 or p_year>extract(year from current_date)::integer then raise exception 'Invalid year' using errcode='22023';end if;
 sc:='year:'||p_year;
 -- Stable source revision, serialized with source invalidation while evaluating.
 insert into public.quiver_dependency_revisions(year) values(p_year) on conflict do nothing;
 select revision into v from public.quiver_dependency_revisions where year=p_year for update;
 perform pg_advisory_xact_lock(hashtext('quiver_dependencies'),p_year);
 select count(*),count(*) filter(where r.gmb_percent is not null),count(*) filter(where nullif(btrim(s.competition_division),'') is not null)
 into total,gmb,divs from public.quiver_results r left join public.quiver_result_source_details s using(result_id)
 where r.event_date>=make_date(p_year,1,1) and r.event_date<make_date(p_year+1,1,1);
 select count(*),count(*) filter(where exists(select 1 from public.quiver_scorecard_stages s where s.card_id=c.card_id)
 and not exists(select 1 from public.quiver_scorecard_stages s where s.card_id=c.card_id and (s.distance_m is null or s.target_type is null or s.target_face_cm is null)))
 into cards,staged from public.quiver_scorecards c where c.event_date>=make_date(p_year,1,1) and c.event_date<make_date(p_year+1,1,1);
 facts:=jsonb_build_object(
 'source_gmb',jsonb_build_object('observed',gmb,'expected',total,'complete',total>0 and gmb=total,'reason','Original source values; missing values are not zero'),
 'source_division',jsonb_build_object('observed',divs,'expected',total,'complete',total>0 and divs=total,'reason','Captured header DIV; Bow Type is independent'),
 'source_stages',jsonb_build_object('observed',staged,'expected',cards,'complete',cards>0 and staged=cards,'reason','Observed structured dimensions only; counts do not certify full arrow completeness'),
 'rating_policy',jsonb_build_object('complete',false,'reason','Draft previews exist; independently versioned publication is not implemented'),
 'ranking_policy',jsonb_build_object('complete',false,'reason','Annual Shirewood Ranking policy and publication need implementation'),
 'milestone_engine',jsonb_build_object('complete',false,'reason','Complete versioned milestone publication is not implemented'),
 'held_calendar',jsonb_build_object('complete',false,'reason','No independently verified complete held-event calendar; denominator unknown'));
 for d in select * from public.quiver_dependency_checks loop
  item:=facts->d.dependency_key;passed:=coalesce((item->>'complete')::boolean,false);
  insert into public.quiver_dependency_issues(dependency_key,scope,check_version,state,reason,evidence,resolved_at)
   values(d.dependency_key,sc,d.check_version,case when passed then 'resolved' else 'open' end,item->>'reason',item,case when passed then now() end)
   on conflict(dependency_key,scope,check_version) do update set state=excluded.state,reason=excluded.reason,evidence=excluded.evidence,last_seen=now(),resolved_at=excluded.resolved_at;
  if not passed then
   insert into public.quiver_dependency_jobs(dependency_key,scope,check_version,route,status,source_version)
    values(d.dependency_key,sc,d.check_version,d.route,case when d.route in ('development','reconciliation') then 'manual_review' else 'queued' end,v)
    on conflict(dependency_key,scope,check_version) do update set source_version=excluded.source_version,status=excluded.status,updated_at=now();
  else
   update public.quiver_dependency_jobs set status='resolved',updated_at=now() where dependency_key=d.dependency_key and scope=sc and check_version=d.check_version;
  end if;
 end loop;
 for m in select * from public.quiver_metric_registry loop
  select jsonb_agg(jsonb_build_object('key',c.dependency_key,'version',c.check_version,'route',c.route,'evidence',facts->c.dependency_key) order by c.dependency_key)
  into checks from public.quiver_dependency_checks c where m.dependencies ? c.dependency_key;
  evaluation_state:='ready';
  if exists(select 1 from public.quiver_dependency_checks c where m.dependencies ? c.dependency_key and c.route='development' and not (facts->c.dependency_key->>'complete')::boolean) then evaluation_state:='rule_pending';
  elsif exists(select 1 from jsonb_array_elements(checks) x where not (x->'evidence'->>'complete')::boolean) then evaluation_state:='missing_evidence';end if;
  insert into public.quiver_metric_evaluations(metric_key,scope,source_version,definition_version,checks,state)
  values(m.metric_key,sc,v,m.definition_version,checks,evaluation_state)
  on conflict(metric_key,scope,source_version,definition_version) do nothing;
 end loop;
 update public.quiver_dependency_revisions set pending=false where year=p_year;
 return jsonb_build_object('scope',sc,'source_version',v,'evaluated',6,'readiness_only',true);
end $$;
revoke all on function public.quiver_evaluate_dependencies(integer) from public,anon;
grant execute on function public.quiver_evaluate_dependencies(integer) to authenticated;

create function public.quiver_dependency_status(p_year integer) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare sc text:='year:'||p_year; v bigint;begin
 if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Staff access required' using errcode='42501';end if;
 if p_year<2014 or p_year>extract(year from current_date)::integer then raise exception 'Invalid year' using errcode='22023';end if;
 select revision into v from public.quiver_dependency_revisions where year=p_year;
 return jsonb_build_object('source_version',v,'metrics',coalesce((select jsonb_agg(to_jsonb(x)) from(
 select distinct on(e.metric_key) e.metric_key,r.system,r.label,e.state,e.checks,e.evaluated_at,e.source_version,(e.source_version<>v) stale
 from public.quiver_metric_evaluations e join public.quiver_metric_registry r using(metric_key) where scope=sc order by e.metric_key,e.evaluation_id desc)x),'[]'::jsonb),
 'issues',coalesce((select jsonb_agg(jsonb_build_object('dependency',i.dependency_key,'state',i.state,'reason',i.reason,'evidence',i.evidence,'route',j.route,'job_status',j.status)) from public.quiver_dependency_issues i left join public.quiver_dependency_jobs j using(dependency_key,scope,check_version) where scope=sc),'[]'::jsonb));
end $$;
revoke all on function public.quiver_dependency_status(integer) from public,anon;
grant execute on function public.quiver_dependency_status(integer) to authenticated;

-- A worker may drain a bounded set; calling this never imports or publishes data.
create function public.quiver_process_dependency_scans(p_limit integer default 3) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare r record; n integer:=0;begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 if p_limit<1 or p_limit>5 then raise exception 'Invalid batch size' using errcode='22023';end if;
 for r in select year from public.quiver_dependency_revisions where pending order by year desc limit p_limit for update skip locked loop
  perform public.quiver_evaluate_dependencies(r.year);n:=n+1;
 end loop;
 return jsonb_build_object('processed',n,'pending',(select count(*) from public.quiver_dependency_revisions where pending));
end $$;
revoke all on function public.quiver_process_dependency_scans(integer) from public,anon;
grant execute on function public.quiver_process_dependency_scans(integer) to authenticated;
insert into public.quiver_dependency_revisions(year)
select distinct extract(year from event_date)::integer from public.quiver_results where event_date is not null
union select distinct extract(year from event_date)::integer from public.quiver_scorecards where event_date is not null
on conflict do nothing;
