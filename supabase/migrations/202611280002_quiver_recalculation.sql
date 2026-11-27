-- Every report is generated from database rows; the browser never supplies
-- calculated totals. Publishing requires the existing two-step reviewed write.
create function public.quiver_reconciliation_rows() returns table(
 member_number char(6),event_key text,round_name text,arrows bigint,points numeric,
 misses bigint,xs bigint,blanks bigint,unknown_marks bigint,unverified_ends bigint,
 summary_arrows bigint,summary_points numeric,official_score numeric,
 result_count bigint,card_count bigint,reconciled boolean
)
language sql stable security invoker set search_path=pg_catalog,public as $$
 with result_groups as (
  select r.member_number,r.event_key,r.round_name,count(*) result_count,sum(r.verified_arrows)::bigint summary_arrows,sum(r.verified_arrow_points) summary_points,sum(r.score) official_score,
   count(distinct coalesce(r.division,'Unspecified')) bow_count
  from public.quiver_results r group by r.member_number,r.event_key,r.round_name
 ), expanded as (
  select c.member_number,c.event_key,e.round_name,count(distinct c.card_id) card_count,
   count(*) filter(where e.verification='Verified' and upper(btrim(m.mark)) ~ '^(M|X|10|[0-9])$') arrows,
   coalesce(sum(case when e.verification='Verified' and upper(btrim(m.mark))='X' then 10 when e.verification='Verified' and btrim(m.mark) ~ '^(10|[0-9])$' then btrim(m.mark)::numeric else 0 end),0) points,
   count(*) filter(where e.verification='Verified' and upper(btrim(m.mark))='M') misses,
   count(*) filter(where e.verification='Verified' and upper(btrim(m.mark))='X') xs,
   count(*) filter(where nullif(btrim(m.mark),'') is null) blanks,
   count(*) filter(where nullif(btrim(m.mark),'') is not null and upper(btrim(m.mark)) !~ '^(M|X|10|[0-9])$') unknown_marks,
   count(distinct e.end_id) filter(where e.verification is distinct from 'Verified') unverified_ends
  from public.quiver_ends e join public.quiver_scorecards c using(card_id)
  cross join lateral(values(e.arrow_1),(e.arrow_2),(e.arrow_3),(e.arrow_4),(e.arrow_5),(e.arrow_6)) m(mark)
  group by c.member_number,c.event_key,e.round_name
 ) select coalesce(r.member_number,e.member_number),coalesce(r.event_key,e.event_key),coalesce(r.round_name,e.round_name),
 coalesce(e.arrows,0),coalesce(e.points,0),coalesce(e.misses,0),coalesce(e.xs,0),coalesce(e.blanks,0),coalesce(e.unknown_marks,0),coalesce(e.unverified_ends,0),
 coalesce(r.summary_arrows,0),coalesce(r.summary_points,0),r.official_score,coalesce(r.result_count,0),coalesce(e.card_count,0),
 coalesce(r.result_count=1 and r.bow_count=1 and e.card_count=1 and e.unknown_marks=0 and e.unverified_ends=0 and e.arrows>0 and e.arrows=r.summary_arrows and e.points=r.summary_points and e.points=r.official_score,false)
 from result_groups r full join expanded e on e.member_number=r.member_number and e.event_key=r.event_key and e.round_name=r.round_name;
$$;
revoke all on function public.quiver_reconciliation_rows() from public;
grant execute on function public.quiver_reconciliation_rows() to authenticated;

