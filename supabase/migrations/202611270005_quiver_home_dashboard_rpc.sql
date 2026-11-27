-- Lightweight public overview RPC. It returns only the aggregates and compact rows
-- required for the landing page; member/event detail datasets are fetched on demand.
create or replace function public.quiver_home_dashboard()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with snapshot as (
  select coalesce(
    (select meta_value from public.quiver_snapshot_meta where meta_key='workbook_snapshot'),
    '{}'::jsonb
  ) as meta
),
snapshot_date as (
  select coalesce((meta->>'snapshot_through')::date, current_date) as through_date
  from snapshot
),
members as (
  select
    member_number, name, activity_status, lifetime_attended_events,
    last_attended, last_division, last_class, last_gender, last_round,
    verified_arrows, average_arrow_score, overall_accuracy,
    most_common_division, score_distribution
  from public.quiver_members
),
kpis as (
  select
    count(*)::integer as member_count,
    count(*) filter (where m.last_attended >= s.through_date - interval '1 year')::integer as active_members,
    coalesce(sum(m.lifetime_attended_events),0)::integer as lifetime_attended,
    coalesce(sum(m.verified_arrows),0)::integer as verified_arrows,
    case when sum(m.verified_arrows)>0
      then sum(coalesce(m.overall_accuracy,0)*m.verified_arrows)/sum(m.verified_arrows)
      else null end as overall_accuracy
  from members m cross join snapshot_date s
),
year_points as (
  select least(make_date(y,12,31),s.through_date) as point_date
  from snapshot_date s
  cross join lateral generate_series(
    coalesce((select min(extract(year from event_date)::integer) from public.quiver_results where score>0 and event_date is not null),extract(year from s.through_date)::integer),
    extract(year from s.through_date)::integer
  ) y
),
year_counts as (
  select extract(year from p.point_date)::integer as year,
         count(distinct r.member_number)::integer as active_count
  from year_points p
  left join public.quiver_results r
    on r.score>0 and r.event_date>=p.point_date - interval '1 year' and r.event_date<=p.point_date
  group by p.point_date
),
month_points as (
  select least(
    (date_trunc('month',month_start)+interval '1 month - 1 day')::date,
    s.through_date
  ) as point_date
  from snapshot_date s
  cross join lateral generate_series(
    date_trunc('month',s.through_date - interval '23 months')::date,
    date_trunc('month',s.through_date)::date,
    interval '1 month'
  ) month_start
),
month_counts as (
  select p.point_date,
         count(distinct r.member_number)::integer as active_count
  from month_points p
  left join public.quiver_results r
    on r.score>0 and r.event_date>=p.point_date - interval '1 year' and r.event_date<=p.point_date
  group by p.point_date
),
divisions as (
  select coalesce(nullif(trim(m.most_common_division),''),'Unspecified') as division,
         count(*)::integer as member_count
  from members m group by 1 order by 2 desc,1
),
arrow_bins as (
  select g.score,
    coalesce(sum(coalesce((m.score_distribution->>g.score::text)::numeric,0)),0)
       + case when g.score=0 then coalesce(sum(coalesce((m.score_distribution->>'M')::numeric,0)),0) else 0 end
       + case when g.score=10 then coalesce(sum(coalesce((m.score_distribution->>'X')::numeric,0)),0) else 0 end as count
  from generate_series(0,10) g(score) cross join members m
  group by g.score
),
arrow_meta as (
  select coalesce(sum(coalesce((score_distribution->>'M')::numeric,0)),0) as misses,
         coalesce(sum(coalesce((score_distribution->>'X')::numeric,0)),0) as xs
  from members
),
facet_years as (
  select coalesce(jsonb_agg(to_jsonb(y) order by y desc),'[]'::jsonb) as value
  from (select distinct extract(year from event_date)::integer as y from public.quiver_events where event_date is not null) q
),
facet_divisions as (
  select coalesce(jsonb_agg(to_jsonb(v) order by v),'[]'::jsonb) as value
  from (select distinct coalesce(nullif(division,''),'Unspecified') as v from public.quiver_results) q
),
facet_classes as (
  select coalesce(jsonb_agg(to_jsonb(v) order by v),'[]'::jsonb) as value
  from (select distinct coalesce(nullif(class_name,''),'Unspecified') as v from public.quiver_results) q
),
recent_events as (
  select coalesce(jsonb_agg(to_jsonb(e) order by event_date desc),'[]'::jsonb) as value
  from (
    select event_key,event_date,event_name,event_id,results_url,registered_count,attended_count,no_show_count
    from public.quiver_events order by event_date desc nulls last limit 5
  ) e
)
select jsonb_build_object(
  'meta',(select meta from snapshot),
  'members',coalesce((select jsonb_agg(to_jsonb(m)) from members m),'[]'::jsonb),
  'events',(select value from recent_events),
  'kpis',(select to_jsonb(k) from kpis k),
  'yearly_active',coalesce((select jsonb_agg(jsonb_build_object('label',year::text,'value',active_count) order by year) from year_counts),'[]'::jsonb),
  'monthly_active',coalesce((select jsonb_agg(jsonb_build_object('label',to_char(point_date,'Mon YY'),'value',active_count,'name',to_char(point_date,'Mon YYYY')||': '||active_count||' active members') order by point_date) from month_counts),'[]'::jsonb),
  'division_counts',coalesce((select jsonb_agg(jsonb_build_object('name',division,'count',member_count)) from divisions),'[]'::jsonb),
  'arrow_bins',coalesce((select jsonb_agg(jsonb_build_object('label',score::text,'count',count) order by score) from arrow_bins),'[]'::jsonb),
  'misses',(select misses from arrow_meta),
  'xs',(select xs from arrow_meta),
  'positive_result_rows',(select count(*)::integer from public.quiver_results where score>0),
  'years',(select value from facet_years),
  'divisions',(select value from facet_divisions),
  'classes',(select value from facet_classes)
);
$$;

