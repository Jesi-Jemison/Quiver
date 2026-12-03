-- A source record can have a published score/date but no supplied record label.
alter table public.quiver_source_award_evidence alter column label drop not null;
create or replace function public.quiver_evaluate_dependencies(p_year integer) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v bigint; sc text; total bigint; gmb bigint; divs bigint; cards bigint; staged bigint; captured bigint;
 facts jsonb; d record; m record; checks jsonb; evaluation_state text; passed boolean; item jsonb;
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 if p_year<2014 or p_year>extract(year from current_date)::integer then raise exception 'Invalid year' using errcode='22023';end if;
 sc:='year:'||p_year;
 -- Stable source revision, serialized with source invalidation while evaluating.
 insert into public.quiver_dependency_revisions(year) values(p_year) on conflict do nothing;
 select revision into v from public.quiver_dependency_revisions where year=p_year for update;
 perform pg_advisory_xact_lock(hashtext('quiver_dependencies'),p_year);
 select count(*),count(*) filter(where r.gmb_percent is not null),count(*) filter(where nullif(btrim(s.competition_division),'') is not null)
 into total,gmb,divs from public.quiver_results r left join public.quiver_result_source_details s using(result_id)
 where r.event_date>=make_date(p_year,1,1) and r.event_date<make_date(p_year+1,1,1);
 select count(*),count(*) filter(where exists(select 1 from public.quiver_scorecard_stages s where s.card_id=c.card_id)
 and not exists(select 1 from public.quiver_scorecard_stages s where s.card_id=c.card_id and (s.distance_m is null or s.target_type is null or s.target_face_cm is null)))
 ,count(*) filter(where exists(select 1 from public.quiver_scorecard_stages s where s.card_id=c.card_id)) into cards,staged,captured from public.quiver_scorecards c where c.event_date>=make_date(p_year,1,1) and c.event_date<make_date(p_year+1,1,1);
 facts:=jsonb_build_object(
 'source_gmb',jsonb_build_object('observed',gmb,'expected',total,'complete',total>0 and gmb=total,'reason','Original source values; missing values are not zero'),
 'source_division',jsonb_build_object('observed',divs,'expected',total,'complete',total>0 and divs=total,'reason','Captured header DIV; Bow Type is independent'),
 'source_stages',jsonb_build_object('observed',staged,'expected',cards,'complete',cards>0 and staged=cards,'captured_cards',captured,'repair_route',case when captured=cards and staged<cards then 'reconciliation' else 'rescrape' end,'reason',case when captured=cards and staged<cards then 'All stages are captured, but the source omits a target type or size. Recorder verification is needed; do not infer it.' else 'Observed structured dimensions only; counts do not certify full arrow completeness' end),
 'rating_policy',jsonb_build_object('complete',false,'reason','Draft previews exist; independently versioned publication is not implemented'),
 'ranking_policy',jsonb_build_object('complete',false,'reason','Annual Shirewood Ranking policy and publication need implementation'),
 'milestone_engine',jsonb_build_object('complete',false,'reason','Complete versioned milestone publication is not implemented'),
 'held_calendar',jsonb_build_object('complete',false,'reason','No independently verified complete held-event calendar; denominator unknown'));
 for d in select * from public.quiver_dependency_checks loop
  item:=facts->d.dependency_key;passed:=coalesce((item->>'complete')::boolean,false);
  insert into public.quiver_dependency_issues(dependency_key,scope,check_version,state,reason,evidence,resolved_at)
   values(d.dependency_key,sc,d.check_version,case when passed then 'resolved' else 'open' end,item->>'reason',item,case when passed then now() end)
   on conflict(dependency_key,scope,check_version) do update set state=excluded.state,reason=excluded.reason,evidence=excluded.evidence,last_seen=now(),resolved_at=excluded.resolved_at;
  if not passed then
   insert into public.quiver_dependency_jobs(dependency_key,scope,check_version,route,status,source_version)
    values(d.dependency_key,sc,d.check_version,coalesce(item->>'repair_route',d.route),case when coalesce(item->>'repair_route',d.route) in ('development','reconciliation') then 'manual_review' else 'queued' end,v)
    on conflict(dependency_key,scope,check_version) do update set source_version=excluded.source_version,route=excluded.route,status=excluded.status,updated_at=now();
  else
   update public.quiver_dependency_jobs set status='resolved',updated_at=now() where dependency_key=d.dependency_key and scope=sc and check_version=d.check_version;
  end if;
 end loop;
 for m in select * from public.quiver_metric_registry loop
  select jsonb_agg(jsonb_build_object('key',c.dependency_key,'version',c.check_version,'route',coalesce(facts->c.dependency_key->>'repair_route',c.route),'evidence',facts->c.dependency_key) order by c.dependency_key)
  into checks from public.quiver_dependency_checks c where m.dependencies ? c.dependency_key;
  evaluation_state:='ready';
  if exists(select 1 from public.quiver_dependency_checks c where m.dependencies ? c.dependency_key and c.route='development' and not (facts->c.dependency_key->>'complete')::boolean) then evaluation_state:='rule_pending';
  elsif exists(select 1 from jsonb_array_elements(checks) x where not (x->'evidence'->>'complete')::boolean) then evaluation_state:='missing_evidence';end if;
  insert into public.quiver_metric_evaluations(metric_key,scope,source_version,definition_version,checks,state)
  values(m.metric_key,sc,v,m.definition_version,checks,evaluation_state)
  on conflict(metric_key,scope,source_version,definition_version) do nothing;
 end loop;
 update public.quiver_dependency_revisions set pending=false where year=p_year;
 return jsonb_build_object('scope',sc,'source_version',v,'evaluated',6,'readiness_only',true);
