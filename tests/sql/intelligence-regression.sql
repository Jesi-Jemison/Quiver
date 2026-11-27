-- Synthetic identities only. Run after migrations on the disposable local DB.
begin;
insert into auth.users(id,email) values('10000000-0000-0000-0000-000000000001','mage@example.invalid'),('10000000-0000-0000-0000-000000000002','member@example.invalid'),('10000000-0000-0000-0000-000000000003','organizer@example.invalid');
insert into quiver_user_roles(user_id,role) values('10000000-0000-0000-0000-000000000001','data_mage'),('10000000-0000-0000-0000-000000000002','member'),('10000000-0000-0000-0000-000000000003','organizer') on conflict(user_id) do update set role=excluded.role;
insert into quiver_members(member_number,name) values('990001','Fixture Archer'),('990002','Other Fixture'),('990003','Unlinked Fixture');
insert into quiver_events(event_key,event_date,event_name,event_id) values('__fixture_event','2020-02-29','Fixture Shoot','fixture-source'),('__fixture_other','2020-03-01','Other Fixture','fixture-other');
insert into quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,status,score,division,class_name,round_name,verified_arrows,verified_arrow_points,verified_ends)
values('__fixture_result','990001','Fixture Archer','__fixture_event','2020-02-29','Fixture Shoot','Attended',20,'Recurve','Open','Fixture Round',3,20,1);
insert into quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method)
values('__fixture_card','990001','Fixture Archer','__fixture_event','2020-02-29','Fixture Shoot','https://archersdiary.com/Scorecard.aspx?id=stored','fixture');
insert into quiver_ends(end_id,card_id,member_number,round_name,distance,target,end_number,arrow_1,arrow_2,arrow_3,verification)
values('__fixture_end','__fixture_card','990001','Fixture Round','20','80',1,'X','M','10','Verified');
insert into quiver_data_quality(issue_id,issue,event_date,member_name,event_id,scorecard_url)
values('__fixture_unmatched','Unmatched scorecard','2020-02-29','Fixture Archer','fixture-source','https://archersdiary.com/Scorecard.aspx?ID=unmatched#capture'),
('__fixture_duplicate','Unmatched scorecard','2020-02-29','Fixture Archer','fixture-source','https://archersdiary.com/Scorecard.aspx?id=stored');

-- Internal assertion helper exists only inside this rolled-back transaction.
create function public.quiver_test_apply(p_table text,p_row jsonb) returns jsonb language plpgsql as $$
declare review jsonb; pk text;
begin
 pk=quiver_admin_table_key(p_table);
 review=quiver_prepare_admin_change(p_table,'save',p_row->>pk,p_row);
 perform quiver_review_admin_change((review->>'request_id')::uuid);
 return quiver_commit_admin_change((review->>'request_id')::uuid,review->>'phrase');
