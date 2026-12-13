-- Positive-attendance baseline: registrations remain facts; pre-first-shoot zeros are not member no-shows.
-- Existing v1 runs and all unsupported legacy jobs remain preserved, but v1 publication is refused.
create or replace function public.quiver_start_attendance_run(p_as_of date) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v bigint; rid uuid;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 if p_as_of is null or p_as_of>(now() at time zone 'Australia/Sydney')::date then raise exception 'Invalid as-of date'; end if;
 select source_version into v from public.quiver_calculation_state where singleton for share;
 insert into public.quiver_calculation_runs(source_version,rule_version,as_of) values(v,'attendance-positive-baseline-v2',p_as_of)
 on conflict(source_version,rule_version,as_of) do nothing returning run_id into rid;
 if rid is null then select run_id into rid from public.quiver_calculation_runs where source_version=v and rule_version='attendance-positive-baseline-v2' and as_of=p_as_of; return rid; end if;
 insert into public.quiver_calculation_tasks(run_id,kind,scope_key)
 select rid,'member',member_number from public.quiver_members
 union all select rid,'event',event_key from public.quiver_events where event_date<=p_as_of;
 return rid;
end $$;

create or replace function public.quiver_process_calculation(p_task uuid,p_lease uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare task public.quiver_calculation_tasks; run public.quiver_calculation_runs; output jsonb; started timestamptz=clock_timestamp(); code text; message text;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select * into strict task from public.quiver_calculation_tasks where task_id=p_task for update;
 if task.status='ready' and task.lease_token=p_lease and task.claimed_by=auth.uid() then return jsonb_build_object('state','ready','idempotent',true); end if;
 if task.status<>'running' or task.lease_token is distinct from p_lease or task.claimed_by is distinct from auth.uid() or task.lease_until<=clock_timestamp() then raise exception 'Invalid or expired lease'; end if;
 select * into strict run from public.quiver_calculation_runs where run_id=task.run_id;
 if run.rule_version is distinct from 'attendance-positive-baseline-v2' then raise exception 'Outdated attendance run: stage baseline v2';end if;
 if run.source_version<>(select source_version from public.quiver_calculation_state where singleton) then
  update public.quiver_calculation_runs set status='stale' where run_id=run.run_id;
  return jsonb_build_object('state','stale');
 end if;
 begin
  if task.kind='member' then
   with events as (
    select event_key,min(event_date) event_date,bool_or(score>0) attended,bool_or(score=0) zero_row,
    jsonb_agg(jsonb_build_object('result_id',result_id,'event_date',event_date,'score',score) order by result_id) source_rows
    from public.quiver_results where member_number=task.scope_key and event_date<=run.as_of group by event_key
   ) select jsonb_build_object('member_number',task.scope_key,'registered',count(*),'attended',count(*) filter(where attended),
    'no_shows',count(*) filter(where not attended and zero_row and event_date>=(select min(event_date) from events where attended)),
    'eligible_registered',count(*) filter(where event_date>=(select min(event_date) from events where attended)),
    'prebaseline_registrations',count(*) filter(where (select min(event_date) from events where attended) is null or event_date<(select min(event_date) from events where attended)),'first_seen',min(event_date) filter(where attended),
    'last_seen',max(event_date) filter(where attended),'first_registration',min(event_date),'last_registration',max(event_date),
    'as_of',run.as_of,'state','Calculated','rule_version',run.rule_version,'source_version',run.source_version,
    'calendar_eligibility','Not certified: held-event calendar completeness pending',
    'evidence',coalesce(jsonb_agg(to_jsonb(events) order by event_date,event_key),'[]'::jsonb)) into output from events;
  else
   with members as (
    select member_number,bool_or(score>0) attended,bool_or(score=0) zero_row,
    jsonb_agg(jsonb_build_object('result_id',result_id,'event_date',event_date,'score',score) order by result_id) source_rows from public.quiver_results
    where event_key=task.scope_key and event_date<=run.as_of group by member_number
   ) select jsonb_build_object('event_key',task.scope_key,'registered',count(*),'attended',count(*) filter(where attended),
    'no_shows',count(*) filter(where not attended and zero_row),'as_of',run.as_of,'state','Calculated',
    'rule_version',run.rule_version,'source_version',run.source_version,
    'evidence',coalesce(jsonb_agg(to_jsonb(members) order by member_number),'[]'::jsonb)) into output from members;
  end if;
  update public.quiver_calculation_tasks set status='ready',payload=output,elapsed_ms=extract(epoch from clock_timestamp()-started)*1000 where task_id=p_task;
  insert into public.quiver_calculation_attempts(task_id,attempt,event,actor) values(p_task,task.attempts,'ready',auth.uid());
  return jsonb_build_object('state','ready','elapsed_ms',extract(epoch from clock_timestamp()-started)*1000);
 exception when query_canceled or others then
  get stacked diagnostics code=returned_sqlstate,message=message_text;
  perform public.quiver_fail_calculation(p_task,p_lease,code,message);
  return jsonb_build_object('state','retrying','code',code);
 end;
end $$;

create or replace function public.quiver_publish_attendance_run(p_run uuid,p_source bigint,p_rule text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare run public.quiver_calculation_runs; v bigint; payload jsonb;
begin
 if p_rule is distinct from 'attendance-positive-baseline-v2' then raise exception 'Outdated attendance rule: stage and review baseline v2';end if;
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select source_version into v from public.quiver_calculation_state where singleton for update;
 select * into strict run from public.quiver_calculation_runs where run_id=p_run for update;
 if run.source_version is distinct from v or p_source is distinct from v or p_rule is distinct from run.rule_version then raise exception 'Stale source or rule'; end if;
 if run.status='published' then return p_run; end if;
 if run.status<>'review' or run.reviewed_by is distinct from auth.uid() or run.reviewed_at is null or run.reviewed_at<clock_timestamp()-interval '30 minutes'
  or exists(select 1 from public.quiver_calculation_tasks t where t.run_id=p_run and (t.status<>'ready' or t.payload is null)) then raise exception 'Complete reviewed run required'; end if;
 if (select count(*) from public.quiver_calculation_tasks where run_id=p_run and kind='member')<>(select count(*) from public.quiver_members)
 or (select count(*) from public.quiver_calculation_tasks where run_id=p_run and kind='event')<>(select count(*) from public.quiver_events where event_date<=run.as_of) then raise exception 'Manifest mismatch'; end if;
 select jsonb_build_object('members',coalesce(jsonb_agg(t.payload order by scope_key) filter(where kind='member'),'[]'::jsonb),
 'events',coalesce(jsonb_agg(t.payload order by scope_key) filter(where kind='event'),'[]'::jsonb)) into payload from public.quiver_calculation_tasks t where run_id=p_run;
 insert into public.quiver_attendance_publications(run_id,source_version,rule_version,as_of,payload,actor) values(p_run,v,run.rule_version,run.as_of,payload,auth.uid());
 insert into public.quiver_calculation_active(family,run_id) values('attendance',p_run) on conflict(family) do update set run_id=excluded.run_id;
 update public.quiver_calculation_tasks set status='published' where run_id=p_run;
 update public.quiver_calculation_runs set status='published',published_at=clock_timestamp() where run_id=p_run;
 return p_run;
end $$;
