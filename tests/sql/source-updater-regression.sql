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
-- Source details, scorecard distances and the target view.
insert into quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,status,score,division,round_name) values('__updater_result','990001','Updater Fixture Archer','__updater_event','2099-01-04','Updater Fixture League','Attended',623,'Recurve','Grange');
insert into quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values('__updater_card','990001','Updater Fixture Archer','__updater_event','2099-01-04','Updater Fixture League','https://archersdiary.com/ViewScoresheet.aspx?eid=x&fid=1&aid=1','scorecard URL');
insert into quiver_ends(end_id,card_id,member_number,round_name,distance,target,end_number,line_number) values
 ('__e1','__updater_card','990001','Grange','60m','WA 122cm',1,1),('__e2','__updater_card','990001','Grange','18m','WA 40cm (3 spot)',2,2),
 ('__e3','__updater_card','990001','Grange','30m','122cm No X',3,3),('__e4','__updater_card','990001','Grange','30m','WA 80cm (6 ring)',4,4);
do $$
declare prepared jsonb; r record;
begin
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000001',true);
 prepared=public.quiver_prepare_admin_change('quiver_result_source_details','save','__updater_result',
   jsonb_build_object('result_id','__updater_result','competition_division','DIV 1','session_heading','SWFA 42 - Non League, DIV 1 - Grange - 29/11/2026','practice_time','9:00 AM','source_cells','["Fletcher, Robin"]'::jsonb));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 prepared=public.quiver_prepare_admin_change('quiver_scorecard_stages','save','__stage1',
   jsonb_build_object('stage_id','__stage1','card_id','__updater_card','stage_index',1,'distance_m',60,'target_face_raw','WA 122cm','target_type','WA','target_face_cm',122,'source_tens_including_x',2,'source_x_count',0));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 if (select competition_division from public.quiver_result_source_details where result_id='__updater_result')<>'DIV 1' then raise exception 'source details not saved'; end if;
 if (select target_face_cm from public.quiver_scorecard_stages where stage_id='__stage1')<>122 then raise exception 'stage not saved'; end if;
 for r in select * from public.quiver_end_targets where card_id='__updater_card' order by end_id loop
  if (r.end_id='__e1' and (r.target_type,r.target_face_cm,r.target_face_variant) is distinct from ('WA',122::numeric,null::text))
  or (r.end_id='__e2' and (r.target_type,r.target_face_cm,r.target_face_variant) is distinct from ('WA',40::numeric,'3 spot'))
  or (r.end_id='__e3' and (r.target_type,r.target_face_cm,r.target_face_variant) is distinct from (null::text,122::numeric,'No X'))
  or (r.end_id='__e4' and (r.target_type,r.target_face_cm,r.target_face_variant) is distinct from ('WA',80::numeric,'6 ring'))
  then raise exception 'target split wrong for %: % % %', r.end_id, r.target_type, r.target_face_cm, r.target_face_variant; end if;
 end loop;
 if (select target from public.quiver_ends where end_id='__e2')<>'WA 40cm (3 spot)' then raise exception 'original target changed'; end if;
 -- Deleting a result with source details is blocked, never cascaded.
 if not exists(select 1 from jsonb_array_elements(public.quiver_admin_dependencies('quiver_results','__updater_result')) d where d->>'table'='public.quiver_result_source_details') then raise exception 'dependency not reported'; end if;
end $$;
-- New archers: provisional member, their result, and a private notice, all through review.
-- Shoot type: source value recorded; a Data Mage's change is labelled and kept.
do $$
declare prepared jsonb;
begin
 perform set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000001',true);
 prepared=public.quiver_prepare_admin_change('quiver_members','save','990002',
   jsonb_build_object('member_number','990002','name','Fixture Newcomer','original_name','Newcomer, Fixture','source_kind','source updater (provisional)'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 prepared=public.quiver_prepare_admin_change('quiver_results','save','__updater_new_result',
   jsonb_build_object('result_id','__updater_new_result','member_number','990002','member_name','Fixture Newcomer','event_key','__updater_event','event_date','2099-01-04','event_name','Updater Fixture League','status','Attended','score',301,'division','Longbow','round_name','Grange'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 prepared=public.quiver_prepare_admin_change('quiver_data_quality','save','src-fixture',
   jsonb_build_object('issue_id','src-fixture','issue','New archer from Archer''s Diary','event_date','2099-01-04','member_number','990002','member_name','Fixture Newcomer','review','added as provisional member 990002'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 if (select source_kind from public.quiver_members where member_number='990002')<>'source updater (provisional)' then raise exception 'provisional member not saved'; end if;
 if not exists(select 1 from public.quiver_results where result_id='__updater_new_result' and member_number='990002') then raise exception 'new archer result not saved'; end if;
 if not exists(select 1 from public.quiver_data_quality where issue_id='src-fixture') then raise exception 'notice not saved'; end if;
 -- Updater records the source's shoot type.
 prepared=public.quiver_prepare_admin_change('quiver_event_source_details','save','__updater_event',
   jsonb_build_object('event_key','__updater_event','source_shoot_type','non_league','shoot_type','non_league','shoot_type_source','results headings','competition_divisions','["DIV 1","DIV 2"]'::jsonb));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 if (select shoot_type_source from public.quiver_event_source_details where event_key='__updater_event')<>'results headings' then raise exception 'source shoot type label wrong'; end if;
 -- A Data Mage changes it by hand (partial row, as the editor sends).
 prepared=public.quiver_prepare_admin_change('quiver_event_source_details','save','__updater_event',jsonb_build_object('event_key','__updater_event','shoot_type','league'));
 perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
 perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
 if (select (shoot_type,shoot_type_source,source_shoot_type) from public.quiver_event_source_details where event_key='__updater_event')
    is distinct from ('league'::text,'Data Mage'::text,'non_league'::text) then raise exception 'manual shoot type not labelled'; end if;
 begin
  prepared=public.quiver_prepare_admin_change('quiver_event_source_details','save','__updater_event',jsonb_build_object('event_key','__updater_event','shoot_type','sometimes'));
  perform public.quiver_review_admin_change((prepared->>'request_id')::uuid);
  perform public.quiver_commit_admin_change((prepared->>'request_id')::uuid,prepared->>'phrase');
  raise exception 'invalid shoot type accepted';
 exception when check_violation then null;
 end;
end $$;
-- Public can read source details, stages and the view; nobody writes directly.
set local role anon;
do $$ begin
 if (select count(*) from public.quiver_result_source_details where result_id='__updater_result')<>1 then raise exception 'public cannot read source details'; end if;
 if (select count(*) from public.quiver_scorecard_stages where card_id='__updater_card')<>1 then raise exception 'public cannot read stages'; end if;
 if (select count(*) from public.quiver_end_targets where card_id='__updater_card')<>4 then raise exception 'public cannot read target view'; end if;
 if (select shoot_type from public.quiver_event_source_details where event_key='__updater_event')<>'league' then raise exception 'public cannot read shoot type'; end if;
 begin insert into public.quiver_scorecard_stages(stage_id,card_id,stage_index,target_face_raw) values('x','__updater_card',2,'x'); raise exception 'anon insert allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Direct writes and anonymous reads are blocked by RLS/grants.
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',true);
do $$ begin
 if (select count(*) from public.quiver_upcoming_registrations)<>0 then raise exception 'non-mage can read registrations'; end if;
 if (select count(*) from public.quiver_data_quality where issue_id='src-fixture')<>0 then raise exception 'non-mage can read data-quality notices'; end if;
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