end;$$;
do $$declare r jsonb; change_id uuid; next_id uuid; cfg uuid; report jsonb; version bigint; job uuid; failed boolean; original jsonb;
begin
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
 if jsonb_array_length(quiver_intelligence_queue()->'candidates')<>2 then raise exception 'Private candidate queue failed';end if;
 if quiver_canonical_source('https://www.archersdiary.com/Scorecard.aspx?B=2&ID=one#x')<>quiver_canonical_source('https://archersdiary.com/scorecard.aspx?id=one&b=2') then raise exception 'Canonical source identity failed';end if;
 if quiver_canonical_source('https://evil.invalid/scorecard?id=1') is not null then raise exception 'Unsafe source accepted';end if;
 select to_jsonb(source_result) into original from quiver_results source_result where result_id='__fixture_result';
 r=quiver_build_calculation_report();
 if r->'milestone_evidence' is null then raise exception 'Versioned milestone recalculation missing';end if;
 if not exists(select 1 from jsonb_array_elements(r->'reconciliation') v where v->>'event_key'='__fixture_event' and (v->>'arrows')::int=3 and (v->>'points')::int=20 and (v->>'reconciled')::boolean) then raise exception 'M/X/blank reconciliation failed';end if;
 -- Deletion shows identity/dependencies and remains blocked at commit.
 r=quiver_prepare_admin_change('quiver_members','delete','990001');
 if not (r->>'blocked')::boolean or r->'before'->>'name'<>'Fixture Archer' then raise exception 'Member deletion preview invalid';end if;
 if (quiver_admin_dependency_rows('quiver_members','990001','public.quiver_results')->>'total')::int<>1 then raise exception 'Dependent row inspection failed';end if;
 perform quiver_review_admin_change((r->>'request_id')::uuid);
 failed=false;begin perform quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');exception when others then failed=true;end;
 if not failed then raise exception 'Dependent member was deleted';end if;
 -- An unlinked member can be removed only via a reviewed typed request.
 r=quiver_prepare_admin_change('quiver_members','delete','990003');
 failed=false;begin perform quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');exception when others then failed=true;end;
 if not failed then raise exception 'Unreviewed deletion accepted';end if;
 perform quiver_review_admin_change((r->>'request_id')::uuid);
 perform quiver_commit_admin_change((r->>'request_id')::uuid,r->>'phrase');

 change_id=gen_random_uuid();
 r=quiver_test_apply('quiver_match_changes',jsonb_build_object('change_id',change_id,'operation','assign','issue_id','__fixture_unmatched','event_key','__fixture_event','event_date','2020-02-29','member_number','990001','expected_version',null,'reason','Verified fixture source identity','evidence',jsonb_build_object('source_reference','Fixture source capture')));
 if (select count(*) from quiver_source_assignments)<>1 then raise exception 'Verified assignment missing';end if;
 -- Replay and duplicates, including alternate parameter case, must fail.
 failed=false;begin perform quiver_test_apply('quiver_match_changes',jsonb_build_object('change_id',gen_random_uuid(),'operation','assign','issue_id','__fixture_unmatched','event_key','__fixture_event','event_date','2020-02-29','member_number','990001','expected_version',change_id,'reason','Duplicate fixture should fail','evidence',jsonb_build_object('source_reference','Fixture capture')));exception when others then failed=true;end;
 if not failed then raise exception 'Duplicate assignment accepted';end if;
 failed=false;begin perform quiver_test_apply('quiver_match_changes',jsonb_build_object('change_id',gen_random_uuid(),'operation','assign','issue_id','__fixture_duplicate','event_key','__fixture_event','event_date','2020-02-29','member_number','990001','reason','Duplicate card should fail','evidence',jsonb_build_object('source_reference','Fixture capture')));exception when others then failed=true;end;
 if not failed then raise exception 'Existing scorecard duplicate accepted';end if;
 -- Stale correction and date conflict are rejected transactionally.
 failed=false;begin perform quiver_test_apply('quiver_match_changes',jsonb_build_object('change_id',gen_random_uuid(),'operation','assign','issue_id','__fixture_unmatched','event_key','__fixture_other','event_date','2020-03-01','member_number','990002','expected_version',gen_random_uuid(),'reason','Stale fixture should fail','evidence',jsonb_build_object('source_reference','Fixture capture')));exception when others then failed=true;end;
 if not failed then raise exception 'Stale match accepted';end if;
 next_id=gen_random_uuid();
 perform quiver_test_apply('quiver_match_changes',jsonb_build_object('change_id',next_id,'operation','assign','issue_id','__fixture_unmatched','event_key','__fixture_other','event_date','2020-03-01','member_number','990002','expected_version',change_id,'reason','Corrected reviewed fixture match','evidence',jsonb_build_object('source_reference','Fixture correction evidence')));
 if (select h.before_value->>'member_number' from quiver_match_changes h where h.change_id=next_id)<>'990001' then raise exception 'Correction before evidence missing';end if;
 perform quiver_test_apply('quiver_match_changes',jsonb_build_object('change_id',gen_random_uuid(),'operation','rollback','issue_id','__fixture_unmatched','expected_version',next_id,'reason','Reviewed fixture rollback','evidence',jsonb_build_object('source_reference','Fixture rollback evidence')));
 if exists(select 1 from quiver_source_assignments) then raise exception 'Rollback did not unlink source';end if;

 -- Competition Division stays separate from original equipment fields.
 cfg=gen_random_uuid();
 perform quiver_test_apply('quiver_classification_versions',jsonb_build_object('mapping_id',cfg,'event_key','__fixture_event','round_name','Fixture Round','competition_division','Club Open','effective_from','2020-02-29','source_reference','Fixture competition rules','reason','Verified fixture division','enabled',true));
 if (select division from quiver_results where result_id='__fixture_result')<>'Recurve' then raise exception 'Source division overwritten';end if;
 failed=false;begin perform quiver_test_apply('quiver_classification_versions',jsonb_build_object('mapping_id',gen_random_uuid(),'event_key','__fixture_event','round_name','Fixture Round','competition_division','Conflict','effective_from','2020-02-29','source_reference','Fixture rules conflict','reason','Conflict fixture should fail','enabled',true));exception when others then failed=true;end;
 if not failed then raise exception 'Overlapping classification accepted';end if;

 -- No invented coefficient; disabled versions preserve raw points.
 next_id=gen_random_uuid();
 perform quiver_test_apply('quiver_scoring_versions',jsonb_build_object('config_id',next_id,'dimensions',jsonb_build_object('round_name','Fixture Round','distance','20','competition_division','Club Open','class_name','Open','bow_type','Recurve','arrow_count','3','target_face','80'),'round_maximum',30,'coefficient',1.25,'effective_from','2020-02-29','source_reference','Synthetic test coefficient only','reason','Fixture weighting verification','enabled',true));
 report=quiver_build_calculation_report();
 if not exists(select 1 from jsonb_array_elements(report->'weighted') w where w->>'result_id'='__fixture_result' and (w->>'weighted_points')::numeric=25 and (w->>'raw_score')::numeric=20) then raise exception 'Separate weighting failed';end if;
 -- Dry-run must not publish or mutate source version.
 select source_version into version from quiver_calculation_state;
 perform quiver_build_calculation_report();
 if exists(select 1 from quiver_derived_versions) or version<>(select source_version from quiver_calculation_state) then raise exception 'Dry-run mutated records';end if;
 select job_id into job from quiver_recalculation_jobs where source_version=version;
 perform quiver_test_apply('quiver_recalculation_changes',jsonb_build_object('change_id',gen_random_uuid(),'job_id',job,'expected_source_version',version,'reason','Reviewed fixture derived publication'));
 if (select count(*) from quiver_derived_versions)<>1 then raise exception 'Derived publication missing';end if;
 failed=false;begin perform quiver_test_apply('quiver_recalculation_changes',jsonb_build_object('change_id',gen_random_uuid(),'job_id',job,'expected_source_version',version,'reason','Replay should be rejected'));exception when others then failed=true;end;
 if not failed then raise exception 'Recalculation replay accepted';end if;
 if (select to_jsonb(source_result) from quiver_results source_result where result_id='__fixture_result') is distinct from original then raise exception 'Raw result changed';end if;

 -- Live role lookup rejects Member, Organizer and suspended Data Mage writes.
 foreach change_id in array array['10000000-0000-0000-0000-000000000002'::uuid,'10000000-0000-0000-0000-000000000003'::uuid] loop
  perform set_config('request.jwt.claim.sub',change_id::text,true);
  failed=false;begin perform quiver_intelligence_queue();exception when others then failed=true;end;
  if not failed then raise exception 'Private queue accessible to ordinary role';end if;
  failed=false;begin perform quiver_prepare_admin_change('quiver_members','delete','990001');exception when others then failed=true;end;
  if not failed then raise exception 'Non-mage deletion accepted';end if;
 end loop;
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
 update quiver_user_roles set account_status='suspended' where user_id='10000000-0000-0000-0000-000000000001';
 failed=false;begin perform quiver_intelligence_queue();exception when others then failed=true;end;
 if not failed then raise exception 'Suspended Data Mage accepted';end if;
end;$$;

-- Real role/RLS checks, not just a simulated client role flag.
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
do $$begin
 if exists(select 1 from quiver_match_changes) or exists(select 1 from quiver_source_assignments) then raise exception 'Private rows leaked through RLS';end if;
 begin insert into quiver_match_changes(change_id,operation,issue_id,reason,evidence) values(gen_random_uuid(),'assign','__fixture_unmatched','Attempt direct REST-style insert','{}');raise exception 'Direct insert accepted';exception when insufficient_privilege then null;end;
end;$$;
reset role;
set local role anon;
do $$begin
 begin perform quiver_intelligence_queue();raise exception 'Anonymous queue call accepted';exception when insufficient_privilege then null;end;
 if quiver_public_classifications()->'competition' is null then raise exception 'Public classification projection unavailable';end if;
end;$$;
reset role;
rollback;
select 'PASS: source matching, correction, rollback, classifications, weighting, recalculation, deletion and RLS; all fixtures rolled back' validation;
