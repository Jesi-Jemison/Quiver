-- Source updater: who has registered for an upcoming shoot, as shown on Archer's Diary.
-- Additive and private. NOT YET APPLIED to production — review first.
--
-- Pre-shoot entrants are kept out of quiver_results on purpose: there, score 0 means
-- "registered, did not attend". Once results are published, the result rows are the record.
-- Rows are written only through quiver_prepare_admin_change / review / commit.

create table if not exists public.quiver_upcoming_registrations (
  registration_id text primary key,          -- stable hash of event_key + normalised source name
  event_key text not null references public.quiver_events(event_key),
  source_name text not null,                 -- exactly as Archer's Diary shows it ("Surname, Given")
  member_number character(6) references public.quiver_members(member_number),
  ozbow integer,
  status text not null default 'registered' check (status in ('registered','withdrawn')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  updater_version text not null
);
create index if not exists quiver_upcoming_registrations_event_idx on public.quiver_upcoming_registrations(event_key);

alter table public.quiver_upcoming_registrations enable row level security;
revoke all on public.quiver_upcoming_registrations from anon;
grant select on public.quiver_upcoming_registrations to authenticated;
drop policy if exists quiver_upcoming_registrations_mage_read on public.quiver_upcoming_registrations;
create policy quiver_upcoming_registrations_mage_read on public.quiver_upcoming_registrations
  for select to authenticated using (public.quiver_has_role('data_mage'));
drop policy if exists quiver_require_reviewed_insert on public.quiver_upcoming_registrations;
create policy quiver_require_reviewed_insert on public.quiver_upcoming_registrations
  as restrictive for insert to authenticated with check (false);
drop policy if exists quiver_require_reviewed_update on public.quiver_upcoming_registrations;
create policy quiver_require_reviewed_update on public.quiver_upcoming_registrations
  as restrictive for update to authenticated using (false) with check (false);
drop policy if exists quiver_require_reviewed_delete on public.quiver_upcoming_registrations;
create policy quiver_require_reviewed_delete on public.quiver_upcoming_registrations
  as restrictive for delete to authenticated using (false);

comment on table public.quiver_upcoming_registrations is
  'Private. Upcoming-shoot registrations read from Archer''s Diary by scripts/check_source_updates.mjs; written only through the reviewed admin change workflow.';

-- Make the table editable through the reviewed workflow, keeping every existing key.
alter function public.quiver_admin_table_key(text) rename to quiver_admin_table_key_v2;
create function public.quiver_admin_table_key(p_table text) returns text
language sql immutable set search_path=pg_catalog,public as $$
 select coalesce(public.quiver_admin_table_key_v2(p_table), case p_table
   when 'quiver_upcoming_registrations' then 'registration_id' end);
$$;
revoke all on function public.quiver_admin_table_key(text) from public;
revoke all on function public.quiver_admin_table_key_v2(text) from public;
