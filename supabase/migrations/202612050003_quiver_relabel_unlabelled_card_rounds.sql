-- Data Mage-only, audited correction: scorecard ends labelled "Unlabelled round" take the round name of the
-- member's result at the same event, but only when exactly one distinct round name is recorded for that
-- member and event. Anything ambiguous is left alone. p_apply = false only reports what would change.
create or replace function public.quiver_relabel_unlabelled_card_rounds(p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare plan jsonb; n_cards integer; n_ends integer; done_ends integer := 0;
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then
    raise exception 'Data Mage access required' using errcode = '42501';
  end if;
  drop table if exists pg_temp._relabel;
  create temp table _relabel on commit drop as
    select s.card_id, min(r.round_name) as new_round, count(distinct r.round_name) as rounds
    from public.quiver_scorecards s
    join public.quiver_results r on r.event_key = s.event_key and r.member_number = s.member_number
    where r.round_name is not null and r.round_name <> 'Unlabelled round'
      and exists (select 1 from public.quiver_ends e where e.card_id = s.card_id and e.round_name = 'Unlabelled round')
      and not exists (select 1 from public.quiver_ends e where e.card_id = s.card_id and e.round_name <> 'Unlabelled round')
    group by s.card_id;
  delete from _relabel where rounds <> 1;
  select count(*), coalesce(sum((select count(*) from public.quiver_ends e where e.card_id = t.card_id and e.round_name = 'Unlabelled round')), 0)
    into n_cards, n_ends from _relabel t;
  plan := jsonb_build_object('cards', n_cards, 'ends', n_ends, 'applied', p_apply);
  if p_apply and n_cards > 0 then
    with u as (
      update public.quiver_ends e set round_name = t.new_round
      from _relabel t where e.card_id = t.card_id and e.round_name = 'Unlabelled round' returning e.card_id
    ) select count(*) into done_ends from u;
    insert into public.quiver_admin_audit(actor_user_id, action, before_value, after_value)
      values (auth.uid(), 'relabel_unlabelled_card_rounds',
        jsonb_build_object('round_name', 'Unlabelled round', 'cards', n_cards, 'ends', n_ends),
        jsonb_build_object('source', 'matching result round at the same member and event', 'ends_updated', done_ends));
    plan := plan || jsonb_build_object('ends_updated', done_ends);
  end if;
  return plan;
end $$;
revoke all on function public.quiver_relabel_unlabelled_card_rounds(boolean) from public, anon;
grant execute on function public.quiver_relabel_unlabelled_card_rounds(boolean) to authenticated;
