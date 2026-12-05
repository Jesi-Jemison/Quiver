begin;
insert into auth.users(id,email) values ('71000000-0000-0000-0000-000000000001','mage-q@example.invalid'),('71000000-0000-0000-0000-000000000002','organiser-q@example.invalid'),('71000000-0000-0000-0000-000000000003','member-q@example.invalid');
insert into public.quiver_user_roles(user_id,role) values ('71000000-0000-0000-0000-000000000001','data_mage'),('71000000-0000-0000-0000-000000000002','organizer') on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name) values ('971001','Relabel A'),('971002','Relabel B');
insert into public.quiver_events(event_key,event_date,event_name) values ('__relabel_event','2026-01-04','Relabel fixture');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url) values
 ('__relabel_r1','__relabel_event','971001','Relabel A','2026-01-04','Relabel fixture','Newcastle',100,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=rl&aid=1'),
 ('__relabel_r2a','__relabel_event','971002','Relabel B','2026-01-04','Relabel fixture','Newcastle',100,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=rl&aid=2'),
 ('__relabel_r2b','__relabel_event','971002','Relabel B','2026-01-04','Relabel fixture','WA 70/720',100,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=rl&aid=3');
insert into public.quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values
 ('__relabel_c1','971001','Relabel A','__relabel_event','2026-01-04','Relabel fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=rl&aid=1','fixture'),
 ('__relabel_c2','971002','Relabel B','__relabel_event','2026-01-04','Relabel fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=rl&aid=2','fixture');
insert into public.quiver_ends(end_id,card_id,member_number,round_name,end_number,arrow_1,arrow_2,arrow_3,verification) values
 ('__relabel_e1','__relabel_c1','971001','Unlabelled round',1,'9','8','7','Verified'),
 ('__relabel_e2','__relabel_c2','971002','Unlabelled round',1,'9','8','7','Verified');
-- No staff role: refused.
set local role authenticated;
select set_config('request.jwt.claim.sub','71000000-0000-0000-0000-000000000003',true);
do $$ begin
 begin perform public.quiver_relabel_unlabelled_card_rounds(false); raise exception 'member relabel allowed'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_request_source_refresh(); raise exception 'member refresh allowed'; exception when insufficient_privilege then null; end;
end $$;
-- Organiser may request (deduplicated), not claim or relabel.
select set_config('request.jwt.claim.sub','71000000-0000-0000-0000-000000000002',true);
do $$ declare a jsonb; b jsonb; begin
 a := public.quiver_request_source_refresh(); b := public.quiver_request_source_refresh();
 if (a->>'already_queued')::boolean or not (b->>'already_queued')::boolean or a->>'request_id' <> b->>'request_id' then raise exception 'Refresh request not deduplicated: % %', a, b; end if;
 begin perform public.quiver_claim_source_refresh(); raise exception 'organiser claim allowed'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_relabel_unlabelled_card_rounds(false); raise exception 'organiser relabel allowed'; exception when insufficient_privilege then null; end;
 if jsonb_array_length(public.quiver_source_refresh_status()) <> 1 then raise exception 'Status list wrong'; end if;
end $$;
-- Data Mage: claim, finish; relabel dry run then apply, ambiguous card untouched.
select set_config('request.jwt.claim.sub','71000000-0000-0000-0000-000000000001',true);
do $$ declare id uuid; plan jsonb; begin
 id := public.quiver_claim_source_refresh();
 if id is null then raise exception 'Nothing claimed'; end if;
 if public.quiver_claim_source_refresh() is not null then raise exception 'Claimed twice'; end if;
 perform public.quiver_finish_source_refresh(id, true, '{"written":0}'::jsonb);
 if (select x->>'status' from jsonb_array_elements(public.quiver_source_refresh_status()) x where x->>'request_id' = id::text) <> 'done' then raise exception 'Not finished'; end if;
 plan := public.quiver_relabel_unlabelled_card_rounds(false);
 if (plan->>'cards')::int <> 1 or (plan->>'ends')::int <> 1 then raise exception 'Dry run wrong: %', plan; end if;
 if exists (select 1 from public.quiver_ends where round_name = 'Newcastle') then raise exception 'Dry run changed data'; end if;
 plan := public.quiver_relabel_unlabelled_card_rounds(true);
 if (plan->>'ends_updated')::int <> 1 then raise exception 'Apply wrong: %', plan; end if;
 if (select round_name from public.quiver_ends where end_id = '__relabel_e1') <> 'Newcastle' then raise exception 'Not relabelled'; end if;
 if (select round_name from public.quiver_ends where end_id = '__relabel_e2') <> 'Unlabelled round' then raise exception 'Ambiguous card changed'; end if;
 if (public.quiver_relabel_unlabelled_card_rounds(true)->>'ends_updated')::int <> 0 and (public.quiver_relabel_unlabelled_card_rounds(true)->>'cards')::int <> 0 then raise exception 'Not idempotent'; end if;
 if not exists (select 1 from public.quiver_admin_audit where action = 'relabel_unlabelled_card_rounds') then raise exception 'No audit row'; end if;
end $$;
reset role;
rollback;
