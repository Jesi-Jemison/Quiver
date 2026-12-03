-- Staff-only pages at one table's grain. No result/arrow cross joins.
create or replace function public.quiver_staff_export_page(
  p_kind text, p_from date default null, p_to date default null,
  p_event text default null, p_offset integer default 0
) returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,auth as $$
declare source_sql text; predicate text; sort_sql text; payload_sql text;
  total bigint; rows jsonb; page_size integer:=250;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organiser or Data Mage required' using errcode='42501';
  end if;
  if p_offset<0 or p_offset>1000000 or (p_from is not null and p_to is not null and p_from>p_to)
     or length(coalesce(p_event,''))>400 then
    raise exception 'Invalid export scope' using errcode='22023';
  end if;
  case p_kind
    when 'members' then
      source_sql:='public.quiver_members m'; sort_sql:='m.member_number'; payload_sql:='to_jsonb(m)';
      predicate:='($3 is null and $1 is null and $2 is null or exists (select 1 from public.quiver_results r where r.member_number=m.member_number and ($1 is null or r.event_date >= $1) and ($2 is null or r.event_date <= $2) and ($3 is null or r.event_key=$3)))';
    when 'events' then
      source_sql:='public.quiver_events e left join public.quiver_event_source_details d on d.event_key=e.event_key';
      sort_sql:='e.event_date,e.event_key';
      payload_sql:='to_jsonb(e)||jsonb_build_object(''source_shoot_type'',d.source_shoot_type,''effective_shoot_type'',d.shoot_type,''manual_override'',d.manual_override)';
      predicate:='($1 is null or e.event_date >= $1) and ($2 is null or e.event_date <= $2) and ($3 is null or e.event_key=$3)';
    when 'results' then
      source_sql:='public.quiver_results r left join public.quiver_result_source_details d on d.result_id=r.result_id left join lateral (select count(*) n,min(m.competition_division) division from public.quiver_classification_versions m where m.enabled and m.event_key=r.event_key and m.round_name=r.round_name and m.effective_from<=r.event_date and (m.effective_to is null or m.effective_to>=r.event_date) and not exists(select 1 from public.quiver_classification_versions successor where successor.supersedes=m.mapping_id and successor.effective_from<=r.event_date)) override on true';
      sort_sql:='r.event_date,r.result_id';
      payload_sql:='to_jsonb(r)||jsonb_build_object(''bow_type'',r.division,''source_club_division'',d.competition_division,''club_division'',case when override.n>1 then ''Conflicting assignments'' when override.n=1 then override.division else d.competition_division end,''source_actual_score'',d.source_actual_score,''source_adjusted_total'',d.source_adjusted_total,''recorded_score_kind'',d.recorded_score_kind,''source_rank'',d.source_rank,''source_rank_scope'',d.source_rank_scope,''flagged_invalid'',d.flagged_invalid,''calculation_status'',''Not calculated'')';
      predicate:='($1 is null or r.event_date >= $1) and ($2 is null or r.event_date <= $2) and ($3 is null or r.event_key=$3)';
    when 'scorecards' then
      source_sql:='public.quiver_scorecards c'; sort_sql:='c.event_date,c.card_id'; payload_sql:='to_jsonb(c)';
      predicate:='($1 is null or c.event_date >= $1) and ($2 is null or c.event_date <= $2) and ($3 is null or c.event_key=$3)';
    when 'stages' then
      source_sql:='public.quiver_scorecard_stages s join public.quiver_scorecards c on c.card_id=s.card_id';
      sort_sql:='c.event_date,s.card_id,s.stage_index,s.stage_id';
      payload_sql:='to_jsonb(s)||jsonb_build_object(''event_key'',c.event_key,''event_date'',c.event_date,''member_number'',c.member_number,''scorecard_url'',c.scorecard_url)';
      predicate:='($1 is null or c.event_date >= $1) and ($2 is null or c.event_date <= $2) and ($3 is null or c.event_key=$3)';
    when 'ends' then
      source_sql:='public.quiver_ends x join public.quiver_scorecards c on c.card_id=x.card_id left join public.quiver_end_targets t on t.end_id=x.end_id';
      sort_sql:='c.event_date,x.card_id,x.end_number,x.line_number,x.end_id';
      payload_sql:='to_jsonb(x)||jsonb_build_object(''event_key'',c.event_key,''event_date'',c.event_date,''scorecard_url'',c.scorecard_url,''target_type'',t.target_type,''target_face_cm'',t.target_face_cm,''target_face_raw'',t.target_face_raw,''target_face_variant'',t.target_face_variant)';
      predicate:='($1 is null or c.event_date >= $1) and ($2 is null or c.event_date <= $2) and ($3 is null or c.event_key=$3)';
    when 'native_history' then
      source_sql:='public.quiver_source_award_evidence a'; sort_sql:='a.evidence_id'; payload_sql:='to_jsonb(a)';
      predicate:='($1 is null or coalesce(a.record_date,a.issued_date) >= $1) and ($2 is null or coalesce(a.record_date,a.issued_date) <= $2) and ($3 is null or a.event_key=$3)';
    when 'milestone_catalogue' then
      source_sql:='public.quiver_milestone_catalogue m'; sort_sql:='m.milestone_id'; payload_sql:='to_jsonb(m)'; predicate:='true';
    when 'classification_catalogue' then
      source_sql:='public.quiver_classification_versions v'; sort_sql:='v.mapping_id'; payload_sql:='to_jsonb(v)'; predicate:='true';
    when 'bow_catalogue' then
      source_sql:='public.quiver_bow_mapping_versions v'; sort_sql:='v.mapping_id'; payload_sql:='to_jsonb(v)'; predicate:='true';
    when 'scoring_catalogue' then
      source_sql:='public.quiver_scoring_versions v'; sort_sql:='v.config_id'; payload_sql:='to_jsonb(v)'; predicate:='true';
    when 'rounds_catalogue' then
      source_sql:='(select coalesce(nullif(round_name,'''') ,''[not recorded]'') round_key,count(*) result_rows,''Observed source label; not a validated round'' definition_status from public.quiver_results group by 1) v';
      sort_sql:='v.round_key'; payload_sql:='to_jsonb(v)'; predicate:='true';
    when 'target_faces_catalogue' then
      source_sql:='(select md5(concat_ws(''|'',coalesce(target_type,''''),coalesce(target_face_cm::text,''''),coalesce(target_face_variant,''''),coalesce(target_face_raw,''''),coalesce(distance_m::text,''''))) face_key,target_type,target_face_cm,target_face_variant,target_face_raw,distance_m,count(*) stage_rows,''Observed source combination; not a validated target'' definition_status from public.quiver_scorecard_stages group by target_type,target_face_cm,target_face_variant,target_face_raw,distance_m) v';
      sort_sql:='v.face_key'; payload_sql:='to_jsonb(v)'; predicate:='true';
    when 'coverage' then
      source_sql:='public.quiver_coverage v'; sort_sql:='v.year'; payload_sql:='to_jsonb(v)'; predicate:='true';
    when 'calculation_versions' then
      source_sql:='public.quiver_derived_versions v'; sort_sql:='v.created_at,v.version_id';
      payload_sql:='jsonb_build_object(''version_id'',v.version_id,''source_version'',v.source_version,''calculation_version'',v.calculation_version,''created_at'',v.created_at)'; predicate:='true';
    else raise exception 'Unsupported export kind' using errcode='22023';
  end case;
  execute format('select count(*) from %s where %s',source_sql,predicate) into total using p_from,p_to,p_event;
  execute format('select coalesce(jsonb_agg(payload),''[]''::jsonb) from (select %s as payload from %s where %s order by %s limit %s offset $4) q',payload_sql,source_sql,predicate,sort_sql,page_size)
    into rows using p_from,p_to,p_event,p_offset;
  return jsonb_build_object('kind',p_kind,'rows',rows,'total',total,'next_offset',case when p_offset+page_size<total then p_offset+page_size else null end);
end $$;
revoke all on function public.quiver_staff_export_page(text,date,date,text,integer) from public;
grant execute on function public.quiver_staff_export_page(text,date,date,text,integer) to authenticated;
