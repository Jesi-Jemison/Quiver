-- Bounded private review reads and explicitly allowlisted public sporting facts.
create index if not exists quiver_source_urls_event_lookup on public.quiver_source_urls(event_id);
create index if not exists quiver_events_source_id_lookup on public.quiver_events(event_id);
create index if not exists quiver_source_urls_canonical_lookup on public.quiver_source_urls(public.quiver_canonical_source(source_url));
create index if not exists quiver_scorecards_canonical_lookup on public.quiver_scorecards(public.quiver_canonical_source(scorecard_url));
create index if not exists quiver_scorecards_urls_lookup on public.quiver_scorecards using gin(scorecard_urls);
alter table public.quiver_event_source_details add column if not exists manual_override boolean not null default false;
alter table public.quiver_event_source_details add column if not exists manual_reason text;
alter table public.quiver_event_source_details add constraint quiver_event_manual_reason check(not manual_override or (manual_reason is not null and length(btrim(manual_reason)) between 8 and 2000));

create or replace function public.quiver_intelligence_page(p_section text default 'sources',p_query text default '',p_offset integer default 0,p_limit integer default 20,p_from date default null,p_to date default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare rows jsonb; total bigint; result jsonb; search text:=btrim(coalesce(p_query,''));
begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage access required' using errcode='42501';end if;
 if p_offset<0 or p_offset>1000000 or p_limit<1 or p_limit>50 or length(search)>200 or p_from>p_to then raise exception 'Invalid review filters' using errcode='22023';end if;
 if p_section='sources' then
  select count(*) into total from quiver_data_quality q where q.scorecard_url is not null and q.issue ilike '%unmatch%'
   and (p_from is null or q.event_date>=p_from) and (p_to is null or q.event_date<=p_to)
   and (search='' or concat_ws(' ',q.member_number,q.member_name,q.event_id,q.issue,q.scorecard_url) ilike '%'||search||'%');
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from (
   select to_jsonb(q) issue,public.quiver_source_fingerprint(q.scorecard_url) source_fingerprint,
    (select to_jsonb(a) from quiver_source_assignments a where a.source_fingerprint=public.quiver_source_fingerprint(q.scorecard_url)) assignment,
    coalesce((select jsonb_agg(jsonb_build_object('event_key',e.event_key,'event_date',e.event_date,'event_name',e.event_name)) from quiver_events e where e.event_id=q.event_id),'[]'::jsonb) candidate_events,
    (select case when count(*)=1 then min(m.member_number::text) end from quiver_members m where m.member_number=q.member_number or (nullif(q.member_name,'') is not null and m.original_name=q.member_name)) candidate_member,
    'Review source identity before saving'::text confidence,
    (exists(select 1 from quiver_scorecards c where public.quiver_canonical_source(c.scorecard_url)=public.quiver_canonical_source(q.scorecard_url))
      or exists(select 1 from quiver_scorecards c where c.scorecard_urls @> array[q.scorecard_url])) duplicate,
    jsonb_build_object('source_url',q.scorecard_url,'original_event_id',q.event_id) source_evidence,
    'quiver-intelligence-page-1'::text algorithm_version
   from (select * from quiver_data_quality q where q.scorecard_url is not null and q.issue ilike '%unmatch%'
    and (p_from is null or q.event_date>=p_from) and (p_to is null or q.event_date<=p_to)
    and (search='' or concat_ws(' ',q.member_number,q.member_name,q.event_id,q.issue,q.scorecard_url) ilike '%'||search||'%')
    order by q.event_date,q.issue_id limit p_limit offset p_offset)q
  )x;
  result:=jsonb_build_object('candidates',rows);
 elsif p_section='configuration' then
  return jsonb_build_object('classifications',coalesce((select jsonb_agg(to_jsonb(x)) from quiver_classification_versions x),'[]'::jsonb),
   'bow_mappings',coalesce((select jsonb_agg(to_jsonb(x)) from quiver_bow_mapping_versions x),'[]'::jsonb),
   'scoring',coalesce((select jsonb_agg(to_jsonb(x)) from quiver_scoring_versions x),'[]'::jsonb));
 elsif p_section='status' then
  select count(*) into total from quiver_recalculation_jobs;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from(select * from quiver_recalculation_jobs order by source_version desc limit p_limit offset p_offset)x;
  result:=jsonb_build_object('jobs',rows,'source_version',(select source_version from quiver_calculation_state where singleton),
   'job_counts',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from(select status,count(*) n from quiver_recalculation_jobs group by status)x),
   'published_versions',(select count(*) from quiver_derived_versions));
 elsif p_section='history' then
  select count(*) into total from quiver_match_changes;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into rows from(select * from quiver_match_changes order by created_at desc,change_id limit p_limit offset p_offset)x;
  result:=jsonb_build_object('history',rows);
 else raise exception 'Unsupported review section' using errcode='22023';end if;
 return result||jsonb_build_object('total',total,'next_offset',case when p_offset+p_limit<total then p_offset+p_limit else null end,'offset',p_offset);
end $$;
revoke all on function public.quiver_intelligence_page(text,text,integer,integer,date,date) from public,anon;
grant execute on function public.quiver_intelligence_page(text,text,integer,integer,date,date) to authenticated;

-- No source cells, reviewer identities, manual reasons or private QA evidence leave this function.
create or replace function public.quiver_public_source_facts(p_event text default null,p_member text default null,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare result_rows jsonb; stage_rows jsonb; events jsonb; result_total bigint; stage_total bigint; n integer:=250;
begin
 if (nullif(p_event,'') is null and nullif(p_member,'') is null) or p_offset<0 or p_offset>1000000 or length(p_event)>400 or (p_member is not null and p_member!~'^[0-9]{6}$') then raise exception 'An event or archer scope is required' using errcode='22023';end if;
 select count(*) into result_total from quiver_result_source_details d join quiver_results r using(result_id) where (p_event is null or r.event_key=p_event) and (p_member is null or r.member_number::text=p_member);
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result_rows from(
  select d.result_id,d.competition_division,d.flagged_invalid from quiver_result_source_details d join quiver_results r using(result_id)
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
