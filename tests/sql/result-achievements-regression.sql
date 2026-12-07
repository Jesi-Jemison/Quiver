begin;
insert into auth.users(id,email) values
 ('49000000-0000-0000-0000-000000000001','achievements-mage@example.invalid'),
 ('49000000-0000-0000-0000-000000000002','achievements-owner@example.invalid'),
 ('49000000-0000-0000-0000-000000000003','achievements-other@example.invalid');
insert into quiver_user_roles(user_id,role) values ('49000000-0000-0000-0000-000000000001','data_mage')
on conflict(user_id) do update set role=excluded.role;
insert into quiver_members(member_number,name) values ('969001','Achievement Fixture');
insert into quiver_user_archers(user_id,member_number,claim_status) values
 ('49000000-0000-0000-0000-000000000002','969001','approved');
insert into quiver_events(event_key,event_name,event_date)
select '__achievement_'||n,'Achievement Fixture',date '2026-01-01'+n from generate_series(1,8) n;
insert into quiver_results(result_id,member_number,member_name,event_key,event_name,event_date,status,score,rating,round_name)
select event_key,'969001','Achievement Fixture',event_key,event_name,event_date,
 case when event_key='__achievement_8' then 'Registered, did not attend' else 'Attended' end,
 case when event_key='__achievement_8' then 0 else 400 end,
 case when event_key='__achievement_2' then '65' else '66' end,'Fixture'
from quiver_events where left(event_key,14)='__achievement_';
insert into quiver_result_source_details(result_id,competition_division)
select result_id,case when result_id='__achievement_3' then 'DIV 1' when result_id='__achievement_4' then 'DIV 3' else 'DIV 2' end
from quiver_results where member_number='969001';
insert into quiver_scorecards(card_id,member_number,member_name,event_key,event_name,link_method)
values ('__achievement_card','969001','Achievement Fixture','__achievement_1','Achievement Fixture','fixture');
insert into quiver_ends(end_id,card_id,round_name,line_number,arrow_1,verification)
values ('__achievement_end','__achievement_card','Fixture',1,'X','Verified');

do $$
declare row jsonb;
begin
  if has_function_privilege('anon','quiver_read_end_source_notes(text)','execute')
      or has_table_privilege('authenticated','quiver_end_source_notes','select') then
    raise exception 'Scorecard notes are exposed directly';
  end if;
  if not exists(select from quiver_division_event_evidence where event_key='__achievement_4' and division_status='shooting_below_division') then
    raise exception 'Lower division was not flagged';
  end if;
  perform set_config('request.jwt.claim.sub','49000000-0000-0000-0000-000000000001',true);
  select value into row from jsonb_array_elements(quiver_division_recommendations()) where value->>'member_number'='969001';
  if (row->>'qualifying')::int is distinct from 3 or (row->>'division')::int is distinct from 2 then
    raise exception 'Expected three qualifying Division 2 shoots in the last five, ignoring the no-show';
  end if;
  if quiver_save_end_source_notes('__achievement_card','[{"line_number":1,"marks":["X",null,null,null,null,null],"notes":["Bronze All Gold"]}]')<>1 then
    raise exception 'Source note did not match the recorded arrows';
  end if;
  perform set_config('request.jwt.claim.sub','49000000-0000-0000-0000-000000000002',true);
  row:=quiver_member_achievements('969001');
  if (row->>'bronze_all_gold')::int is distinct from 1 or jsonb_array_length(row->'division_badges') is distinct from 5 then
    raise exception 'Expected one Bronze All Gold end and five distinct division badges';
  end if;
  perform set_config('request.jwt.claim.sub','49000000-0000-0000-0000-000000000003',true);
  if quiver_member_achievements('969001') is not null or quiver_read_end_source_notes('__achievement_card')<>'{}'::jsonb then
    raise exception 'A different member could see private notes';
  end if;
end $$;
rollback;
