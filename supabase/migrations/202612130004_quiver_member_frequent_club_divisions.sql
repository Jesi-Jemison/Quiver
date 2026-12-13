-- Rolling club division is a performance metric, restricted to staff.
create or replace function public.quiver_member_frequent_club_divisions()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, auth as $$
declare as_of date := (now() at time zone 'Australia/Sydney')::date;
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then
    raise exception 'Organiser or Data Mage required' using errcode = '42501';
  end if;
  return (
    with candidates as (
      select r.member_number::text as member_number, r.event_key, r.event_date,
        case when reviewed.n > 1 then 'CONFLICT'
             when reviewed.n = 1 then upper(btrim(reviewed.division))
             else upper(btrim(d.competition_division)) end as division
      from public.quiver_results r
      left join public.quiver_result_source_details d on d.result_id = r.result_id
      left join lateral (
        select count(*) n, min(m.competition_division) division
        from public.quiver_classification_versions m
        where m.enabled and m.event_key = r.event_key and m.round_name = r.round_name
          and m.effective_from <= r.event_date and (m.effective_to is null or m.effective_to >= r.event_date)
          and not exists (select 1 from public.quiver_classification_versions s
            where s.supersedes = m.mapping_id and s.effective_from <= r.event_date)
      ) reviewed on true
      where r.score > 0 and not coalesce(d.flagged_invalid,false)
        and r.member_number is not null and r.event_key is not null
        and r.event_date >= as_of - interval '12 months' and r.event_date <= as_of
    ), events as (
      select member_number,event_key,max(event_date) event_date,min(division) division
      from candidates where division in ('DIV 1','DIV 2','DIV 3','CONFLICT')
      group by member_number,event_key
      having count(distinct division)=1 and min(division)<>'CONFLICT'
    ), counts as (
      select member_number,division,count(*) shoots,max(event_date) latest
      from events group by member_number,division
    ), ranked as (
      select *, row_number() over(partition by member_number order by shoots desc,latest desc,division) as rank
      from counts
    )
    select coalesce(jsonb_object_agg(member_number,division),'{}'::jsonb) from ranked where rank=1
  );
end $$;
revoke all on function public.quiver_member_frequent_club_divisions() from public, anon;
grant execute on function public.quiver_member_frequent_club_divisions() to authenticated;
