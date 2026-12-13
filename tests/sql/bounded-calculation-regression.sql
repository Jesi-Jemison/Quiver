-- Disposable synthetic database only. All fixture changes roll back.
begin;
insert into auth.users(id,email) values('60000000-0000-0000-0000-000000000001','queue-mage@example.invalid'),('60000000-0000-0000-0000-000000000002','queue-member@example.invalid');
insert into quiver_user_roles(user_id,role) values('60000000-0000-0000-0000-000000000001','data_mage'),('60000000-0000-0000-0000-000000000002','member') on conflict(user_id) do update set role=excluded.role;
insert into quiver_members(member_number,name) values('980001','Queue fixture'),('980002','No attendance');
insert into quiver_events(event_key,event_date,event_name) values('__queue_early','2020-01-01','Registration'),('__queue_shoot','2020-02-29','Shoot'),('__queue_future','2099-01-01','Future');
insert into quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,score,status)
values('__queue_reg','980001','Queue fixture','__queue_early','2020-01-01','Registration',0,'Registered'),
('__queue_positive','980001','Queue fixture','__queue_shoot','2020-02-29','Shoot',20,'Attended'),
('__queue_zero','980001','Queue fixture','__queue_shoot','2020-02-29','Shoot',0,'Registered'),
('__queue_second','980001','Queue fixture','__queue_shoot','2020-02-29','Shoot',10,'Attended'),
('__queue_future','980001','Queue fixture','__queue_future','2099-01-01','Future',50,'Attended');
insert into quiver_events(event_key,event_date,event_name) values('__queue_after','2020-03-01','After first shoot');
insert into quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,score,status) values
('__queue_postzero','980001','Queue fixture','__queue_after','2020-03-01','After first shoot',0,'Registered'),
('__queue_unseen','980002','No attendance','__queue_early','2020-01-01','Registration',0,'Registered');

