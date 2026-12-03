-- Expose source stage totals without attributing a combined result score to each stage.
create or replace function public.quiver_public_source_facts(p_event text default null,p_member text default null,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result_rows jsonb; stage_rows jsonb; events jsonb; result_total bigint; stage_total bigint; n integer:=250;
begin
 if (nullif(p_event,'') is null and nullif(p_member,'') is null) or p_offset<0 or p_offset>1000000 or length(p_event)>400 or (p_member is not null and p_member!~'^[0-9]{6}$') then raise exception 'An event or archer scope is required' using errcode='22023';end if;
 select count(*) into result_total from quiver_result_source_details d join quiver_results r using(result_id) where (p_event is null or r.event_key=p_event) and (p_member is null or r.member_number::text=p_member);
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result_rows from(
  select d.result_id,d.competition_division,d.flagged_invalid,d.source_rank,d.source_rank_scope,d.source_actual_score,d.source_adjusted_total,d.source_handicap,d.source_allowance,d.source_handicap_change,d.recorded_score_kind from quiver_result_source_details d join quiver_results r using(result_id)
   where (p_event is null or r.event_key=p_event) and (p_member is null or r.member_number::text=p_member) order by d.result_id limit n offset p_offset)x;
 select count(*) into stage_total from quiver_scorecard_stages s join quiver_scorecards c using(card_id) where (p_event is null or c.event_key=p_event) and (p_member is null or c.member_number::text=p_member);
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into stage_rows from(
  select s.stage_id,s.card_id,c.event_key,c.member_number,c.member_name,s.stage_index,s.round_name,s.distance_m,s.target_type,s.target_face_cm,s.target_face_variant,s.target_face_raw,s.arrows_per_end,s.end_count,s.source_total,s.calculated_total
  from quiver_scorecard_stages s join quiver_scorecards c using(card_id) where (p_event is null or c.event_key=p_event) and (p_member is null or c.member_number::text=p_member)
  order by c.member_number,s.card_id,s.stage_index limit n offset p_offset)x;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into events from(
  select e.event_key,e.source_shoot_type,e.shoot_type,e.shoot_type_source,e.manual_override,e.updated_at from quiver_event_source_details e
   where (p_event is null or e.event_key=p_event) and (p_member is null or exists(select 1 from quiver_results r where r.event_key=e.event_key and r.member_number::text=p_member))
   order by e.event_key limit n offset p_offset)x;
 return jsonb_build_object('rows',result_rows,'stages',stage_rows,'events',events,'result_total',result_total,'stage_total',stage_total,
  'next_offset',case when p_offset+n<greatest(result_total,stage_total) or jsonb_array_length(events)=n then p_offset+n else null end);
end $$;
revoke all on function public.quiver_public_source_facts(text,text,integer) from public;
grant execute on function public.quiver_public_source_facts(text,text,integer) to anon,authenticated;
