-- End notes are visible to club staff and the archer who has claimed the linked profile.
create table public.quiver_end_source_notes(
  end_id text primary key references public.quiver_ends(end_id) on delete cascade,
  notes text[] not null check (cardinality(notes) between 1 and 12)
);
alter table public.quiver_end_source_notes enable row level security;
revoke all on public.quiver_end_source_notes from public,anon,authenticated;

create function public.quiver_save_end_source_notes(p_card text,p_rows jsonb) returns integer
language plpgsql security definer set search_path=pg_catalog,public as $$
declare saved integer;
begin
  if not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>250 then
    raise exception 'Invalid end notes batch';
  end if;
  insert into public.quiver_end_source_notes(end_id,notes)
  select e.end_id,n.notes
  from jsonb_to_recordset(p_rows) as n(line_number int, marks text[], notes text[])
  join public.quiver_ends e on e.card_id=p_card and e.line_number=n.line_number
  where n.marks=array[e.arrow_1,e.arrow_2,e.arrow_3,e.arrow_4,e.arrow_5,e.arrow_6]::text[]
    and cardinality(n.notes) between 1 and 12 and length(array_to_string(n.notes,' '))<=2000
  on conflict(end_id) do nothing;
  get diagnostics saved = row_count;
  if saved>0 then
    insert into public.quiver_admin_audit(actor_user_id,action,after_value)
    values(auth.uid(),'source_scorecard_notes_capture',jsonb_build_object('card_id',p_card,'ends_saved',saved));
  end if;
  return saved;
end $$;
revoke all on function public.quiver_save_end_source_notes(text,jsonb) from public,anon;
grant execute on function public.quiver_save_end_source_notes(text,jsonb) to authenticated;

create function public.quiver_read_end_source_notes(p_card text) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(jsonb_object_agg(e.end_id,n.notes),'{}'::jsonb)
  from public.quiver_end_source_notes n
  join public.quiver_ends e using(end_id)
  join public.quiver_scorecards c using(card_id)
  where c.card_id=p_card and (
    public.quiver_has_role('organizer') or exists(
      select from public.quiver_user_archers a
      where a.user_id=auth.uid() and a.claim_status='approved' and a.member_number=c.member_number
    )
  );
$$;
revoke all on function public.quiver_read_end_source_notes(text) from public,anon;
grant execute on function public.quiver_read_end_source_notes(text) to authenticated;

-- One attended event per member, with reviewed assignments taking precedence.
create view public.quiver_division_event_evidence as
with mappings as (
  select * from jsonb_to_recordset(public.quiver_public_classifications()->'competition')
    as m(event_key text,round_name text,competition_division text,effective_from date,effective_to date)
), raw as (
  select r.member_number, r.event_key, r.event_date,
    case m.matches when 0 then d.competition_division when 1 then m.division end as division,
    case when r.rating::text ~ '^[0-9]+([.][0-9]+)?$' then r.rating::text::numeric end as rating,
    m.matches > 1 as conflict
  from public.quiver_results r
  left join public.quiver_result_source_details d using(result_id)
  left join lateral (
    select count(*) as matches,min(competition_division) as division from mappings m
    where m.event_key=r.event_key and m.round_name=r.round_name
      and r.event_date>=m.effective_from and (m.effective_to is null or r.event_date<=m.effective_to)
  ) m on true
  where r.score>0 and r.member_number is not null and r.event_date is not null
), events as (
  select member_number,event_key,event_date,
    case when count(distinct upper(btrim(division))) filter(where upper(btrim(division)) ~ '^DIV [123]$')=1
      and not bool_or(conflict)
      then min(right(btrim(division),1)::integer) filter(where upper(btrim(division)) ~ '^DIV [123]$') end as division,
    max(rating) filter(where upper(btrim(division)) ~ '^DIV [123]$') as rating
  from raw group by member_number,event_key,event_date
)
select e.*, baseline.division as prior_main_division,
  case when e.division>baseline.division then 'shooting_below_division'
       when e.division<baseline.division then 'shooting_above_division' end as division_status
from events e
left join lateral (
  select h.division from events h
  where h.member_number=e.member_number and h.event_date<e.event_date
    and h.event_date>=e.event_date-interval '12 months' and h.division is not null
  group by h.division order by count(*) desc,max(h.event_date) desc,h.division limit 1
) baseline on true;
revoke all on public.quiver_division_event_evidence from public,anon,authenticated;

create function public.quiver_division_recommendations() returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
  with events as (
    select e.*,row_number() over (partition by member_number order by event_date desc,event_key desc) as recent
    from public.quiver_division_event_evidence e
    where public.quiver_has_role('organizer') or public.quiver_has_role('data_mage')
  ), current_division as (
    select distinct on(member_number) member_number, division
    from events where division is not null order by member_number,recent
  ), counts as (
    select e.member_number,c.division,count(*) filter(where e.division=c.division
      and e.rating>case c.division when 3 then 40 when 2 then 65 end) as qualifying
    from events e join current_division c using(member_number)
    where e.recent<=5 and c.division in (2,3)
    group by e.member_number,c.division
  )
  select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) from counts c where qualifying>=3;
$$;
revoke all on function public.quiver_division_recommendations() from public,anon;
grant execute on function public.quiver_division_recommendations() to authenticated;

create function public.quiver_member_achievements(p_member text) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
  with attended as (
    select e.*,row_number() over(partition by division order by event_date,event_key) as division_shoot,
      row_number() over(partition by division,division_status order by event_date,event_key) as status_shoot
    from public.quiver_division_event_evidence e where e.member_number::text=p_member and e.division is not null
  ), badges as (
    select division,event_date,'first' as kind from attended where division_shoot=1
    union all select division,event_date,'five' from attended where division_shoot=5
    union all select division,event_date,'above' from attended where status_shoot=1 and division_status='shooting_above_division'
  )
  select jsonb_build_object(
    'division_badges',(select coalesce(jsonb_agg(to_jsonb(b) order by event_date,division,kind),'[]'::jsonb) from badges b),
    'bronze_all_gold',(select count(*) from public.quiver_end_source_notes n
      join public.quiver_ends e using(end_id)
      join public.quiver_scorecards c using(card_id)
      where c.member_number::text=p_member and e.verification='Verified' and exists(
        select from unnest(n.notes) note where btrim(note) ilike 'Bronze All Gold'
      ))
  )
  where public.quiver_has_role('organizer') or public.quiver_has_role('data_mage') or exists (
    select from public.quiver_user_archers c where c.user_id=auth.uid() and c.member_number::text=p_member and c.claim_status='approved'
  );
$$;
revoke all on function public.quiver_member_achievements(text) from public,anon;
grant execute on function public.quiver_member_achievements(text) to authenticated;
