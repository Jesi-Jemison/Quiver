-- Exact member number wins over a colliding name; compare canonical source aliases.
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
    coalesce((select m.member_number::text from quiver_members m where m.member_number=q.member_number limit 1), (select case when count(*)=1 then min(m.member_number::text) end from quiver_members m where nullif(q.member_name,'') is not null and m.original_name=q.member_name)) candidate_member,
    'Review source identity before saving'::text confidence,
    (exists(select 1 from quiver_scorecards c where public.quiver_canonical_source(c.scorecard_url)=public.quiver_canonical_source(q.scorecard_url))
      or exists(select 1 from quiver_scorecards c cross join lateral unnest(c.scorecard_urls) u where public.quiver_canonical_source(u)=public.quiver_canonical_source(q.scorecard_url))) duplicate,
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

