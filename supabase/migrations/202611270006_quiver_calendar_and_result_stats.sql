-- Results sourced from the Archer's Diary event page.
alter table public.quiver_results
  add column if not exists average numeric,
  add column if not exists rating text,
  add column if not exists gmb_percent numeric,
  add column if not exists classification text;

create table if not exists public.quiver_calendar_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 120),
  kind text not null default 'club_event'
    check (kind in ('practice','club_event','agm','presentation','anniversary','other')),
  details text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  recurrence text not null default 'none'
    check (recurrence in ('none','weekly','fortnightly','monthly')),
  recurrence_until timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check (recurrence = 'none' or recurrence_until is not null)
);
create index if not exists quiver_calendar_events_starts_at_idx
  on public.quiver_calendar_events(starts_at);
create table if not exists public.quiver_calendar_responses (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references public.quiver_calendar_events(id) on delete cascade,
  pinned boolean not null default false,
  attending boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(user_id,event_id)
);
create index if not exists quiver_calendar_responses_user_idx
  on public.quiver_calendar_responses(user_id,event_id);

alter table public.quiver_calendar_events enable row level security;
alter table public.quiver_calendar_responses enable row level security;
grant select on public.quiver_calendar_events to anon, authenticated;
grant insert, update, delete on public.quiver_calendar_events to authenticated;
grant select, insert, update, delete on public.quiver_calendar_responses to authenticated;

drop policy if exists quiver_calendar_events_public_read on public.quiver_calendar_events;
create policy quiver_calendar_events_public_read on public.quiver_calendar_events
  for select to anon, authenticated using (true);
drop policy if exists quiver_calendar_events_organizer_write on public.quiver_calendar_events;
create policy quiver_calendar_events_organizer_write on public.quiver_calendar_events
  for all to authenticated
  using (public.quiver_has_role('organizer'))
  with check (public.quiver_has_role('organizer') and created_by = auth.uid());

drop policy if exists quiver_calendar_responses_owner_read on public.quiver_calendar_responses;
create policy quiver_calendar_responses_owner_read on public.quiver_calendar_responses
  for select to authenticated using (user_id = auth.uid());
drop policy if exists quiver_calendar_responses_owner_insert on public.quiver_calendar_responses;
create policy quiver_calendar_responses_owner_insert on public.quiver_calendar_responses
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists quiver_calendar_responses_owner_update on public.quiver_calendar_responses;
create policy quiver_calendar_responses_owner_update on public.quiver_calendar_responses
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists quiver_calendar_responses_owner_delete on public.quiver_calendar_responses;
create policy quiver_calendar_responses_owner_delete on public.quiver_calendar_responses
  for delete to authenticated using (user_id = auth.uid());

comment on table public.quiver_calendar_events is
  'Public club calendar entries managed by Organizers and Data Mages.';
comment on table public.quiver_calendar_responses is
  'Private per-user pins and attendance RSVPs for calendar entries.';
