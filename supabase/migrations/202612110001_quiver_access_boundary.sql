-- Access boundary (issue #54, policy of 6 Dec 2026): Public sees club aggregates, events, calendar, milestone catalogue;
-- signed-in members additionally see the basic directory and their own approved profile data; Organisers and Data Mages
-- see everything (policies quiver_*_admin_read already exist); administration stays Data Mage. Enforced in RLS and in
-- the functions themselves, not just navigation.

-- The caller's approved archer identity (null when none).
create or replace function public.quiver_approved_member()
returns character language sql stable security definer set search_path = pg_catalog, public, auth as $$
  select a.member_number from public.quiver_user_archers a
  where a.user_id = auth.uid() and a.claim_status = 'approved' limit 1;
$$;
revoke all on function public.quiver_approved_member() from public, anon;
grant execute on function public.quiver_approved_member() to authenticated;

-- 1. Tables that held every member's history: no public read. Staff keep *_admin_read; an approved owner reads only their own rows.
drop policy if exists quiver_members_public_read on public.quiver_members;
drop policy if exists quiver_results_public_read on public.quiver_results;
drop policy if exists quiver_scorecards_public_read on public.quiver_scorecards;
drop policy if exists quiver_ends_public_read on public.quiver_ends;
drop policy if exists quiver_milestones_public_read on public.quiver_milestones;
drop policy if exists quiver_coverage_public_read on public.quiver_coverage;

create policy quiver_members_owner_read on public.quiver_members for select to authenticated
  using (member_number = public.quiver_approved_member());
create policy quiver_results_owner_read on public.quiver_results for select to authenticated
  using (member_number = public.quiver_approved_member());
create policy quiver_scorecards_owner_read on public.quiver_scorecards for select to authenticated
  using (member_number = public.quiver_approved_member());
create policy quiver_milestones_owner_read on public.quiver_milestones for select to authenticated
  using (member_number = public.quiver_approved_member());
create policy quiver_ends_owner_read on public.quiver_ends for select to authenticated
  using (card_id in (select s.card_id from public.quiver_scorecards s where s.member_number = public.quiver_approved_member()));

revoke select on public.quiver_members, public.quiver_results, public.quiver_scorecards, public.quiver_ends,
  public.quiver_milestones, public.quiver_coverage from anon;

-- 2. Functions that returned identifiable per-member data to anyone: keep the implementation, gate it behind a wrapper.
alter function public.quiver_event_award_evidence(text) rename to quiver_internal_event_award_evidence;
alter function public.quiver_public_source_facts(text, text, integer) rename to quiver_internal_source_facts;
alter function public.quiver_public_source_links(text, text) rename to quiver_internal_source_links;
alter function public.quiver_public_derived_summary() rename to quiver_internal_derived_summary;
alter function public.quiver_member_directory_divisions(integer) rename to quiver_internal_directory_divisions;
revoke all on function public.quiver_internal_event_award_evidence(text), public.quiver_internal_source_facts(text, text, integer),
  public.quiver_internal_source_links(text, text), public.quiver_internal_derived_summary(),
  public.quiver_internal_directory_divisions(integer) from public, anon, authenticated;

create function public.quiver_event_award_evidence(p_event text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Organiser or Data Mage required' using errcode = '42501'; end if;
  return public.quiver_internal_event_award_evidence(p_event);
end $$;

create function public.quiver_public_source_facts(p_event text default null, p_member text default null, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if not (public.quiver_has_role('organizer') or coalesce(p_member = public.quiver_approved_member()::text, false)) then
    raise exception 'Organiser, Data Mage or the approved owner required' using errcode = '42501';
  end if;
  return public.quiver_internal_source_facts(p_event, p_member, p_offset);
end $$;

create function public.quiver_public_source_links(p_event text default null, p_member text default null) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if not (public.quiver_has_role('organizer') or coalesce(p_member = public.quiver_approved_member()::text, false)) then
    raise exception 'Organiser, Data Mage or the approved owner required' using errcode = '42501';
  end if;
  return public.quiver_internal_source_links(p_event, p_member);
end $$;

create function public.quiver_public_derived_summary() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('organizer') then raise exception 'Organiser or Data Mage required' using errcode = '42501'; end if;
  return public.quiver_internal_derived_summary();
end $$;

create function public.quiver_member_directory_divisions(p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('member') then raise exception 'Sign in required' using errcode = '42501'; end if;
  return public.quiver_internal_directory_divisions(p_offset);
end $$;

revoke all on function public.quiver_event_award_evidence(text), public.quiver_public_source_facts(text, text, integer),
  public.quiver_public_source_links(text, text), public.quiver_public_derived_summary(),
  public.quiver_member_directory_divisions(integer) from public, anon;
grant execute on function public.quiver_event_award_evidence(text), public.quiver_public_source_facts(text, text, integer),
  public.quiver_public_source_links(text, text), public.quiver_public_derived_summary(),
  public.quiver_member_directory_divisions(integer) to authenticated;

-- 3. The aggregate arrow distribution stays public, so it must not depend on public table reads any more.
alter function public.quiver_arrow_distribution(text, text, text) security definer;
alter function public.quiver_arrow_distribution(text, text, text) set search_path = pg_catalog, public;

-- The home dashboard returns member rows: staff only (invoker rights mean non-staff would get nothing anyway).
revoke all on function public.quiver_home_dashboard() from public, anon;
grant execute on function public.quiver_home_dashboard() to authenticated;

-- 4. New public, non-identifying club summary and the signed-in basic directory.
create or replace function public.quiver_public_club_summary() returns jsonb
language sql stable security definer set search_path = pg_catalog, public as $$
  with snap as (select coalesce((select (meta_value->>'snapshot_through')::date from public.quiver_snapshot_meta where meta_key = 'workbook_snapshot'), current_date) as through_date)
  select jsonb_build_object(
    'members', (select count(*) from public.quiver_members),
    'active_members', (select count(*) from public.quiver_members m, snap s where m.last_attended >= s.through_date - interval '1 year'),
    'events', (select count(*) from public.quiver_events),
    'scored_attendances', (select count(*) from public.quiver_results r where r.status = 'Attended' and coalesce(r.score, 0) > 0),
    'first_event', (select min(event_date) from public.quiver_events),
    'last_event', (select max(event_date) from public.quiver_events),
    'snapshot_through', (select through_date from snap));
$$;
revoke all on function public.quiver_public_club_summary() from public;
grant execute on function public.quiver_public_club_summary() to anon, authenticated;

create or replace function public.quiver_member_directory()
returns table(member_number text, name text, activity_status text) language plpgsql stable security definer
set search_path = pg_catalog, public, auth as $$
begin
  if auth.uid() is null or not public.quiver_has_role('member') then raise exception 'Sign in required' using errcode = '42501'; end if;
  return query select m.member_number::text, m.name, m.activity_status from public.quiver_members m order by m.name;
end $$;
revoke all on function public.quiver_member_directory() from public, anon;
grant execute on function public.quiver_member_directory() to authenticated;

-- 5. Trigger and admin plumbing is not callable anonymously.
revoke all on function public.quiver_assign_default_member_role(), public.quiver_sync_profile_directory() from public, anon;
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then revoke all on function public.rls_auto_enable() from public, anon; end if;
end $$;
revoke all on function public.quiver_admin_columns(text), public.quiver_admin_dependencies(text, text),
  public.quiver_prepare_admin_change(text, text, text, jsonb), public.quiver_review_admin_change(uuid),
  public.quiver_commit_admin_change(uuid, text) from public, anon;
grant execute on function public.quiver_admin_columns(text), public.quiver_admin_dependencies(text, text),
  public.quiver_prepare_admin_change(text, text, text, jsonb), public.quiver_review_admin_change(uuid),
  public.quiver_commit_admin_change(uuid, text) to authenticated;
