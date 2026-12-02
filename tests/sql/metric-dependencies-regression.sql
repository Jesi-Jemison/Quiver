begin;
insert into auth.users(id,email) values('60000000-0000-0000-0000-000000000001','dependency-fixture@example.invalid');
insert into quiver_user_roles(user_id,role) values('60000000-0000-0000-0000-000000000001','data_mage') on conflict(user_id) do update set role=excluded.role;
set local role anon;
do $$ begin begin perform quiver_dependency_status(2026);raise exception 'Anonymous access allowed';exception when insufficient_privilege then null;end;end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-0000-0000-000000000001',true);
select quiver_evaluate_dependencies(2026);
select quiver_evaluate_dependencies(2026);
do $$ declare report jsonb;begin
 report:=quiver_dependency_status(2026);
 if jsonb_array_length(report->'metrics')<>6 then raise exception 'Missing systems';end if;
 if not exists(select 1 from jsonb_array_elements(report->'metrics') x where x->>'metric_key'='annual_attendance' and x->>'state'='rule_pending') then raise exception 'Unknown calendar became award';end if;
 begin perform quiver_evaluate_dependencies(1900);raise exception 'Invalid year accepted';exception when invalid_parameter_value then null;end;
end $$;
reset role;
do $$ begin
 if (select count(*) from quiver_dependency_jobs where scope='year:2026')<>7 then raise exception 'Jobs not deduplicated';end if;
 if (select count(*) from quiver_metric_evaluations where scope='year:2026')<>6 then raise exception 'Evaluation not idempotent';end if;
end $$;
-- Source-only dimension corrections queue a fresh scan without rewriting a metric.
insert into quiver_members(member_number,name) values('970003','Dependency fixture');
insert into quiver_events(event_key,event_date,event_name) values('__dependency_event','2026-01-04','Dependency fixture');
insert into quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status) values('__dependency_result','__dependency_event','970003','Dependency fixture','2026-01-04','Dependency fixture','Newcastle',0,'Registered, did not attend');
do $$ begin
 if not (select pending from quiver_dependency_revisions where year=2026) then raise exception 'Source changes not queued';end if;
end $$;
set local role authenticated;
select quiver_process_dependency_scans(3);
do $$ declare r jsonb;begin
 r:=quiver_dependency_status(2026);
 if exists(select 1 from jsonb_array_elements(r->'metrics') x where (x->>'stale')::boolean) then raise exception 'Current scan still stale';end if;
end $$;
reset role;
rollback;
