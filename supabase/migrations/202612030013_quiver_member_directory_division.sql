-- Safe, bounded club-division projection for the public member directory.
create or replace function public.quiver_member_directory_divisions(p_offset integer default 0)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, public
as $$
  with candidates as (
    select r.member_number::text as member_number, r.event_date, r.event_key,
      nullif(btrim(d.competition_division), '') as competition_division
    from public.quiver_results r
    join public.quiver_result_source_details d on d.result_id = r.result_id
    where r.member_number is not null and d.competition_division is not null
  ), latest as (
    select member_number, max(event_date) as event_date from candidates group by member_number
  ), facts as (
    select c.member_number,
      case when count(distinct c.competition_division) = 1 then min(c.competition_division)
           else 'Conflicting assignments' end as competition_division
    from candidates c join latest l on l.member_number=c.member_number and l.event_date=c.event_date
    where c.competition_division is not null
    group by c.member_number
  ), page as (
    select member_number, competition_division from facts
    where p_offset between 0 and 1000000
    order by member_number limit 250 offset greatest(p_offset,0)
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(page) order by member_number) from page),'[]'::jsonb),
    'next_offset', case when (select count(*) from page)=250 then p_offset+250 else null end
  );
$$;
revoke all on function public.quiver_member_directory_divisions(integer) from public;
grant execute on function public.quiver_member_directory_divisions(integer) to anon, authenticated;
