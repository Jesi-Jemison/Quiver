-- Fixture prelude for the unchanged historical reviewed-admin regression.
insert into auth.users(id,email) values('20000000-0000-0000-0000-000000000001','old-regression@example.invalid');
insert into quiver_user_roles(user_id,role) values('20000000-0000-0000-0000-000000000001','data_mage') on conflict(user_id) do update set role='data_mage';
insert into quiver_members(member_number,name) values('980001','Historical Regression Fixture');
insert into quiver_events(event_key,event_date,event_name) values('__guarded_fixture_event','2020-01-01','Historical Regression Fixture');
insert into quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,status,score) values('__guarded_fixture_result','980001','Historical Regression Fixture','__guarded_fixture_event','2020-01-01','Historical Regression Fixture','Attended',10);
