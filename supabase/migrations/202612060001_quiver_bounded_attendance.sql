-- Independent attendance publication. Legacy whole-report work is NOT covered
-- by this adapter and is deliberately not superseded. No source facts updated.
create table public.quiver_calculation_invalidations (
 source_version bigint primary key, source_table text not null, operation text not null,
 old_scope jsonb, new_scope jsonb, created_at timestamptz not null default now()
);
create table public.quiver_calculation_runs (
 run_id uuid primary key default gen_random_uuid(), source_version bigint not null,
 rule_version text not null default 'attendance-positive-event-v1',
 as_of date not null, status text not null default 'waiting'
 check(status in ('waiting','running','review','published','stale','failed')),
 created_at timestamptz not null default now(), reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz, published_at timestamptz,
 unique(source_version,rule_version,as_of)
);
create table public.quiver_calculation_tasks (
 task_id uuid primary key default gen_random_uuid(), run_id uuid not null references public.quiver_calculation_runs,
 kind text not null check(kind in ('member','event')), scope_key text not null,
 status text not null default 'waiting' check(status in ('waiting','running','retrying','failed','blocked','ready','published')),
 attempts integer not null default 0, available_at timestamptz not null default now(),
 lease_token uuid, lease_until timestamptz, claimed_by uuid references auth.users(id),
 payload jsonb, elapsed_ms numeric, unique(run_id,kind,scope_key)
);
create index quiver_calculation_tasks_waiting on public.quiver_calculation_tasks(run_id,status,available_at);
create table public.quiver_calculation_attempts (
 attempt_id bigint generated always as identity primary key,
 task_id uuid not null references public.quiver_calculation_tasks,
 attempt integer not null, event text not null, error_code text, error_message text,
 actor uuid references auth.users(id), created_at timestamptz not null default now()
);
create table public.quiver_attendance_publications (
 run_id uuid primary key references public.quiver_calculation_runs, source_version bigint not null,
 rule_version text not null, as_of date not null, payload jsonb not null,
 actor uuid not null references auth.users(id), published_at timestamptz not null default now()
);
create table public.quiver_calculation_active (
 family text primary key check(family='attendance'), run_id uuid not null references public.quiver_attendance_publications
);
do $$ declare t text; begin
 foreach t in array array['quiver_calculation_invalidations','quiver_calculation_runs','quiver_calculation_tasks','quiver_calculation_attempts','quiver_attendance_publications','quiver_calculation_active'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy quiver_mage_read on public.%I for select to authenticated using(public.quiver_has_role(''data_mage''))',t);
 end loop;
end $$;

-- Notifications retain BOTH scopes, including a card reference for moved ends.
-- Global source revision conservatively invalidates every dependent cohort.
-- Display-only writes with identical values do not enqueue work.
create or replace function public.quiver_enqueue_recalculation() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v bigint; before_row jsonb; after_row jsonb;
begin
 if tg_op='UPDATE' and (to_jsonb(old)-'updated_at')=(to_jsonb(new)-'updated_at') then return null; end if;
 if tg_op<>'INSERT' then before_row=to_jsonb(old); end if;
 if tg_op<>'DELETE' then after_row=to_jsonb(new); end if;
 update public.quiver_calculation_state set source_version=source_version+1 where singleton is true returning source_version into v;
 if not found then raise exception 'Missing calculation state'; end if;
 insert into public.quiver_calculation_invalidations(source_version,source_table,operation,old_scope,new_scope)
 values(v,tg_table_name,tg_op,
  case when before_row is not null then jsonb_build_object('member_number',before_row->>'member_number','event_key',before_row->>'event_key','card_id',before_row->>'card_id') end,
  case when after_row is not null then jsonb_build_object('member_number',after_row->>'member_number','event_key',after_row->>'event_key','card_id',after_row->>'card_id') end);
 -- Keep one latest-source notification in the old queue for its unsupported
 -- metric families. Existing history is untouched; do not call it completed.
 insert into public.quiver_recalculation_jobs(source_version,affected)
 values(v,jsonb_build_object('table',tg_table_name,
  'old_scope',jsonb_build_object('member_number',before_row->>'member_number','event_key',before_row->>'event_key','card_id',before_row->>'card_id'),
  'new_scope',jsonb_build_object('member_number',after_row->>'member_number','event_key',after_row->>'event_key','card_id',after_row->>'card_id')))
 on conflict(source_version,calculation_version) do nothing;
 return null;
end $$;
-- Event type authority and source/stage corrections were missing from the old trigger set.
do $$ declare t text; begin
 foreach t in array array['quiver_event_source_details','quiver_result_source_details','quiver_scorecard_stages','quiver_source_award_evidence','quiver_calendar_events'] loop
  if to_regclass('public.'||t) is not null then
   execute format('create trigger quiver_invalidate_calculation after insert or update or delete on public.%I for each row execute function public.quiver_enqueue_recalculation()',t);
  end if;
 end loop;
end $$;

create function public.quiver_start_attendance_run(p_as_of date) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v bigint; rid uuid;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 if p_as_of is null or p_as_of>(now() at time zone 'Australia/Sydney')::date then raise exception 'Invalid as-of date'; end if;
 select source_version into v from public.quiver_calculation_state where singleton for share;
 insert into public.quiver_calculation_runs(source_version,as_of) values(v,p_as_of)
 on conflict(source_version,rule_version,as_of) do nothing returning run_id into rid;
 if rid is null then select run_id into rid from public.quiver_calculation_runs where source_version=v and rule_version='attendance-positive-event-v1' and as_of=p_as_of; return rid; end if;
 insert into public.quiver_calculation_tasks(run_id,kind,scope_key)
 select rid,'member',member_number from public.quiver_members
 union all select rid,'event',event_key from public.quiver_events where event_date<=p_as_of;
 return rid;
end $$;

-- Claim commits BEFORE work: network/statement cancellation leaves a recoverable lease.
create function public.quiver_claim_calculation(p_run uuid) returns jsonb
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
 select * into task from public.quiver_calculation_tasks where run_id=p_run and status in ('waiting','retrying') and available_at<=clock_timestamp() and attempts<5
 order by kind,scope_key for update skip locked limit 1;
 if not found then
  if not exists(select 1 from public.quiver_calculation_tasks where run_id=p_run and status<>'ready') then
   update public.quiver_calculation_runs set status='review' where run_id=p_run; return jsonb_build_object('state','review');
  end if;
  return jsonb_build_object('state','waiting');
 end if;
 update public.quiver_calculation_tasks set status='running',attempts=attempts+1,lease_token=token,lease_until=clock_timestamp()+interval '60 seconds',claimed_by=auth.uid()
 where task_id=task.task_id;
 insert into public.quiver_calculation_attempts(task_id,attempt,event,actor) values(task.task_id,task.attempts+1,'claimed',auth.uid());
 update public.quiver_calculation_runs set status='running' where run_id=p_run;
 return jsonb_build_object('state','running','task_id',task.task_id,'lease_token',token,'kind',task.kind);
end $$;

create function public.quiver_fail_calculation(p_task uuid,p_lease uuid,p_code text,p_error text) returns boolean
language plpgsql security definer set search_path=pg_catalog,public as $$
declare task public.quiver_calculation_tasks;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select * into task from public.quiver_calculation_tasks where task_id=p_task and status='running' and lease_token=p_lease and claimed_by=auth.uid() for update;
 if not found then return false; end if;
 insert into public.quiver_calculation_attempts(task_id,attempt,event,error_code,error_message,actor)
 values(p_task,task.attempts,'failed',left(p_code,50),left(p_error,1000),auth.uid());
 update public.quiver_calculation_tasks set status=case when attempts>=5 then 'failed' else 'retrying' end,
 available_at=clock_timestamp()+make_interval(secs=>least(900,5*power(2,attempts)::int)),lease_token=null,lease_until=null where task_id=p_task;
 return true;
end $$;

create function public.quiver_process_calculation(p_task uuid,p_lease uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare task public.quiver_calculation_tasks; run public.quiver_calculation_runs; output jsonb; started timestamptz=clock_timestamp(); code text; message text;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select * into strict task from public.quiver_calculation_tasks where task_id=p_task for update;
 if task.status='ready' and task.lease_token=p_lease and task.claimed_by=auth.uid() then return jsonb_build_object('state','ready','idempotent',true); end if;
 if task.status<>'running' or task.lease_token is distinct from p_lease or task.claimed_by is distinct from auth.uid() or task.lease_until<=clock_timestamp() then raise exception 'Invalid or expired lease'; end if;
 select * into strict run from public.quiver_calculation_runs where run_id=task.run_id;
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
    'no_shows',count(*) filter(where not attended and zero_row),'first_seen',min(event_date) filter(where attended),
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

-- Review is bound to exact input revision, rule and complete task manifest.
create function public.quiver_review_attendance_run(p_run uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare run public.quiver_calculation_runs; answer jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 select * into strict run from public.quiver_calculation_runs where run_id=p_run for update;
 if run.status<>'review' or run.source_version<>(select source_version from public.quiver_calculation_state where singleton) then raise exception 'Incomplete or stale run'; end if;
 select jsonb_build_object('run_id',p_run,'source_version',run.source_version,'rule_version',run.rule_version,'as_of',run.as_of,
  'member_count',count(*) filter(where kind='member'),'event_count',count(*) filter(where kind='event'),
  'summary_changes',(select coalesce(jsonb_agg(jsonb_build_object('member_number',m.member_number,
   'stored_attended',m.lifetime_attended_events,'calculated_attended',(t.payload->>'attended')::int,
   'stored_no_shows',m.registered_no_shows,'calculated_no_shows',(t.payload->>'no_shows')::int,
   'stored_first',m.first_attended,'calculated_first',t.payload->>'first_seen',
   'stored_last',m.last_attended,'calculated_last',t.payload->>'last_seen')),'[]'::jsonb)
   from public.quiver_calculation_tasks t join public.quiver_members m on m.member_number=t.scope_key
   where t.run_id=p_run and t.kind='member' and
   (m.lifetime_attended_events,m.registered_no_shows,m.first_attended,m.last_attended) is distinct from
   ((t.payload->>'attended')::int,(t.payload->>'no_shows')::int,(t.payload->>'first_seen')::date,(t.payload->>'last_seen')::date)),
  'unsupported_families',jsonb_build_array('reconciliation','milestones','weighted rating','ranking','longitudinal metrics')) into answer
 from public.quiver_calculation_tasks where run_id=p_run and status='ready';
 update public.quiver_calculation_runs set reviewed_by=auth.uid(),reviewed_at=clock_timestamp() where run_id=p_run;
 return answer;
end $$;

create function public.quiver_publish_attendance_run(p_run uuid,p_source bigint,p_rule text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare run public.quiver_calculation_runs; v bigint; payload jsonb;
begin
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
create function public.quiver_calculation_status(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 return jsonb_build_object('run',(select to_jsonb(r) from public.quiver_calculation_runs r where run_id=p_run),
 'tasks',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from(select status,count(*) n from public.quiver_calculation_tasks where run_id=p_run group by status) t),
 'legacy',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from(select status,count(*) n from public.quiver_recalculation_jobs group by status) t),
 'source_version',(select source_version from public.quiver_calculation_state where singleton),
 'last_errors',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from(select a.error_code,a.event,a.created_at,a.attempt from public.quiver_calculation_attempts a join public.quiver_calculation_tasks t using(task_id) where t.run_id=p_run and a.event in('failed','lease_expired') order by a.attempt_id desc limit 10) a));
end $$;

-- Full legacy jobs cannot be superseded by attendance-only work. Dry-run is
-- explicit and auditable; no destructive apply function exists in this slice.
do $$ declare definition text; unsafe_statement text := 'update public.quiver_recalculation_jobs set status=''superseded'' where source_version<current_version and status in (''queued'',''failed'');';
begin
 definition=pg_get_functiondef('public.quiver_publish_recalculation()'::regprocedure);
 if strpos(definition,unsafe_statement)=0 then raise exception 'Legacy publisher changed; inspect before migrating'; end if;
 execute replace(definition,unsafe_statement,'-- Retain older jobs until a coverage-proven supersession review.');
end $$;
create function public.quiver_calculation_supersession_preview() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required'; end if;
 return jsonb_build_object('legacy_outstanding',(select count(*) from public.quiver_recalculation_jobs where status in ('queued','failed')),
  'eligible',0,'reason','Attendance-only publication does not cover reconciliation, milestone and weighted calculations. Retain all legacy jobs.','applied',0);
end $$;
do $$ declare signature text; begin
 foreach signature in array array['quiver_start_attendance_run(date)','quiver_claim_calculation(uuid)','quiver_fail_calculation(uuid,uuid,text,text)','quiver_process_calculation(uuid,uuid)','quiver_review_attendance_run(uuid)','quiver_publish_attendance_run(uuid,bigint,text)','quiver_calculation_supersession_preview()','quiver_calculation_status(uuid)'] loop
  execute 'revoke all on function public.'||signature||' from public,anon,authenticated';
  execute 'grant execute on function public.'||signature||' to authenticated';
 end loop;
end $$;