end $$;
revoke all on function public.quiver_evaluate_dependencies(integer) from public,anon;
grant execute on function public.quiver_evaluate_dependencies(integer) to authenticated;


create or replace function public.quiver_source_enrichment_status() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
begin
 if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Staff access required' using errcode='42501';end if;
 return jsonb_build_object(
 'members',(select count(*) from quiver_members),'results',(select count(*) from quiver_results),'source_details',(select count(*) from quiver_result_source_details),
 'gmb',(select count(gmb_percent) from quiver_results),'classifications',(select count(classification) from quiver_results),
 'divisions',(select count(competition_division) from quiver_result_source_details),'actual_scores',(select count(source_actual_score) from quiver_result_source_details),
 'adjusted_totals',(select count(*) from quiver_result_source_details where recorded_score_kind='adjusted_total'),
 'source_places',(select count(source_rank) from quiver_result_source_details),
 'scorecards',(select count(*) from quiver_scorecards),'staged_cards',(select count(distinct card_id) from quiver_scorecard_stages),
 'complete_stage_dimensions',(select count(*) from(select card_id from quiver_scorecard_stages group by card_id having bool_and(distance_m is not null and target_type is not null and target_face_cm is not null)) x),
 'award_history_rows',(select count(*) from quiver_source_award_evidence),'award_checked_members',(select count(*) from storage.objects where bucket_id='quiver-source-archive' and name like 'awards/%.json'),
 'rounds',coalesce((select jsonb_agg(to_jsonb(x)) from(select round_name,count(*) result_rows from quiver_results where round_name is not null group by round_name order by round_name)x),'[]'::jsonb),
 'faces',coalesce((select jsonb_agg(to_jsonb(x)) from(select target_type,target_face_cm,target_face_variant,target_face_raw,distance_m,count(*) stage_rows,count(distinct card_id) scorecards from quiver_scorecard_stages group by target_type,target_face_cm,target_face_variant,target_face_raw,distance_m order by target_type,target_face_cm,target_face_raw,distance_m)x),'[]'::jsonb)
 );
end $$;
revoke all on function public.quiver_source_enrichment_status() from public,anon;
grant execute on function public.quiver_source_enrichment_status() to authenticated;

update public.quiver_metric_registry set definition_version=definition_version+1 where dependencies ? 'source_stages';
update public.quiver_dependency_revisions set pending=true;