revoke all on function public.quiver_home_dashboard() from public;
grant execute on function public.quiver_home_dashboard() to anon, authenticated;

create index if not exists quiver_results_event_date_score_idx
  on public.quiver_results(event_date, member_number) where score>0;

-- Filtered arrow histogram RPC avoids downloading every expanded end to the browser.
create or replace function public.quiver_arrow_distribution(
  p_year text default null,
  p_division text default null,
  p_class_name text default null
)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with marks as (
  select upper(trim(mark.value)) as value
  from public.quiver_ends e
  join public.quiver_scorecards c on c.card_id=e.card_id
  left join public.quiver_results r
    on r.event_key=c.event_key and r.member_number=c.member_number
  cross join lateral (values(e.arrow_1),(e.arrow_2),(e.arrow_3),(e.arrow_4),(e.arrow_5),(e.arrow_6)) as mark(value)
  where e.verification ilike '%verified%'
    and trim(coalesce(mark.value,'')) <> ''
    and (p_year is null or extract(year from c.event_date)::integer=p_year::integer)
    and (p_division is null or coalesce(nullif(trim(r.division),''),'Unspecified')=p_division)
    and (p_class_name is null or coalesce(nullif(trim(r.class_name),''),'Unspecified')=p_class_name)
),
bins as (
  select g.score,
    count(*) filter (where m.value=g.score::text)
      + case when g.score=10 then count(*) filter (where m.value='X') else 0 end as count
  from generate_series(0,10) g(score)
  left join marks m on m.value=g.score::text or (g.score=10 and m.value='X')
  group by g.score
)
select jsonb_build_object(
  'bins',coalesce((select jsonb_agg(jsonb_build_object('label',score::text,'count',count) order by score) from bins),'[]'::jsonb),
  'misses',(select count(*) from marks where value='M'),
  'xs',(select count(*) from marks where value='X')
);
$$;

revoke all on function public.quiver_arrow_distribution(text,text,text) from public;
grant execute on function public.quiver_arrow_distribution(text,text,text) to anon, authenticated;
