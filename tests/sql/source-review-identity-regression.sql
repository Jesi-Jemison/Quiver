begin;
insert into auth.users(id,email) values ('52000000-0000-0000-0000-000000000001','reviewer@example.invalid');
insert into public.quiver_user_roles(user_id,role) values ('52000000-0000-0000-0000-000000000001','data_mage') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name,original_name) values
 ('900001','Exact archer','Shared Alias'),('900002','Other archer','Shared Alias');
insert into public.quiver_data_quality(issue_id,issue,event_date,member_number,member_name,event_id,scorecard_url) values
 ('__review_exact','Unmatched source','2026-11-01','900001','Shared Alias','123','https://archersdiary.com/scorecard.aspx?id=123'),
 ('__review_alias','Unmatched source','2026-11-01',null,'Shared Alias','123','https://archersdiary.com/scorecard.aspx?id=124');
set local role authenticated;
select set_config('request.jwt.claim.sub','52000000-0000-0000-0000-000000000001',true);
do $$ declare exact_row jsonb; alias_row jsonb; begin
 select x into exact_row from jsonb_array_elements(public.quiver_intelligence_page('sources','__review_exact')->'candidates') x;
 if exact_row->>'candidate_member' <> '900001' then raise exception 'Exact member number lost to alias collision: %',exact_row;end if;
 select x into alias_row from jsonb_array_elements(public.quiver_intelligence_page('sources','__review_alias')->'candidates') x;
 if alias_row->>'candidate_member' is not null then raise exception 'Ambiguous alias suggested a member';end if;
end $$;
rollback;

