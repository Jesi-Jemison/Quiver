begin;
insert into auth.users(id,email) values ('72000000-0000-0000-0000-000000000001','mage-f@example.invalid'),('72000000-0000-0000-0000-000000000002','organiser-f@example.invalid');
insert into public.quiver_user_roles(user_id,role) values ('72000000-0000-0000-0000-000000000001','data_mage'),('72000000-0000-0000-0000-000000000002','organizer') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name) values ('972001','Fill A'),('972002','Fill B'),('972003','Fill C');
insert into public.quiver_events(event_key,event_date,event_name) values ('__fill_event','2026-01-04','Fill fixture');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url) values
 ('__fill_r1','__fill_event','972001','Fill A','2026-01-04','Fill fixture','Newcastle',100,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=f&aid=1'),
 ('__fill_r2','__fill_event','972002','Fill B','2026-01-04','Fill fixture','Newcastle',100,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=f&aid=2'),
 ('__fill_r3','__fill_event','972003','Fill C','2026-01-04','Fill fixture','Newcastle',100,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=f&aid=3');
insert into public.quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values
 ('__fill_c1','972001','Fill A','__fill_event','2026-01-04','Fill fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=f&aid=1','fixture'),
 ('__fill_c2','972002','Fill B','__fill_event','2026-01-04','Fill fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=f&aid=2','fixture');
insert into public.quiver_ends(end_id,card_id,member_number,round_name,end_number,arrow_1,arrow_2,arrow_3,arrow_4,arrow_5,arrow_6,verification) values
 ('__fill_e1a','__fill_c1','972001','Newcastle',1,'X','9','M','7','6','5','Verified'),
 ('__fill_e1b','__fill_c1','972001','Newcastle',2,'10','8','8','8','8','8','Verified'),
 ('__fill_e2a','__fill_c2','972002','Newcastle',1,'9','9','9','9','9','9','Verified'),
 ('__fill_e2b','__fill_c2','972002','Newcastle',2,'9','9','9','9','9','9','Needs review');
-- Organiser refused.
set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-0000-0000-000000000002',true);
do $$ begin
 begin perform public.quiver_fill_result_card_summaries(false); raise exception 'organiser fill allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','72000000-0000-0000-0000-000000000001',true);
do $$ declare plan jsonb; begin
 plan := public.quiver_fill_result_card_summaries(false);
 if (plan->>'results')::int <> 1 or (plan->>'left_for_review')::int <> 1 then raise exception 'Dry run wrong: %', plan; end if;
 if (select verified_arrows from public.quiver_results where result_id='__fill_r1') <> 0 then raise exception 'Dry run changed data'; end if;
 plan := public.quiver_fill_result_card_summaries(true);
 if (plan->>'results_updated')::int <> 1 then raise exception 'Apply wrong: %', plan; end if;
 if (select verified_arrows from public.quiver_results where result_id='__fill_r1') <> 12 then raise exception 'Arrows wrong'; end if;
 -- X=10, 9, M=0, 7, 6, 5 = 37; 10+8*5 = 50; total 87
 if (select verified_arrow_points from public.quiver_results where result_id='__fill_r1') <> 87 then raise exception 'Points wrong'; end if;
 if (select verified_ends from public.quiver_results where result_id='__fill_r1') <> 2 then raise exception 'Ends wrong'; end if;
 if (select verified_arrows from public.quiver_results where result_id in ('__fill_r2','__fill_r3') group by 1) <> 0 then raise exception 'Unverified or cardless result changed'; end if;
 if (public.quiver_fill_result_card_summaries(true)->>'results_updated')::int <> 0 then raise exception 'Not idempotent'; end if;
 if (select count(*) from public.quiver_admin_audit where action='fill_result_card_summaries') <> 1 then raise exception 'Audit rows wrong'; end if;
end $$;
reset role;
rollback;
