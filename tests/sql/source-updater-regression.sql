-- Source updater: upcoming registrations are private and only writable through
-- the reviewed admin workflow. Synthetic data, rolled back.
begin;
insert into auth.users(id,email) values('30000000-0000-0000-0000-000000000001','updater-mage@example.invalid'),('30000000-0000-0000-0000-000000000002','updater-member@example.invalid');
insert into quiver_user_roles(user_id,role) values('30000000-0000-0000-0000-000000000001','data_mage') on conflict(user_id) do update set role='data_mage';
insert into quiver_members(member_number,name) values('990001','Updater Fixture Archer');
insert into quiver_events(event_key,event_date,event_name,registered_count) values('__updater_event','2099-01-04','Updater Fixture League',0);
do $$
declare prepared jsonb; n int;
begin
 if public.quiver_admin_table_key('quiver_upcoming_registrations') is distinct from 'registration_id' then raise exception 'registrations not editable'; end if;
 if public.quiver_admin_table_key('quiver_results') is distinct from 'result_id' then raise exception 'existing editor key lost'; end if;
 if public.quiver_admin_table_key('quiver_recalculation_changes') is distinct from 'change_id' then raise exception 'intelligence editor key lost'; end if;
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000001',true);
 prepared=public.quiver_prepare_admin_change('quiver_upcoming_registrations','save','reg1',
   jsonb_build_object('registration_id','reg1','event_key','__updater_event','source_name','Archer, Updater Fixture','member_number','990001','ozbow',30,'source_sha256',repeat('a',64),'updater_version','test'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 select count(*) into n from public.quiver_upcoming_registrations where registration_id='reg1' and status='registered' and member_number='990001';
 if n<>1 then raise exception 'registration not saved'; end if;
 -- A new archer can be registered without a member number.
 prepared=public.quiver_prepare_admin_change('quiver_upcoming_registrations','save','reg2',
   jsonb_build_object('registration_id','reg2','event_key','__updater_event','source_name','Newcomer, Fixture','source_sha256',repeat('a',64),'updater_version','test'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 -- Withdrawal is an update, never a delete.
 prepared=public.quiver_prepare_admin_change('quiver_upcoming_registrations','save','reg2',jsonb_build_object('registration_id','reg2','status','withdrawn'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 if (select status from public.quiver_upcoming_registrations where registration_id='reg2')<>'withdrawn' then raise exception 'withdrawal not saved'; end if;
 -- Members cannot use the workflow.
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',true);
 begin
  perform public.quiver_prepare_admin_change('quiver_upcoming_registrations','save','reg3',jsonb_build_object('registration_id','reg3'));
  raise exception 'member was allowed to prepare';
 exception when others then if sqlerrm not like '%Data Mage access required%' then raise; end if;
 end;
end $$;
-- Direct writes and anonymous reads are blocked by RLS/grants.
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',true);
do $$ begin
 if (select count(*) from public.quiver_upcoming_registrations)<>0 then raise exception 'non-mage can read registrations'; end if;
 begin insert into public.quiver_upcoming_registrations(registration_id,event_key,source_name,source_sha256,updater_version) values('x','__updater_event','x',repeat('a',64),'x'); raise exception 'direct insert allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform 1 from public.quiver_upcoming_registrations; raise exception 'anon can read registrations';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
