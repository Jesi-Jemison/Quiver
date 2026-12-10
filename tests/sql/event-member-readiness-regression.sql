begin;
insert into auth.users(id,email) values ('73000000-0000-0000-0000-000000000001','mage-r@example.invalid'),('73000000-0000-0000-0000-000000000002','organiser-r@example.invalid'),('73000000-0000-0000-0000-000000000003','plain-r@example.invalid');
insert into public.quiver_user_roles(user_id,role) values ('73000000-0000-0000-0000-000000000001','data_mage'),('73000000-0000-0000-0000-000000000002','organizer') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name) values ('973001','Ready A');
insert into public.quiver_events(event_key,event_date,event_name) values ('__ready_event','2026-01-04','Readiness fixture');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url) values
 ('__ready_r1','__ready_event','973001','Ready A','2026-01-04','Readiness fixture','Newcastle',500,'Attended','40','https://archersdiary.com/ViewScoresheet.aspx?eid=r&aid=1');
set local role authenticated;
-- A signed-in member with no staff role is refused, as is a call with no user.
select set_config('request.jwt.claim.sub','73000000-0000-0000-0000-000000000003',true);
do $$ begin
 begin perform * from public.quiver_event_readiness(); raise exception 'plain user event readiness allowed'; exception when insufficient_privilege then null; end;
 begin perform * from public.quiver_member_readiness(); raise exception 'plain user member readiness allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 begin perform * from public.quiver_event_readiness(); raise exception 'anonymous event readiness allowed'; exception when insufficient_privilege then null; end;
end $$;
-- Organiser and Data Mage can read, and the fixture event reports what is stored and what is missing.
select set_config('request.jwt.claim.sub','73000000-0000-0000-0000-000000000002',true);
do $$ declare e record; n integer; begin
 select * into e from public.quiver_event_readiness() where event_key='__ready_event';
 if e.attended_scored <> 1 or e.with_scorecard <> 0 then raise exception 'Event counts wrong: %', row_to_json(e); end if;
 if e.reasons is null or cardinality(e.reasons) = 0 then raise exception 'Missing evidence not named'; end if;
 select count(*) into n from public.quiver_member_readiness() where member_number='973001';
 if n <> 1 then raise exception 'Member readiness row missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','73000000-0000-0000-0000-000000000001',true);
do $$ begin perform * from public.quiver_event_readiness(); perform * from public.quiver_member_readiness(); end $$;
reset role;
rollback;