do $$ declare rid uuid; stale_run uuid; claim jsonb; second_claim jsonb; review jsonb; p jsonb; v bigint; old_v bigint; denied boolean; n integer=0;
begin
 perform set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000002',true);
 denied=false; begin perform quiver_start_attendance_run('2020-03-01'); exception when others then denied=true; end;
 if not denied then raise exception 'Member started private run'; end if;
 perform set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000001',true);
 select source_version into old_v from quiver_calculation_state;
 update quiver_results set score=score where result_id='__queue_positive';
 if (select source_version from quiver_calculation_state)<>old_v then raise exception 'Unchanged write created work'; end if;
 insert into quiver_event_source_details(event_key,shoot_type) values('__queue_shoot','league');
 select source_version into old_v from quiver_calculation_state;
 update quiver_event_source_details set shoot_type='non_league' where event_key='__queue_shoot';
 if (select source_version from quiver_calculation_state)<=old_v then raise exception 'Event type did not invalidate calculations'; end if;
 select source_version into old_v from quiver_calculation_state;
 update quiver_event_source_details set updated_at=clock_timestamp() where event_key='__queue_shoot';
 if (select source_version from quiver_calculation_state)<>old_v then raise exception 'Timestamp-only write created work'; end if;
 rid=quiver_start_attendance_run('2020-03-01');
 if rid<>quiver_start_attendance_run('2020-03-01') then raise exception 'Run identity not idempotent'; end if;
 -- Claim separate tasks before execution, proving no duplicate live claims.
 claim=quiver_claim_calculation(rid); second_claim=quiver_claim_calculation(rid);
 if claim->>'task_id'=second_claim->>'task_id' then raise exception 'Duplicate claim'; end if;
 denied=false; begin perform quiver_process_calculation((claim->>'task_id')::uuid,gen_random_uuid()); exception when others then denied=true; end;
 if not denied then raise exception 'Wrong lease accepted'; end if;
 perform quiver_process_calculation((claim->>'task_id')::uuid,(claim->>'lease_token')::uuid);
 if not (quiver_process_calculation((claim->>'task_id')::uuid,(claim->>'lease_token')::uuid)->>'idempotent')::boolean then raise exception 'Retry not idempotent'; end if;
 -- Lease recovery persists audit and obeys backoff and attempt cap.
 update quiver_calculation_tasks set lease_until=clock_timestamp()-interval '1 second',attempts=5 where task_id=(second_claim->>'task_id')::uuid;
 claim=quiver_claim_calculation(rid);
 if not exists(select 1 from quiver_calculation_tasks where task_id=(second_claim->>'task_id')::uuid and status='failed') then raise exception 'Attempt cap missing'; end if;
 if not exists(select 1 from quiver_calculation_attempts where task_id=(second_claim->>'task_id')::uuid and event='lease_expired') then raise exception 'Lost lease not audited'; end if;
 if claim->>'state'='running' then perform quiver_process_calculation((claim->>'task_id')::uuid,(claim->>'lease_token')::uuid); end if;
 loop
  n=n+1; if n>1000 then raise exception 'Worker did not converge'; end if;
  claim=quiver_claim_calculation(rid);
  exit when claim->>'state'='failed';
  if claim->>'state'<>'running' then raise exception 'Unexpected worker state: %',claim; end if;
  perform quiver_process_calculation((claim->>'task_id')::uuid,(claim->>'lease_token')::uuid);
 end loop;
 if (select status from quiver_calculation_runs where run_id=rid)<>'failed' then raise exception 'Exhausted task did not fail the run'; end if;
 if claim->>'failed_tasks'<>'1' then raise exception 'Terminal state did not report failed task count: %',claim; end if;
 denied=false; begin perform quiver_reopen_failed_calculation(rid,(second_claim->>'task_id')::uuid,'   '); exception when others then denied=true; end;
 if not denied then raise exception 'Blank reopen reason accepted'; end if;
 if (quiver_reopen_failed_calculation(rid,(second_claim->>'task_id')::uuid,'Synthetic regression retry')->>'state')<>'reopened' then raise exception 'Explicit task reopen failed'; end if;
 if not exists(select 1 from quiver_calculation_attempts where task_id=(second_claim->>'task_id')::uuid and event='reopened' and error_message='Synthetic regression retry') then raise exception 'Reopen reason was not retained'; end if;
 loop
  n=n+1; if n>2000 then raise exception 'Reopened worker did not converge'; end if;
  claim=quiver_claim_calculation(rid);
  exit when claim->>'state'='review';
  if claim->>'state'<>'running' then raise exception 'Unexpected state after reopen: %',claim; end if;
  perform quiver_process_calculation((claim->>'task_id')::uuid,(claim->>'lease_token')::uuid);
 end loop;
 select source_version into v from quiver_calculation_state;
 denied=false; begin perform quiver_publish_attendance_run(rid,v,'attendance-positive-baseline-v2'); exception when others then denied=true; end;
 if not denied then raise exception 'Unreviewed publication'; end if;
 review=quiver_review_attendance_run(rid);
 denied=false; begin perform quiver_publish_attendance_run(rid,null,null); exception when others then denied=true; end;
 if not denied then raise exception 'Null source/rule confirmation accepted'; end if;
 select payload into p from quiver_calculation_tasks where run_id=rid and kind='member' and scope_key='980001';
 if p->>'attended'<>'1' or p->>'registered'<>'3' or p->>'eligible_registered'<>'2' or p->>'prebaseline_registrations'<>'1' or p->>'no_shows'<>'1' or p->>'first_seen'<>'2020-02-29' or p->>'first_registration'<>'2020-01-01' then raise exception 'Attendance semantics failed: %',p; end if;
 select payload into p from quiver_calculation_tasks where run_id=rid and kind='member' and scope_key='980002';
 if p->>'first_seen' is not null or p->>'attended'<>'0' or p->>'no_shows'<>'0' or p->>'prebaseline_registrations'<>'1' then raise exception 'Unknown attendance converted to date'; end if;
 perform quiver_publish_attendance_run(rid,v,'attendance-positive-baseline-v2');
 perform quiver_publish_attendance_run(rid,v,'attendance-positive-baseline-v2');
 if (select count(*) from quiver_attendance_publications where run_id=rid)<>1 then raise exception 'Duplicate publication'; end if;
 if (quiver_calculation_supersession_preview()->>'eligible')::int<>0 then raise exception 'Attendance superseded unique legacy work'; end if;
 -- Moves invalidate BOTH parents, stale publication leaves active version unchanged.
 stale_run=quiver_start_attendance_run('2020-02-29');
 update quiver_results set member_number='980002' where result_id='__queue_positive';
 if not exists(select 1 from quiver_calculation_invalidations where old_scope->>'member_number'='980001' and new_scope->>'member_number'='980002') then raise exception 'Move invalidation lost old scope'; end if;
 if quiver_claim_calculation(stale_run)->>'state'<>'stale' then raise exception 'Stale source claimed'; end if;
 denied=false; begin perform quiver_publish_attendance_run(stale_run,v,'attendance-positive-baseline-v2'); exception when others then denied=true; end;
 if not denied or (select run_id from quiver_calculation_active where family='attendance')<>rid then raise exception 'Failed publish changed active version'; end if;
end $$;
-- RLS and grants prevent API reads or writes by ordinary Members.
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000002',true);
do $$ begin
 if exists(select 1 from quiver_calculation_tasks) or exists(select 1 from quiver_attendance_publications) then raise exception 'Private calculation leaked'; end if;
end $$;
do $$ declare denied boolean=false; begin
 begin perform quiver_reopen_failed_calculation('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000000','member cannot reopen'); exception when others then denied=true; end;
 if not denied then raise exception 'Member reopened private calculation work'; end if;
end $$;
reset role;
rollback;
