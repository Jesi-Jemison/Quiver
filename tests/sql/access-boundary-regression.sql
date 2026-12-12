begin;
insert into auth.users(id,email) values
 ('74000000-0000-0000-0000-000000000001','mage-a@example.invalid'),
 ('74000000-0000-0000-0000-000000000002','organiser-a@example.invalid'),
 ('74000000-0000-0000-0000-000000000003','plain-a@example.invalid'),
 ('74000000-0000-0000-0000-000000000004','owner-a@example.invalid');
insert into public.quiver_user_roles(user_id,role) values
 ('74000000-0000-0000-0000-000000000001','data_mage'),('74000000-0000-0000-0000-000000000002','organizer'),
 ('74000000-0000-0000-0000-000000000003','member'),('74000000-0000-0000-0000-000000000004','member')
 on conflict(user_id) do update set role=excluded.role;
insert into public.quiver_members(member_number,name,activity_status) values ('974001','Owner A','Active'),('974002','Other B','Active');
insert into public.quiver_events(event_key,event_date,event_name) values ('__acc_event','2026-01-04','Access fixture');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url) values
 ('__acc_r1','__acc_event','974001','Owner A','2026-01-04','Access fixture','Newcastle',500,'Attended','40','https://archersdiary.com/ViewScoresheet.aspx?eid=a&aid=1'),
 ('__acc_r2','__acc_event','974002','Other B','2026-01-04','Access fixture','Newcastle',600,'Attended','50','https://archersdiary.com/ViewScoresheet.aspx?eid=a&aid=2');
insert into public.quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values
 ('__acc_c1','974001','Owner A','__acc_event','2026-01-04','Access fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=a&aid=1','fixture'),
 ('__acc_c2','974002','Other B','__acc_event','2026-01-04','Access fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=a&aid=2','fixture');
insert into public.quiver_ends(end_id,card_id,member_number,round_name,end_number,arrow_1,arrow_2,arrow_3,arrow_4,arrow_5,arrow_6,verification) values
 ('__acc_e1','__acc_c1','974001','Newcastle',1,'9','9','9','9','9','9','Verified'),
 ('__acc_e2','__acc_c2','974002','Newcastle',1,'8','8','8','8','8','8','Verified');
insert into public.quiver_milestones(evidence_id,member_number,member_name,milestone_id,milestone_name,occurrence_date,evidence,status) values
 ('__acc_m1','974001','Owner A','x','Fixture milestone','2026-01-04','e','Earned'),('__acc_m2','974002','Other B','x','Fixture milestone','2026-01-04','e','Earned');
insert into public.quiver_user_archers(user_id,member_number,claim_status) values ('74000000-0000-0000-0000-000000000004','974001','approved')
 on conflict do nothing;

-- Anonymous: no member, result, scorecard, end or milestone table access, and no per-member functions.
set local role anon;
do $$ declare t text; n bigint; begin
 foreach t in array array['quiver_members','quiver_results','quiver_scorecards','quiver_ends','quiver_milestones','quiver_coverage'] loop
  begin execute format('select count(*) from public.%I', t) into n; raise exception 'anon could read % (% rows)', t, n;
  exception when insufficient_privilege then null; end;
 end loop;
 begin perform public.quiver_event_award_evidence('__acc_event'); raise exception 'anon award evidence'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_public_source_facts('__acc_event', null, 0); raise exception 'anon source facts'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_public_source_links('__acc_event', null); raise exception 'anon source links'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_public_derived_summary(); raise exception 'anon derived summary'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_member_directory_divisions(0); raise exception 'anon directory divisions'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_member_directory(); raise exception 'anon directory'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_home_dashboard(); raise exception 'anon home dashboard'; exception when insufficient_privilege then null; end;
 -- Public aggregates still work and carry no member identity.
 if (select count(*) from public.quiver_events where event_key='__acc_event') <> 1 then raise exception 'anon cannot read events'; end if;
 if (public.quiver_public_club_summary()->>'members')::int < 2 then raise exception 'club summary missing'; end if;
 if public.quiver_public_club_summary()::text ~* '(Owner A|Other B|974001)' then raise exception 'club summary leaks identity'; end if;
 perform public.quiver_arrow_distribution(null, null, null);
end $$;
reset role;

-- Signed-in member with no linked archer: directory only, no histories.
set local role authenticated;
select set_config('request.jwt.claim.sub','74000000-0000-0000-0000-000000000003',true);
do $$ begin
 if (select count(*) from public.quiver_results) <> 0 or (select count(*) from public.quiver_members) <> 0
    or (select count(*) from public.quiver_scorecards) <> 0 or (select count(*) from public.quiver_ends) <> 0 or (select count(*) from public.quiver_milestones) <> 0
 then raise exception 'unlinked member can read member data'; end if;
 if (select count(*) from public.quiver_member_directory() where member_number in ('974001','974002')) <> 2 then raise exception 'directory missing'; end if;
 if (select count(*) from jsonb_object_keys(to_jsonb((select d from public.quiver_member_directory() d limit 1)))) <> 3 then raise exception 'directory exposes more than basic fields'; end if;
 begin perform public.quiver_public_source_facts('__acc_event', null, 0); raise exception 'member source facts for event'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_public_source_facts(null, '974002', 0); raise exception 'member source facts for other'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_event_award_evidence('__acc_event'); raise exception 'member award evidence'; exception when insufficient_privilege then null; end;
 begin perform public.quiver_public_derived_summary(); raise exception 'member derived summary'; exception when insufficient_privilege then null; end;
 if jsonb_array_length(coalesce(public.quiver_home_dashboard()->'members','[]'::jsonb)) <> 0 then raise exception 'member home dashboard rows'; end if;
end $$;

-- Linked owner: own rows only.
select set_config('request.jwt.claim.sub','74000000-0000-0000-0000-000000000004',true);
do $$ begin
 if (select count(*) from public.quiver_results) <> 1 or (select member_number from public.quiver_results) <> '974001' then raise exception 'owner results scope wrong'; end if;
 if (select count(*) from public.quiver_scorecards) <> 1 or (select count(*) from public.quiver_ends) <> 1 or (select count(*) from public.quiver_milestones) <> 1 or (select count(*) from public.quiver_members) <> 1 then raise exception 'owner scope wrong'; end if;
 perform public.quiver_public_source_facts(null, '974001', 0);
 begin perform public.quiver_public_source_facts(null, '974002', 0); raise exception 'owner read other source facts'; exception when insufficient_privilege then null; end;
end $$;

-- Organiser and Data Mage: everything.
select set_config('request.jwt.claim.sub','74000000-0000-0000-0000-000000000002',true);
do $$ begin
 if (select count(*) from public.quiver_results where result_id like '__acc_%') <> 2 or (select count(*) from public.quiver_ends where end_id like '__acc_%') <> 2 then raise exception 'organiser scope wrong'; end if;
 perform public.quiver_event_award_evidence('__acc_event'); perform public.quiver_public_derived_summary();
end $$;
select set_config('request.jwt.claim.sub','74000000-0000-0000-0000-000000000001',true);
do $$ begin
 if (select count(*) from public.quiver_results where result_id like '__acc_%') <> 2 then raise exception 'data mage scope wrong'; end if;
end $$;
reset role;
rollback;
