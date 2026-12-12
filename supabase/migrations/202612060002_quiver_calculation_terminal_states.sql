-- Report exhausted work explicitly, and let a Data Mage reopen an individual
-- failed/blocked task with a reason while retaining its full attempt history.
create or replace function public.quiver_claim_calculation(p_run uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare task public.quiver_calculation_tasks; run public.quiver_calculation_runs; token uuid=gen_random_uuid();
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select * into strict run from public.quiver_calculation_runs where run_id=p_run for update;
 if run.source_version<>(select source_version from public.quiver_calculation_state where singleton) then
  update public.quiver_calculation_runs set status='stale' where run_id=p_run; return jsonb_build_object('state','stale');
 end if;
 if run.status not in ('waiting','running') then return jsonb_build_object('state',run.status); end if;
 -- Persist every lease loss before retrying; expired work is never silently lost.
 insert into public.quiver_calculation_attempts(task_id,attempt,event,error_code,actor)
 select task_id,attempts,'lease_expired','LEASE_EXPIRED',auth.uid() from public.quiver_calculation_tasks
 where run_id=p_run and status='running' and lease_until<clock_timestamp();
 update public.quiver_calculation_tasks set status=case when attempts>=5 then 'failed' else 'retrying' end,
 available_at=clock_timestamp()+interval '30 seconds',lease_token=null,lease_until=null
 where run_id=p_run and status='running' and lease_until<clock_timestamp();
 update public.quiver_calculation_tasks set status='failed'
 where run_id=p_run and status in ('waiting','retrying') and attempts>=5;
 select * into task from public.quiver_calculation_tasks where run_id=p_run and status in ('waiting','retrying') and available_at<=clock_timestamp() and attempts<5
 order by kind,scope_key for update skip locked limit 1;
 if not found then
  if not exists(select 1 from public.quiver_calculation_tasks where run_id=p_run and status in ('waiting','retrying','running')) then
   if exists(select 1 from public.quiver_calculation_tasks where run_id=p_run and status in ('failed','blocked')) then
    update public.quiver_calculation_runs set status='failed' where run_id=p_run;
    return jsonb_build_object('state','failed',
     'failed_tasks',(select count(*) from public.quiver_calculation_tasks where run_id=p_run and status='failed'),
     'blocked_tasks',(select count(*) from public.quiver_calculation_tasks where run_id=p_run and status='blocked'));
   end if;
   update public.quiver_calculation_runs set status='review' where run_id=p_run;
   return jsonb_build_object('state','review');
  end if;
  return jsonb_build_object('state','waiting');
 end if;
 update public.quiver_calculation_tasks set status='running',attempts=attempts+1,lease_token=token,lease_until=clock_timestamp()+interval '60 seconds',claimed_by=auth.uid()
 where task_id=task.task_id;
 insert into public.quiver_calculation_attempts(task_id,attempt,event,actor) values(task.task_id,task.attempts+1,'claimed',auth.uid());
 update public.quiver_calculation_runs set status='running' where run_id=p_run;
 return jsonb_build_object('state','running','task_id',task.task_id,'lease_token',token,'kind',task.kind);
end $$;

create function public.quiver_reopen_failed_calculation(p_run uuid,p_task uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare run public.quiver_calculation_runs; task public.quiver_calculation_tasks; source_now bigint;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 if nullif(btrim(p_reason),'') is null then raise exception 'A reason is required to reopen calculation work'; end if;
 select source_version into strict source_now from public.quiver_calculation_state where singleton for share;
 select * into strict run from public.quiver_calculation_runs where run_id=p_run for update;
 if run.source_version is distinct from source_now then
  update public.quiver_calculation_runs set status='stale' where run_id=p_run;
  return jsonb_build_object('state','stale');
 end if;
 if run.status<>'failed' then raise exception 'Only failed runs can be reopened'; end if;
 select * into strict task from public.quiver_calculation_tasks where task_id=p_task and run_id=p_run for update;
 if task.status not in ('failed','blocked') then raise exception 'Only failed or blocked tasks can be reopened'; end if;
 insert into public.quiver_calculation_attempts(task_id,attempt,event,error_code,error_message,actor)
 values(p_task,task.attempts,'reopened','OPERATOR_REOPENED',left(btrim(p_reason),1000),auth.uid());
 update public.quiver_calculation_tasks set status='waiting',attempts=0,available_at=clock_timestamp(),
  lease_token=null,lease_until=null,claimed_by=null,payload=null,elapsed_ms=null where task_id=p_task;
 update public.quiver_calculation_runs set status='waiting',reviewed_by=null,reviewed_at=null where run_id=p_run;
 return jsonb_build_object('state','reopened','task_id',p_task,'prior_attempts',task.attempts);
end $$;

revoke all on function public.quiver_claim_calculation(uuid) from public,anon,authenticated;
grant execute on function public.quiver_claim_calculation(uuid) to authenticated;
revoke all on function public.quiver_reopen_failed_calculation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.quiver_reopen_failed_calculation(uuid,uuid,text) to authenticated;
