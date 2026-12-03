begin;
insert into auth.users(id,email) values('70000000-0000-0000-0000-000000000001','enrichment@example.invalid');
insert into quiver_user_roles(user_id,role) values('70000000-0000-0000-0000-000000000001','data_mage') on conflict(user_id) do update set role=excluded.role;
insert into quiver_members(member_number,name) values('970004','Enrichment Fixture');
insert into quiver_events(event_key,event_date,event_name) values('__enrich_event','2026-01-04','Enrichment');
insert into quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url) values('__enrich_result','__enrich_event','970004','Enrichment Fixture','2026-01-04','Enrichment','Newcastle',0,'Registered, did not attend','0','https://archersdiary.com/ViewScoresheet.aspx?eid=enrich&aid=1');
insert into quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values('__enrich_card','970004','Enrichment Fixture','__enrich_event','2026-01-04','Enrichment','https://archersdiary.com/ViewScoresheet.aspx?eid=enrich&aid=1','fixture');
insert into storage.objects(bucket_id,name) values('quiver-source-archive','captures/'||repeat('a',64)||'.html');
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-0000-0000-000000000001',true);
do $$ declare payload jsonb;before_v bigint;begin
 payload:=jsonb_build_array(jsonb_build_object('result_id','__enrich_result','expected_score',0,'expected_round','Newcastle','expected_bow',null,'scorecard_url','https://archersdiary.com/ViewScoresheet.aspx?aid=1&eid=enrich','gmb_percent',0,'rating','99','classification','White','details',jsonb_build_object('result_id','__enrich_result','competition_division','DIV 3','flagged_invalid',false)));
 perform quiver_enrich_source_event('__enrich_event',repeat('a',64),payload);
 select source_version into before_v from quiver_calculation_state where singleton;
 perform quiver_enrich_source_event('__enrich_event',repeat('a',64),payload);
 if (select source_version from quiver_calculation_state where singleton)<>before_v then raise exception 'Idempotent replay queued redundant calculations';end if;
 begin perform quiver_enrich_source_event('__enrich_event',repeat('b',64),payload);raise exception 'Unarchived source allowed';exception when raise_exception then if sqlerrm='Unarchived source allowed' then raise;end if;end;
 perform quiver_enrich_card_stages('__enrich_card',repeat('a',64),'[{"stage_id":"__enrich_stage","card_id":"__enrich_card","stage_index":1,"distance_m":20,"target_face_raw":"WA 122cm","target_type":"WA","target_face_cm":122}]');
end $$;
reset role;
do $$ begin
 if (select rating from quiver_results where result_id='__enrich_result')<>'0' then raise exception 'Native value overwritten';end if;
 if (select gmb_percent from quiver_results where result_id='__enrich_result')<>0 then raise exception 'Observed zero lost';end if;
 if (select count(*) from quiver_result_source_details where result_id='__enrich_result')<>1 then raise exception 'Duplicate fact';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-0000-0000-000000000001',true);
select quiver_capture_award_evidence('970004','123',repeat('a',64),jsonb_build_array(jsonb_build_object('evidence_id','__award_fixture','member_number','970004','source_member_id','123','category','target_award','label','White','event_key','__enrich_event','issued_confirmed',false,'capture_sha256',repeat('a',64),'parser_version','fixture','source_table','gvAwards','source_cells','{}'::jsonb,'source_links','[]'::jsonb)));
reset role;
set local role anon;
do $$ declare rows jsonb;begin
 rows:=quiver_event_award_evidence('__enrich_event');if jsonb_array_length(rows)<>1 or (rows->0->>'issued_confirmed')::boolean is distinct from false then raise exception 'Unissued award evidence changed';end if;
 if rows::text like '%source_cells%' then raise exception 'Private evidence exposed';end if;
 begin perform quiver_capture_award_evidence('970004','123',repeat('a',64),'[]');raise exception 'Anonymous award write allowed';exception when insufficient_privilege then null;end;
end $$;
do $$ begin begin perform quiver_enrich_source_event('__enrich_event',repeat('a',64),'[]');raise exception 'Anonymous mutation allowed';exception when insufficient_privilege then null;end;end $$;
reset role;
rollback;
