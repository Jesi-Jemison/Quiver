begin;
insert into auth.users(id,email)values('40000000-0000-0000-0000-000000000001','rating-mage@example.invalid'),('40000000-0000-0000-0000-000000000002','rating-member@example.invalid');
insert into quiver_user_roles(user_id,role)values('40000000-0000-0000-0000-000000000001','data_mage')on conflict(user_id)do update set role='data_mage';
insert into quiver_members(member_number,name)values('970001','Rating Fixture');
insert into quiver_events(event_key,event_name,event_date)values('__rating_event','Rating Fixture','2026-11-29');
insert into quiver_results(result_id,member_number,member_name,event_key,event_name,event_date,status,score,division,class_name,round_name,rating,gmb_percent)
values('__rating_result','970001','Rating Fixture','__rating_event','Rating Fixture','2026-11-29','Attended',673,'Recurve','Open','Newcastle','16.4',20.50);
insert into quiver_result_source_details(result_id,competition_division,flagged_invalid)values('__rating_result','DIV 3',false);
insert into quiver_scorecards(card_id,member_number,member_name,event_key,event_name,event_date,link_method)values('__rating_card','970001','Rating Fixture','__rating_event','Rating Fixture','2026-11-29','fixture');
insert into quiver_scorecard_stages(stage_id,card_id,stage_index,round_name,distance_m,target_face_raw,target_type,target_face_cm)
values('__rating_stage_1','__rating_card',1,'Newcastle',20,'WA 122cm','WA',122),('__rating_stage_2','__rating_card',2,'Newcastle',20,'WA 80cm','WA',80);
do $$declare result jsonb; denied boolean:=false;begin
 perform set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000002',true);
 begin perform quiver_swfa_rating_inputs();exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Member read SWFA Rating inputs';end if;
 perform set_config('request.jwt.claim.sub','40000000-0000-0000-0000-000000000001',true);
 result:=quiver_swfa_rating_inputs('2026-11-29','2026-11-29',0);
 if (result->>'total')::int<>1 or jsonb_array_length(result->'rows')<>1 then raise exception 'Stage joins duplicated the result';end if;
 result:=result->'rows'->0;
 if result->>'club_division'<>'DIV 3' or result->>'distance_m'<>'20' then raise exception 'Source dimensions not connected';end if;
 if result->>'face' is not null or jsonb_array_length(result->'stages')<>2 then raise exception 'Mixed same-distance faces were flattened';end if;
 if result->>'rating'<>'16.4' or (result->>'score')::numeric<>673 or (result->>'gmb_percent')::numeric<>20.50 then raise exception 'Source values changed';end if;
 update quiver_results set rating='Unrated' where result_id='__rating_result';
 result:=quiver_swfa_rating_inputs('2026-11-29','2026-11-29',0)->'rows'->0;
 if (result->>'rating_verified')::boolean then raise exception 'Unrated value accepted';end if;
end $$;
rollback;
