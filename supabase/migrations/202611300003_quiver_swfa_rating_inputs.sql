-- Read-only integration between the source updater and the separate SWFA Rating.
-- No score, source rating or %GMB is updated. No coefficient is seeded.
create index if not exists quiver_scorecards_event_member_round_lookup on public.quiver_scorecards(event_key,member_number);
create or replace function public.quiver_swfa_rating_inputs(p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare rows jsonb; total bigint; page_size integer:=250;
begin
 if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Organiser or Data Mage required' using errcode='42501';end if;
 if p_offset<0 or p_offset>1000000 or (p_from is not null and p_to is not null and p_from>p_to) then raise exception 'Invalid date range';end if;
 select count(*) into total from public.quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
 select coalesce(jsonb_agg(x.payload),'[]'::jsonb) into rows from (
  select to_jsonb(r)||jsonb_build_object(
   'bow_type',r.division,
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

-- Use the source updater as the single League authority. Private exceptions stay Data Mage only.
create or replace function public.quiver_lab_read(p_kind text,p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare data jsonb; total bigint; n integer:=250;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Organiser or Data Mage required' using errcode='42501'; end if;
  if p_offset<0 or p_offset>1000000 or (p_from is not null and p_to is not null and p_from>p_to) then raise exception 'Invalid range'; end if;
  if p_kind='results' then
    select count(*) into total from quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
    select coalesce(jsonb_agg(to_jsonb(r)),'[]') into data from (select * from quiver_results where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to) order by event_date,result_id limit n offset p_offset) r;
  elsif p_kind='events' then
    select count(*) into total from quiver_events where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
    select coalesce(jsonb_agg(to_jsonb(e)),'[]') into data from (
      select e.*,case v.shoot_type when 'league' then 'league' when 'non_league' then 'non-league' else 'unreviewed' end league_status,v.shoot_type_source from quiver_events e
      left join quiver_event_source_details v on v.event_key=e.event_key
      where (p_from is null or e.event_date>=p_from) and (p_to is null or e.event_date<=p_to) order by e.event_date,e.event_key limit n offset p_offset)e;
  elsif p_kind='cards' then
    -- A confirmed card must reconcile to a single card's complete verified ends and result totals.
    select count(*) into total from quiver_scorecards where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to);
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from (
      select c.card_id,c.member_number,c.event_key,c.event_date,a.total,
        coalesce(a.all_verified and a.total>0 and a.total=r.total and a.ends=c.reported_end_count and siblings.n=1,false) confirmed,
        not coalesce(a.all_verified and a.ends=c.reported_end_count,false) partial
      from (select * from quiver_scorecards where (p_from is null or event_date>=p_from) and (p_to is null or event_date<=p_to) order by event_date,card_id limit n offset p_offset)c
      left join lateral(select sum(end_score) total,count(*) ends,bool_and(lower(verification)='verified' and end_score is not null) all_verified from quiver_ends e where e.card_id=c.card_id)a on true
      left join lateral(select sum(score) total from quiver_results r where r.event_key=c.event_key and r.member_number=c.member_number)r on true
      left join lateral(select count(*) n from quiver_scorecards s where s.event_key=c.event_key and s.member_number=c.member_number)siblings on true
    )x;
  elsif p_kind='runs' then
    select count(*) into total from quiver_ingest_runs;
    select coalesce(jsonb_agg(to_jsonb(x)-'lease_token'),'[]') into data from(select * from quiver_ingest_runs order by created_at desc limit n offset p_offset)x;
  elsif p_kind='policies' then
    select count(*) into total from quiver_lab_policy_drafts;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from(select * from quiver_lab_policy_drafts order by created_at desc limit n offset p_offset)x;
  elsif p_kind='quality' then
    if not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501'; end if;
    select count(*) into total from quiver_data_quality;
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into data from(select * from quiver_data_quality order by issue_id limit n offset p_offset)x;
  else raise exception 'Unsupported private dataset';
  end if;
  return jsonb_build_object('rows',data,'total',total,'next_offset',case when p_offset+n<total then p_offset+n else null end,'version','quiver-lab-1');
end $$;

revoke execute on function public.quiver_lab_review_event(text,text,uuid,text,text) from authenticated;
