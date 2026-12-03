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
 'award_identity_review',case when public.quiver_has_role('data_mage') then coalesce((select jsonb_agg(jsonb_build_object('member_number',member_number,'member_name',member_name,'review',review)) from quiver_data_quality where issue='Award identity needs review'),'[]'::jsonb) else '[]'::jsonb end,'rounds',coalesce((select jsonb_agg(to_jsonb(x)) from(select round_name,count(*) result_rows from quiver_results where round_name is not null group by round_name order by round_name)x),'[]'::jsonb),
 'faces',coalesce((select jsonb_agg(to_jsonb(x)) from(select target_type,target_face_cm,target_face_variant,target_face_raw,distance_m,count(*) stage_rows,count(distinct card_id) scorecards from quiver_scorecard_stages group by target_type,target_face_cm,target_face_variant,target_face_raw,distance_m order by target_type,target_face_cm,target_face_raw,distance_m)x),'[]'::jsonb)
 );
end $$;
revoke all on function public.quiver_source_enrichment_status() from public,anon;
grant execute on function public.quiver_source_enrichment_status() to authenticated;