create function public.quiver_calculate_milestone_evidence() returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare answer jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 with snapshot as (select coalesce((meta_value->>'snapshot_through')::date,current_date) through_date from public.quiver_snapshot_meta where meta_key='workbook_snapshot'),
 results as materialized (
  select r.*,count(*) over(partition by member_number,event_key,round_name) round_rows from public.quiver_results r
  where score>0 and event_date<=coalesce((select through_date from snapshot),current_date)
 ), events as (
  select member_number,event_key,event_date,sum(case when round_rows=1 then verified_arrows else 0 end) arrows,sum(case when round_rows=1 then verified_ends else 0 end) ends
  from results group by member_number,event_key,event_date
 ), progress as (
  select e.*,row_number() over(partition by member_number order by event_date,event_key) shoot_count,
  dense_rank() over(partition by member_number order by extract(year from event_date)) years,
  row_number() over(partition by member_number,extract(year from event_date) order by event_date,event_key) year_shoots,
  row_number() over(partition by member_number,date_trunc('month',event_date) order by event_date,event_key) month_shoots,
  event_date-lag(event_date) over(partition by member_number order by event_date,event_key) gap_days,
  sum(arrows) over(partition by member_number order by event_date,event_key) career_arrows,
  sum(ends) over(partition by member_number order by event_date,event_key) career_ends,
  sum(arrows) over(partition by member_number,extract(year from event_date) order by event_date,event_key) year_arrows
  from events e
 ), reconciled as materialized (select * from public.quiver_reconciliation_rows() where reconciled),
 tens as (
  select member_number,event_key,min(r.event_date) event_date,sum(v.arrows) arrows,sum(v.xs) xs,
  (select count(*) from public.quiver_ends e join public.quiver_scorecards c using(card_id) cross join lateral(values(e.arrow_1),(e.arrow_2),(e.arrow_3),(e.arrow_4),(e.arrow_5),(e.arrow_6)) mark(value)
    where c.member_number=v.member_number and c.event_key=v.event_key and e.verification='Verified' and upper(btrim(mark.value)) in ('10','X')
    and exists(select 1 from reconciled x where x.member_number=c.member_number and x.event_key=c.event_key and x.round_name=e.round_name)) ten_count
  from reconciled v join results r using(member_number,event_key,round_name) group by member_number,event_key
 ), ten_progress as (
  select t.*,sum(ten_count) over(partition by member_number order by event_date,event_key) career_tens,
   sum(ten_count) over(partition by member_number,extract(year from event_date) order by event_date,event_key) year_tens from tens t
 ), months as (
  select distinct member_number,date_trunc('month',event_date)::date as month from events
 ), month_groups as (
  select *,extract(year from month)*12+extract(month from month)-row_number() over(partition by member_number order by month) island from months
 ), month_streaks as (
  select *,row_number() over(partition by member_number,island order by month) streak from month_groups
 ), candidates as (
  select c.milestone_id,p.member_number,p.event_date occurrence_date,'positive results and verified summaries' evidence
  from public.quiver_milestone_catalogue c cross join progress p where
   (c.milestone_id between 'SWFA-001' and 'SWFA-009' and p.shoot_count>=c.threshold)
   or (c.milestone_id between 'SWFA-010' and 'SWFA-012' and p.years>=c.threshold)
   or (c.milestone_id='SWFA-013' and p.year_shoots=1)
   or (c.milestone_id in ('SWFA-015','SWFA-016') and p.year_shoots>=c.threshold)
   or (c.milestone_id='SWFA-017' and p.gap_days>=c.threshold)
   or (c.milestone_id='SWFA-018' and p.month_shoots>=c.threshold)
   or (c.milestone_id between 'SWFA-021' and 'SWFA-030' and p.career_arrows>=c.threshold)
   or (c.milestone_id between 'SWFA-031' and 'SWFA-034' and p.career_ends>=c.threshold)
   or (c.milestone_id between 'SWFA-035' and 'SWFA-037' and p.arrows>=c.threshold)
   or (c.milestone_id between 'SWFA-038' and 'SWFA-040' and p.year_arrows>=c.threshold)
  union all
  select c.milestone_id,t.member_number,t.event_date,'reconciled ten-point marks; X remains distinct' from public.quiver_milestone_catalogue c cross join ten_progress t
   where (c.milestone_id in ('SWFA-041','SWFA-043','SWFA-044','SWFA-045') and t.career_tens>=c.threshold)
    or (c.milestone_id='SWFA-058' and t.ten_count>=c.threshold) or (c.milestone_id='SWFA-060' and t.year_tens>=c.threshold)
  union all
  select c.milestone_id,m.member_number,(select min(event_date) from events e where e.member_number=m.member_number and date_trunc('month',e.event_date)::date=m.month),'consecutive recorded calendar months'
  from public.quiver_milestone_catalogue c cross join month_streaks m where c.milestone_id between 'SWFA-107' and 'SWFA-109' and m.streak>=c.threshold
  union all
  select 'SWFA-019',member_number,min(event_date),'first recorded round format' from results where nullif(round_name,'') is not null group by member_number,round_name
  union all
  select 'SWFA-014',p.member_number,p.event_date,'four Australian meteorological seasons within a calendar year' from progress p where
   (select count(distinct floor(mod(extract(month from e.event_date)::int,12)/3.0)) from events e where e.member_number=p.member_number and extract(year from e.event_date)=extract(year from p.event_date) and e.event_date<=p.event_date)>=4
 ), evidence as (
  select milestone_id,member_number,min(occurrence_date) occurrence_date,min(evidence) evidence from candidates group by milestone_id,member_number
 ) select coalesce(jsonb_agg(to_jsonb(e)||jsonb_build_object('status','Provisional calculation','calculation_version','quiver-intelligence-1')),'[]'::jsonb) into answer from evidence e;
 return answer;
end;$$;
revoke all on function public.quiver_calculate_milestone_evidence() from public;
grant execute on function public.quiver_calculate_milestone_evidence() to authenticated;

