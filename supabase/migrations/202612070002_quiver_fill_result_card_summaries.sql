-- Data Mage-only, audited: fill a result's verified_arrows / verified_arrow_points / verified_ends from its scorecard
-- when those are still 0. Only touches a result that is the sole result for its member, event and round, whose
-- round has exactly one scorecard with ends, and whose ends are all Verified with no unreadable marks.
-- Anything else is left alone. p_apply = false only reports what would change.
create or replace function public.quiver_fill_result_card_summaries(p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare n integer; skipped integer; done integer := 0;
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then
    raise exception 'Data Mage access required' using errcode = '42501';
  end if;
  drop table if exists pg_temp._fill;
  create temp table _fill on commit drop as
    with per_card as (
      select c.member_number, c.event_key, e.round_name, c.card_id,
        count(*) filter (where e.verification = 'Verified') as v_ends,
        count(*) filter (where e.verification is distinct from 'Verified') as bad_ends,
        sum(
          (upper(btrim(coalesce(e.arrow_1,''))) ~ '^(M|X|10|[0-9])$')::int + (upper(btrim(coalesce(e.arrow_2,''))) ~ '^(M|X|10|[0-9])$')::int +
          (upper(btrim(coalesce(e.arrow_3,''))) ~ '^(M|X|10|[0-9])$')::int + (upper(btrim(coalesce(e.arrow_4,''))) ~ '^(M|X|10|[0-9])$')::int +
          (upper(btrim(coalesce(e.arrow_5,''))) ~ '^(M|X|10|[0-9])$')::int + (upper(btrim(coalesce(e.arrow_6,''))) ~ '^(M|X|10|[0-9])$')::int
        ) filter (where e.verification = 'Verified') as arrows,
        sum(
          (select coalesce(sum(case when upper(btrim(a)) = 'X' then 10 when btrim(a) ~ '^(10|[0-9])$' then btrim(a)::numeric else 0 end), 0)
           from unnest(array[e.arrow_1,e.arrow_2,e.arrow_3,e.arrow_4,e.arrow_5,e.arrow_6]) a)
        ) filter (where e.verification = 'Verified') as points,
        sum(
          (nullif(btrim(e.arrow_1),'') is not null and upper(btrim(e.arrow_1)) !~ '^(M|X|10|[0-9])$')::int + (nullif(btrim(e.arrow_2),'') is not null and upper(btrim(e.arrow_2)) !~ '^(M|X|10|[0-9])$')::int +
          (nullif(btrim(e.arrow_3),'') is not null and upper(btrim(e.arrow_3)) !~ '^(M|X|10|[0-9])$')::int + (nullif(btrim(e.arrow_4),'') is not null and upper(btrim(e.arrow_4)) !~ '^(M|X|10|[0-9])$')::int +
          (nullif(btrim(e.arrow_5),'') is not null and upper(btrim(e.arrow_5)) !~ '^(M|X|10|[0-9])$')::int + (nullif(btrim(e.arrow_6),'') is not null and upper(btrim(e.arrow_6)) !~ '^(M|X|10|[0-9])$')::int
        ) as unknown
      from public.quiver_scorecards c join public.quiver_ends e on e.card_id = c.card_id
      group by c.member_number, c.event_key, e.round_name, c.card_id
    ), one_card as (
      select member_number, event_key, round_name, (array_agg(card_id))[1] as card_id,
             max(v_ends) as v_ends, max(bad_ends) as bad_ends, max(arrows) as arrows, max(points) as points, max(unknown) as unknown
      from per_card group by member_number, event_key, round_name having count(*) = 1
    ), one_result as (
      select member_number, event_key, round_name, (array_agg(result_id))[1] as result_id
      from public.quiver_results group by member_number, event_key, round_name having count(*) = 1
    )
    select r.result_id, o.arrows::integer as arrows, o.points as points, o.v_ends::integer as v_ends
    from one_result r join one_card o using (member_number, event_key, round_name)
    join public.quiver_results x on x.result_id = r.result_id
    where coalesce(x.verified_arrows, 0) = 0 and o.bad_ends = 0 and o.unknown = 0 and coalesce(o.arrows, 0) > 0;
  select count(*) into n from _fill;
  select count(*) into skipped from public.quiver_results x
    where coalesce(x.verified_arrows, 0) = 0 and x.score > 0
      and exists (select 1 from public.quiver_scorecards c where c.member_number = x.member_number and c.event_key = x.event_key)
      and not exists (select 1 from _fill f where f.result_id = x.result_id);
  if p_apply and n > 0 then
    with u as (
      update public.quiver_results r set verified_arrows = f.arrows, verified_arrow_points = f.points, verified_ends = f.v_ends
      from _fill f where r.result_id = f.result_id returning r.result_id
    ) select count(*) into done from u;
    insert into public.quiver_admin_audit(actor_user_id, action, before_value, after_value)
      values (auth.uid(), 'fill_result_card_summaries',
        jsonb_build_object('verified_arrows', 0, 'results', n),
        jsonb_build_object('source', 'the result''s own verified scorecard ends', 'results_updated', done));
  end if;
  return jsonb_build_object('results', n, 'left_for_review', skipped, 'applied', p_apply, 'results_updated', done);
end $$;
revoke all on function public.quiver_fill_result_card_summaries(boolean) from public, anon;
grant execute on function public.quiver_fill_result_card_summaries(boolean) to authenticated;
