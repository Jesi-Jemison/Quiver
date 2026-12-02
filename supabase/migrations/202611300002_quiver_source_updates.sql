-- Source updater tables. Additive only: no existing table or row is changed.
-- NOT YET APPLIED to production — review first.
--
-- 1. quiver_upcoming_registrations (private): who registered for an upcoming shoot.
-- 2. quiver_result_source_details (Data Mage read): source facts quiver_results has no
--    column for — competition division ("DIV 1") from the table heading, session
--    times/officials/weather, the red "invalid scoresheet" flag and the raw source row.
-- 3. quiver_scorecard_stages (Data Mage read): one row per distance on a scorecard, with
--    target type (WA) and face size (122 cm) as separate fields plus the source's 10s/X counts.
-- 4. quiver_end_targets (staff view): the same split for every existing end, derived
--    from quiver_ends.target without changing it.
-- 5. quiver_event_source_details (Data Mage read): per-event source facts, including
--    League / Non League. source_shoot_type is what Archer's Diary says; shoot_type is
--    the value Quiver uses, which a Data Mage can change. The updater never replaces a
--    shoot_type that differs from source_shoot_type (that means a Data Mage set it).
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
  entry_detail text,                         -- first column of the register row, e.g. 'Flight: 1 - DIV 1 - Shire - Shire'
  flight integer,
  competition_division text,                 -- e.g. 'DIV 1'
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

create table if not exists public.quiver_result_source_details (
  result_id text primary key references public.quiver_results(result_id),
  competition_division text,                 -- source value, e.g. 'DIV 1'; not the bow type in quiver_results.division
  session_heading text,                      -- e.g. 'SWFA 42 - Non League, DIV 1 - Grange - 29/11/2026'
  session_event_title text, session_round text,
  source_shoot_type text check (source_shoot_type in ('league','non_league','mixed')),
  practice_time text, competition_time text, dos text, judges text, temperature text, wind text, session_notes text,
  source_table_index integer, source_row_index integer, source_cells jsonb,
  flagged_invalid boolean not null default false,   -- score shown in red on Archer's Diary
  results_url text
);

create table if not exists public.quiver_scorecard_stages (
  stage_id text primary key,
  card_id text not null references public.quiver_scorecards(card_id),
  stage_index integer not null check (stage_index > 0),
  round_name text,
  distance_m numeric,
  target_face_raw text not null,             -- exactly as shown, e.g. 'WA 122cm'
  target_type text,                          -- 'WA' (World Archery face)
  target_face_cm numeric,                    -- 122
  target_face_variant text,                  -- '3 spot', '6 ring', 'No X'
  arrows_per_end integer, end_count integer,
  source_tens_including_x integer, source_x_count integer, source_total numeric,
  calculated_tens_including_x integer, calculated_x_count integer, calculated_total numeric,
  unique (card_id, stage_index)
);

create table if not exists public.quiver_event_source_details (
  event_key text primary key references public.quiver_events(event_key),
  source_shoot_type text check (source_shoot_type in ('league','non_league','mixed')),  -- from Archer's Diary
  shoot_type text check (shoot_type in ('league','non_league','mixed')),                -- what Quiver uses; Data Mage editable
  shoot_type_source text,                    -- 'results headings', 'register title' or 'Data Mage'
  source_event_titles jsonb not null default '[]'::jsonb,
  competition_divisions jsonb not null default '[]'::jsonb,   -- e.g. ["DIV 1","DIV 2"]
  session_headings jsonb not null default '[]'::jsonb,
  results_url text,
  updater_version text,
  updated_at timestamptz not null default now()
);
comment on table public.quiver_event_source_details is
  'Per-event Archer''s Diary facts. shoot_type is Data Mage editable; the source updater keeps a value that differs from source_shoot_type.';

-- A shoot_type that differs from what the source says was set by hand: label it.
create or replace function public.quiver_event_source_details_label() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
  new.updated_at := now();
  if new.shoot_type is not null and new.shoot_type is distinct from new.source_shoot_type
     and (tg_op = 'INSERT' or new.shoot_type is distinct from old.shoot_type) then
    new.shoot_type_source := 'Data Mage';
  end if;
  return new;
end;$$;
drop trigger if exists quiver_event_source_details_label on public.quiver_event_source_details;
create trigger quiver_event_source_details_label before insert or update on public.quiver_event_source_details
  for each row execute function public.quiver_event_source_details_label();

create or replace view public.quiver_end_targets with (security_invoker = true) as
select e.end_id, e.card_id, e.target as target_face_raw,
  nullif(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(e.target,''), '\(.*?\)', '', 'g'), '\d+(\.\d+)?\s*cm', '', 'i'), 'no\s*x', '', 'i')), '') as target_type,
  (substring(e.target from '(\d+(?:\.\d+)?)\s*cm'))::numeric as target_face_cm,
  coalesce(substring(e.target from '\(([^)]+)\)'), substring(e.target from '(?i)(no\s*x)')) as target_face_variant
from public.quiver_ends e;
comment on view public.quiver_end_targets is 'Target type, face size and variant split out of quiver_ends.target (unchanged).';
revoke all on public.quiver_end_targets from public, anon;
grant select on public.quiver_end_targets to authenticated;

do $$declare t text;begin
 foreach t in array array['quiver_result_source_details','quiver_scorecard_stages','quiver_event_source_details'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public, anon',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('drop policy if exists quiver_public_read on public.%I',t);
  execute format('create policy quiver_source_mage_read on public.%I for select to authenticated using (public.quiver_has_role(''data_mage''))',t);
  execute format('drop policy if exists quiver_require_reviewed_insert on public.%I',t);
  execute format('create policy quiver_require_reviewed_insert on public.%I as restrictive for insert to authenticated with check (false)',t);
  execute format('drop policy if exists quiver_require_reviewed_update on public.%I',t);
  execute format('create policy quiver_require_reviewed_update on public.%I as restrictive for update to authenticated using (false) with check (false)',t);
  execute format('drop policy if exists quiver_require_reviewed_delete on public.%I',t);
  execute format('create policy quiver_require_reviewed_delete on public.%I as restrictive for delete to authenticated using (false)',t);
 end loop;
end;$$;

-- Make the tables editable through the reviewed workflow, keeping every existing key.
alter function public.quiver_admin_table_key(text) rename to quiver_admin_table_key_v2;
create function public.quiver_admin_table_key(p_table text) returns text
language sql immutable set search_path=pg_catalog,public as $$
 select coalesce(public.quiver_admin_table_key_v2(p_table), case p_table
   when 'quiver_upcoming_registrations' then 'registration_id'
   when 'quiver_result_source_details' then 'result_id'
   when 'quiver_scorecard_stages' then 'stage_id'
   when 'quiver_event_source_details' then 'event_key' end);
$$;
revoke all on function public.quiver_admin_table_key(text) from public;
revoke all on function public.quiver_admin_table_key_v2(text) from public;