create function public.quiver_build_calculation_report() returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare answer jsonb; calculated_evidence jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 calculated_evidence=public.quiver_calculate_milestone_evidence();
 with reconciliation as materialized (select * from public.quiver_reconciliation_rows()),
 member_stats as (
  select m.member_number,count(distinct r.event_key) filter(where r.score>0) attended,
  count(distinct r.event_key) registered,
  min(r.event_date) first_seen,max(r.event_date) last_seen,
  coalesce(sum(r.verified_arrows) filter(where r.score>0),0) arrows,
  coalesce(sum(r.verified_arrow_points) filter(where r.score>0),0) points,
  m.verified_arrows stored_arrows,m.average_arrow_score stored_average,
  not exists(select 1 from reconciliation c where c.member_number=m.member_number and not c.reconciled) all_reconciled
  from public.quiver_members m left join public.quiver_results r using(member_number) group by m.member_number
 ),
 event_stats as (
  select e.event_key,e.event_date,count(distinct r.member_number) registered,
  count(distinct r.member_number) filter(where r.score>0) attended,
  sum(r.verified_arrows) arrows,sum(r.verified_arrow_points) points
  from public.quiver_events e left join public.quiver_results r using(event_key) group by e.event_key
 ),
 milestone_audit as (
  select c.milestone_id,c.milestone_name,c.required_data,c.evaluation,
   (select count(distinct member_number) from (
    select member_number::text from public.quiver_milestones where milestone_id=c.milestone_id
    union all select e->>'member_number' from jsonb_array_elements(calculated_evidence) e where e->>'milestone_id'=c.milestone_id
   ) evidence) qualifying_members,
   case when c.milestone_id between 'SWFA-001' and 'SWFA-009' then 'implemented: distinct attended events'
    when c.milestone_id between 'SWFA-010' and 'SWFA-040' or c.milestone_id in ('SWFA-041','SWFA-043','SWFA-044','SWFA-045','SWFA-058','SWFA-060','SWFA-107','SWFA-108','SWFA-109') then 'runtime calculation; provisional'
    else 'pending validated comparable/format/eligibility definition' end implementation_status
  from public.quiver_milestone_catalogue c
 ),
 weighted as (
  select r.result_id,r.score raw_score,c.config_id,c.coefficient,c.round_maximum,
   r.score*c.coefficient weighted_points,
   'raw score x approved coefficient; denominator is configured round maximum' explanation
  from public.quiver_results r
  join public.quiver_classification_versions d on d.event_key=r.event_key and d.round_name=r.round_name and d.enabled
    and r.event_date>=d.effective_from and (d.effective_to is null or r.event_date<=d.effective_to)
    and not exists(select 1 from public.quiver_classification_versions x where x.supersedes=d.mapping_id and x.effective_from<=r.event_date)
  join public.quiver_scoring_versions c on c.enabled and not exists(select 1 from public.quiver_scoring_versions x where x.supersedes=c.config_id and x.effective_from<=r.event_date)
    and c.dimensions->>'round_name'=r.round_name and c.dimensions->>'bow_type'=r.division and c.dimensions->>'class_name'=r.class_name
    and c.dimensions->>'competition_division'=d.competition_division and c.dimensions->>'arrow_count'=r.verified_arrows::text
    and r.event_date>=c.effective_from and (c.effective_to is null or r.event_date<=c.effective_to)
  join reconciliation v on v.member_number=r.member_number and v.event_key=r.event_key and v.round_name=r.round_name and v.reconciled
  where r.score>0 and r.score<=c.round_maximum
    -- Do not apply a distance/face coefficient when source ends conflict.
    and exists(select 1 from public.quiver_ends e join public.quiver_scorecards s using(card_id)
      where s.event_key=r.event_key and s.member_number=r.member_number and e.round_name=r.round_name
      and e.distance=c.dimensions->>'distance' and e.target=c.dimensions->>'target_face')
    and not exists(select 1 from public.quiver_ends e join public.quiver_scorecards s using(card_id)
      where s.event_key=r.event_key and s.member_number=r.member_number and e.round_name=r.round_name
      and (e.distance is distinct from c.dimensions->>'distance' or e.target is distinct from c.dimensions->>'target_face'))
 )
 select jsonb_build_object('calculation_version','quiver-intelligence-1',
 'source_version',(select source_version from public.quiver_calculation_state),
 'members',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('average_arrow',case when m.all_reconciled and m.arrows>0 then m.points/m.arrows else null end,'denominator',m.arrows,'change_allowed',m.all_reconciled)) from member_stats m),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(to_jsonb(e)) from event_stats e),'[]'::jsonb),
 'reconciliation',coalesce((select jsonb_agg(to_jsonb(r)) from reconciliation r),'[]'::jsonb),
 'milestone_audit',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('zero_reason',case when m.qualifying_members>0 then null when m.implementation_status like 'pending%' then 'Definition or eligibility approval required' else 'No stored qualifying evidence; inspect runtime results and source coverage' end,'counts_basis','stored evidence; runtime candidates are reported separately')) from milestone_audit m),'[]'::jsonb),
 'milestone_evidence',calculated_evidence,
 'weighted',coalesce((select jsonb_agg(to_jsonb(w)) from weighted w),'[]'::jsonb),
 'coverage',coalesce((select jsonb_agg(jsonb_build_object('year',y.year,'result_rows',y.result_rows,'events',y.events,'linked_scorecards',y.cards,'verified_ends',y.ends)) from (
 select y.year,
 (select count(*) from public.quiver_results r where extract(year from r.event_date)=y.year) result_rows,
 (select count(*) from public.quiver_events e where extract(year from e.event_date)=y.year) events,
 (select count(*) from public.quiver_scorecards c where extract(year from c.event_date)=y.year) cards,
 (select count(*) from public.quiver_ends n join public.quiver_scorecards c using(card_id) where n.verification='Verified' and extract(year from c.event_date)=y.year) ends
 from (select distinct extract(year from event_date)::int as year from public.quiver_events where event_date is not null) y
 ) y),'[]'::jsonb),
 'raw_values_changed',false,
 'gmb_definition','Existing source %GMB retained. QBR was a wording error, confirmed by the project owner on 28 November 2026.'
 ) into answer;
 return answer;
