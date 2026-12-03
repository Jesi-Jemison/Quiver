alter table public.quiver_result_source_details add column source_handicap_change numeric;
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
  select s.stage_id,s.card_id,c.event_key,c.member_number,c.member_name,s.stage_index,s.round_name,s.distance_m,s.target_type,s.target_face_cm,s.target_face_variant,s.target_face_raw,s.arrows_per_end,s.end_count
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

create or replace function public.quiver_swfa_rating_inputs(p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare rows jsonb; total bigint; page_size integer:=250;
begin
 if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Organiser or Data Mage required' using errcode='42501';end if;
 if p_offset<0 or p_offset>1000000 or (p_from is not null and p_to is not null and p_from>p_to) then raise exception 'Invalid date range';end if;
 select count(*) into total from public.quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
 select coalesce(jsonb_agg(x.payload),'[]'::jsonb) into rows from (
  select to_jsonb(r)||jsonb_build_object(
   'bow_type',r.division,'source_actual_score',d.source_actual_score,'source_adjusted_total',d.source_adjusted_total,'recorded_score_kind',d.recorded_score_kind,
   'club_division',case when override.n>1 then 'Conflicting mappings' when override.n=1 then override.division else d.competition_division end,
   'flagged_invalid',coalesce(d.flagged_invalid,false),
   'rating_verified',case when r.rating ~ '^[0-9]+(\.[0-9]+)?$' then r.rating::numeric>0 and not coalesce(d.flagged_invalid,false) else false end,
   'distance_m',case when stages.n>0 then case when stages.known_distance=stages.n and stages.distances=1 then stages.distance end else case when legacy.known_distance=legacy.n and legacy.distances=1 then legacy.distance end end,
   'face',case when stages.n>0 then case when stages.faces=1 then stages.face end else case when legacy.known_face=legacy.n and legacy.faces=1 then legacy.face end end,
   'target_face_cm',case when stages.n>0 then case when stages.faces=1 then stages.face_cm end else case when legacy.faces=1 then legacy.face_cm end end,
   'stages',stages.items,
   'stage_evidence',case when stages.n>0 then 'Imported scorecard stages' when legacy.n>0 then 'Recorded end dimensions; stage order not inferred' else 'No observed stage data' end
  ) payload
  from (select * from public.quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to) order by event_date,result_id limit page_size offset p_offset)r
  left join public.quiver_result_source_details d on d.result_id=r.result_id
  left join lateral (
   select count(*) n,min(m.competition_division) division from public.quiver_classification_versions m
   where m.enabled and m.event_key=r.event_key and m.round_name=r.round_name and m.effective_from<=r.event_date and (m.effective_to is null or m.effective_to>=r.event_date)
    and not exists(select 1 from public.quiver_classification_versions successor where successor.supersedes=m.mapping_id and successor.effective_from<=r.event_date)
  )override on true
  left join lateral (
   select count(*) n,count(s.distance_m) known_distance,count(distinct s.distance_m) distances,min(s.distance_m) distance,
    count(distinct s.target_face_raw) faces,min(s.target_face_raw) face,min(s.target_face_cm) face_cm,
    coalesce(jsonb_agg(to_jsonb(s) order by s.card_id,s.stage_index),'[]'::jsonb) items
   from public.quiver_scorecard_stages s join public.quiver_scorecards c on c.card_id=s.card_id
   where c.event_key=r.event_key and c.member_number=r.member_number and s.round_name=r.round_name
  )stages on true
  left join lateral (
   select count(*) n,count(v.distance_m) known_distance,count(distinct v.distance_m) distances,min(v.distance_m) distance,
    count(v.target) known_face,count(distinct v.target) faces,min(v.target) face,min(v.target_face_cm) face_cm
   from (
    select case when e.distance ~ '^\s*[0-9]+(\.[0-9]+)?\s*m?\s*$' then (substring(e.distance from '([0-9]+(?:\.[0-9]+)?)'))::numeric end distance_m,e.target,t.target_face_cm
    from public.quiver_ends e join public.quiver_scorecards c on c.card_id=e.card_id
     left join public.quiver_end_targets t on t.end_id=e.end_id
    where stages.n=0 and c.event_key=r.event_key and c.member_number=r.member_number and e.round_name=r.round_name
   )v
  )legacy on true
 )x;
 return jsonb_build_object('rows',rows,'total',total,'next_offset',case when p_offset+page_size<total then p_offset+page_size else null end,'output_field','swfa_rating');
end $$;
revoke all on function public.quiver_swfa_rating_inputs(date,date,integer) from public,anon;
grant execute on function public.quiver_swfa_rating_inputs(date,date,integer) to authenticated;

