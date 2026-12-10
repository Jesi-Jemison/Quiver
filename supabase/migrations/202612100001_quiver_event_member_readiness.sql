-- Per-event and per-member evidence readiness (read-only, staff only).
-- Facts only: it counts what is stored and names what is missing, so a metric can say which events or
-- members block it. It invents no thresholds or policy (minimum samples stay a club decision) and it
-- writes nothing. Reasons use the same codes as the dependency framework (missing_evidence, ...).

create or replace function public.quiver_event_readiness(p_from date default null, p_to date default null)
returns table(
  event_key text, event_date date, event_name text,
  attended_scored integer, with_scorecard integer, with_competition_division integer, with_stage_faces integer,
  shoot_type text, native_metrics text, swfa_rating_evidence text, shirewood_ranking_evidence text, reasons text[]
) language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organiser or Data Mage required' using errcode = '42501';
  end if;
  return query
  with att as (
    select r.event_key, r.result_id, r.member_number
    from public.quiver_results r
    where r.status = 'Attended' and coalesce(r.score, 0) > 0
      and (p_from is null or r.event_date >= p_from) and (p_to is null or r.event_date <= p_to)
  ), agg as (
    select a.event_key,
      count(*)::integer attended_scored,
      (count(*) filter (where exists (select 1 from public.quiver_scorecards s where s.event_key = a.event_key and s.member_number = a.member_number)))::integer with_scorecard,
      (count(*) filter (where exists (select 1 from public.quiver_result_source_details d where d.result_id = a.result_id and d.competition_division is not null)))::integer with_div,
      (count(*) filter (where exists (select 1 from public.quiver_scorecards s join public.quiver_scorecard_stages st on st.card_id = s.card_id
         where s.event_key = a.event_key and s.member_number = a.member_number and st.target_face_cm is not null and st.distance_m is not null)))::integer with_faces
    from att a group by a.event_key
  )
  select e.event_key, e.event_date, e.event_name,
    coalesce(g.attended_scored, 0), coalesce(g.with_scorecard, 0), coalesce(g.with_div, 0), coalesce(g.with_faces, 0),
    d.shoot_type,
    'evidence_complete'::text,
    case when coalesce(g.attended_scored, 0) = 0 then 'not_applicable'
         when g.with_scorecard = g.attended_scored and g.with_faces = g.attended_scored and g.with_div = g.attended_scored then 'evidence_complete'
         else 'missing_evidence' end,
    case when coalesce(g.attended_scored, 0) = 0 then 'not_applicable'
         when d.shoot_type is null then 'missing_evidence'
         else 'evidence_complete' end,
    array_remove(array[
      case when coalesce(g.attended_scored, 0) > 0 and g.with_scorecard < g.attended_scored then 'scorecard_missing' end,
      case when coalesce(g.attended_scored, 0) > 0 and g.with_faces < g.attended_scored then 'distance_or_target_face_missing' end,
      case when coalesce(g.attended_scored, 0) > 0 and g.with_div < g.attended_scored then 'competition_division_missing' end,
      case when coalesce(g.attended_scored, 0) > 0 and d.shoot_type is null then 'league_status_unknown' end
    ], null)
  from public.quiver_events e
  left join agg g on g.event_key = e.event_key
  left join public.quiver_event_source_details d on d.event_key = e.event_key
  where (p_from is null or e.event_date >= p_from) and (p_to is null or e.event_date <= p_to)
  order by e.event_date, e.event_key;
end $$;

create or replace function public.quiver_member_readiness()
returns table(
  member_number text, scored_results integer, results_with_scorecard integer, results_with_division integer,
  results_with_rating integer, active_years integer, first_event date, last_event date,
  unmatched_scorecard_issues integer, reasons text[]
) language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organiser or Data Mage required' using errcode = '42501';
  end if;
  return query
  select m.member_number::text,
    (count(r.result_id) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0))::integer,
    (count(r.result_id) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0 and exists (select 1 from public.quiver_scorecards s where s.event_key = r.event_key and s.member_number = r.member_number)))::integer,
    (count(r.result_id) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0 and exists (select 1 from public.quiver_result_source_details d where d.result_id = r.result_id and d.competition_division is not null)))::integer,
    (count(r.result_id) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0 and r.rating is not null))::integer,
    (count(distinct extract(year from r.event_date)) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0))::integer,
    min(r.event_date) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0),
    max(r.event_date) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0),
    (select count(*)::integer from public.quiver_data_quality q where q.member_number = m.member_number and q.issue = 'Unmatched scorecard'),
    array_remove(array[
      case when count(r.result_id) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0) = 0 then 'no_scored_results' end,
      case when count(r.result_id) filter (where r.status = 'Attended' and coalesce(r.score, 0) > 0 and r.rating is null) > 0 then 'source_rating_missing' end,
      case when exists (select 1 from public.quiver_data_quality q where q.member_number = m.member_number and q.issue = 'Unmatched scorecard') then 'unmatched_scorecard_issue' end
    ], null)
  from public.quiver_members m
  left join public.quiver_results r on r.member_number = m.member_number
  group by m.member_number
  order by m.member_number;
end $$;

revoke all on function public.quiver_event_readiness(date, date), public.quiver_member_readiness() from public, anon;
grant execute on function public.quiver_event_readiness(date, date), public.quiver_member_readiness() to authenticated;