end;$$;
revoke all on function public.quiver_build_calculation_report() from public;
grant execute on function public.quiver_build_calculation_report() to authenticated;

create function public.quiver_publish_recalculation() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare job public.quiver_recalculation_jobs; current_version bigint; report jsonb; result_id uuid;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 if tg_op<>'INSERT' then raise exception 'Recalculation history is append-only';end if;
 select * into strict job from public.quiver_recalculation_jobs where job_id=new.job_id for update;
 select source_version into current_version from public.quiver_calculation_state for update;
 if new.expected_source_version<>current_version or job.source_version<>current_version then raise exception 'Source changed since dry-run; generate a fresh report';end if;
 if job.calculation_version<>'quiver-intelligence-1' then raise exception 'Unsupported calculation version';end if;
 if job.status='completed' then raise exception 'This source/calculation version is already published';end if;
 report=public.quiver_build_calculation_report();
 new.actor_user_id=auth.uid();new.created_at=now();
 insert into public.quiver_derived_versions(job_id,source_version,calculation_version,payload,actor_user_id)
 values(job.job_id,current_version,job.calculation_version,report,auth.uid()) returning version_id into result_id;
 update public.quiver_recalculation_jobs set status='completed',attempts=attempts+1,last_error=null,completed_at=now() where job_id=job.job_id;
 update public.quiver_recalculation_jobs set status='superseded' where source_version<current_version and status in ('queued','failed');
 insert into public.quiver_snapshot_meta(meta_key,meta_value) values('derived_active',jsonb_build_object('version_id',result_id,'source_version',current_version,'calculation_version',job.calculation_version)) on conflict(meta_key) do update set meta_value=excluded.meta_value;
 return new;
end;$$;
revoke all on function public.quiver_publish_recalculation() from public;
create trigger quiver_publish_recalculation before insert or update or delete on public.quiver_recalculation_changes for each row execute function public.quiver_publish_recalculation();

-- Logs failed attempts independently of the transaction that failed. This is
-- deliberately narrow: only Data Mages may log attempts against queued jobs.
create function public.quiver_log_recalculation_retry(p_job uuid,p_error text) returns void
language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required';end if;
 update public.quiver_recalculation_jobs set attempts=attempts+1,last_error=left(p_error,1000),status='failed' where job_id=p_job and status in ('queued','failed');
 insert into public.quiver_admin_audit(actor_user_id,action,after_value) values(auth.uid(),'recalculation_retry',jsonb_build_object('job_id',p_job,'error',left(p_error,1000)));
end;$$;
revoke all on function public.quiver_log_recalculation_retry(uuid,text) from public;
grant execute on function public.quiver_log_recalculation_retry(uuid,text) to authenticated;

create function public.quiver_public_derived_summary() returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select jsonb_build_object('version_id',v.version_id,'source_version',v.source_version,'calculation_version',v.calculation_version,'published_at',v.created_at,
 'members',v.payload->'members','events',v.payload->'events','weighted',v.payload->'weighted','coverage',v.payload->'coverage','milestone_evidence',v.payload->'milestone_evidence',
 'current',v.source_version=(select source_version from public.quiver_calculation_state))
 from public.quiver_derived_versions v where v.version_id=(select (meta_value->>'version_id')::uuid from public.quiver_snapshot_meta where meta_key='derived_active');
$$;
revoke all on function public.quiver_public_derived_summary() from public;
grant execute on function public.quiver_public_derived_summary() to anon,authenticated;
