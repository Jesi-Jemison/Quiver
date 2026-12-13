-- Phase 3 of the pipeline rebuild: the `quiver` schema (events, rounds, entries with a dated lifecycle,
-- scorecards, members and aliases, parse records, run log and review queue). It sits beside the existing
-- public.quiver_* tables, is not exposed through the API, and is readable only by Data Mage. Nothing the website
-- reads changes. quiver.migrate_from_public() fills it from what is already stored; quiver.reconcile() proves the counts.
create schema if not exists quiver;
revoke all on schema quiver from public, anon;
grant usage on schema quiver to authenticated;

create table quiver.events (
  event_id uuid primary key default gen_random_uuid(),
  source_event_id text unique,
  event_key text unique not null,
  event_date date not null,
  title text not null,
  event_type text not null default 'unknown' check (event_type in ('league','fun','working_bee','practice','notice','competition','unknown')),
  source_shoot_type text,
  results_url text
);
create table quiver.event_rounds (
  round_id uuid primary key default gen_random_uuid(),
  event_id uuid not null references quiver.events on delete cascade,
  round_label text not null,
  table_order integer not null default 0,
  layout_signature text,
  unique (event_id, round_label, table_order)
);
create table quiver.members (
  member_number text primary key,
  name text not null,
  original_name text,
  activity_status text,
  first_attended date,
  last_attended date
);
create table quiver.member_aliases (
  alias_id uuid primary key default gen_random_uuid(),
  alias_name text not null,
  member_number text not null references quiver.members,
  status text not null default 'unconfirmed' check (status in ('unconfirmed','confirmed','rejected')),
  evidence text not null default 'legacy migration',
  unique (alias_name, member_number)
);
create table quiver.entries (
  entry_id uuid primary key default gen_random_uuid(),
  round_id uuid not null references quiver.event_rounds on delete cascade,
  entry_key text not null,
  source_aid text,
  legacy_result_id text unique,
  archer_name text not null,
  member_number text references quiver.members,
  class_name text,
  division text,
  gender text,
  match_method text not null default 'legacy',
  current_state text not null check (current_state in ('entered','scored','zero_after_event','corrected','withdrawn')),
  unique (round_id, entry_key)
);
create index on quiver.entries (member_number);
create table quiver.entry_states (
  state_id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references quiver.entries on delete cascade,
  state text not null check (state in ('entered','scored','zero_after_event','corrected','withdrawn')),
  observed_on date not null,
  capture_id uuid references public.quiver_captures,
  total numeric,
  average numeric,
  rating text,
  classification text,
  source_cells jsonb,
  unique (entry_id, state, observed_on)
);
create table quiver.scorecards (
  card_id text primary key,
  entry_id uuid references quiver.entries on delete set null,
  event_key text not null,
  member_number text,
  event_date date not null,
  scorecard_url text,
  reported_end_count integer,
  verified_end_count integer,
  ends_needing_review integer
);
create table quiver.scorecard_stages (
  stage_id text primary key,
  card_id text not null references quiver.scorecards on delete cascade,
  stage_index integer not null,
  round_name text,
  distance_m numeric,
  target_type text,
  target_face_cm numeric,
  arrows_per_end integer,
  end_count integer,
  source_total numeric,
  calculated_total numeric
);
create table quiver.scorecard_ends (
  end_id text primary key,
  card_id text not null references quiver.scorecards on delete cascade,
  end_number integer not null,
  distance text,
  arrows text[] not null,
  end_score numeric,
  verification text
);
create table quiver.capture_parses (
  parse_id uuid primary key default gen_random_uuid(),
  capture_id uuid not null references public.quiver_captures,
  parser_version text not null,
  status text not null check (status in ('ok','refused','shell')),
  layout_signatures text[],
  summary jsonb not null default '{}',
  parsed_at timestamptz not null default now(),
  unique (capture_id, parser_version)
);
create table quiver.runs (
  run_id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('routine','event','backfill','migration')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running','ok','failed')),
  summary jsonb not null default '{}'
);
create table quiver.review_items (
  item_id uuid primary key default gen_random_uuid(),
  run_id uuid references quiver.runs,
  kind text not null,
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  event_id uuid references quiver.events,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users,
  resolved_at timestamptz
);

do $$ declare t text; begin
  foreach t in array array['events','event_rounds','members','member_aliases','entries','entry_states','scorecards','scorecard_stages','scorecard_ends','capture_parses','runs','review_items'] loop
    execute format('alter table quiver.%I enable row level security', t);
    execute format('revoke all on quiver.%I from public, anon, authenticated', t);
    execute format('grant select on quiver.%I to authenticated', t);
    execute format('create policy mage_read on quiver.%I for select to authenticated using (public.quiver_has_role(''data_mage''))', t);
  end loop;
end $$;

-- Fills the new tables from the existing public.quiver_* data. Idempotent: re-running adds nothing new.
create or replace function quiver.migrate_from_public() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, quiver as $$
declare n_events int; n_rounds int; n_members int; n_entries int; n_states int;
begin
  insert into quiver.members (member_number, name, original_name, activity_status, first_attended, last_attended)
  select m.member_number::text, m.name, m.original_name, m.activity_status, m.first_attended, m.last_attended from public.quiver_members m
  on conflict (member_number) do nothing;
  get diagnostics n_members = row_count;
  insert into quiver.member_aliases (alias_name, member_number)
  select distinct lower(btrim(x.alias)), m.member_number::text from public.quiver_members m, lateral (values (m.name), (m.original_name)) x(alias)
  where nullif(btrim(x.alias), '') is not null on conflict do nothing;

  insert into quiver.events (source_event_id, event_key, event_date, title, event_type, source_shoot_type, results_url)
  select e.event_id, e.event_key, e.event_date, e.event_name, case d.shoot_type when 'league' then 'league' else 'unknown' end, d.source_shoot_type, e.results_url
  from public.quiver_events e left join public.quiver_event_source_details d using (event_key)
  on conflict (event_key) do nothing;
  get diagnostics n_events = row_count;

  insert into quiver.event_rounds (event_id, round_label, table_order)
  select ev.event_id, coalesce(r.round_name, 'Unlabelled'), coalesce(min(sd.source_table_index), 0)
  from public.quiver_results r join quiver.events ev on ev.event_key = r.event_key
  left join public.quiver_result_source_details sd on sd.result_id = r.result_id
  group by ev.event_id, coalesce(r.round_name, 'Unlabelled')
  on conflict do nothing;
  get diagnostics n_rounds = row_count;

  insert into quiver.entries (round_id, entry_key, source_aid, legacy_result_id, archer_name, member_number, class_name, division, gender, current_state)
  select rd.round_id, 'legacy:' || r.result_id, substring(r.scorecard_url from 'aid=([0-9]+)'), r.result_id, r.member_name, r.member_number::text, r.class_name, r.division, r.gender,
    case when coalesce(r.score, 0) > 0 then 'scored' when r.event_date <= current_date - 3 then 'zero_after_event' else 'entered' end
  from public.quiver_results r join quiver.events ev on ev.event_key = r.event_key
  join quiver.event_rounds rd on rd.event_id = ev.event_id and rd.round_label = coalesce(r.round_name, 'Unlabelled')
  on conflict (legacy_result_id) do nothing;
  get diagnostics n_entries = row_count;

  insert into quiver.entry_states (entry_id, state, observed_on, total, average, rating, classification, source_cells)
  select en.entry_id, en.current_state, r.event_date, r.score, r.average, r.rating, r.classification, sd.source_cells
  from quiver.entries en join public.quiver_results r on r.result_id = en.legacy_result_id
  left join public.quiver_result_source_details sd on sd.result_id = r.result_id
  on conflict do nothing;
  get diagnostics n_states = row_count;
  return jsonb_build_object('members', n_members, 'events', n_events, 'rounds', n_rounds, 'entries', n_entries, 'entry_states', n_states);
end $$;

create or replace function quiver.migrate_cards_from_public() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, quiver as $$
declare n_cards int; n_stages int; n_ends int;
begin
  insert into quiver.scorecards (card_id, entry_id, event_key, member_number, event_date, scorecard_url, reported_end_count, verified_end_count, ends_needing_review)
  select c.card_id, (select en.entry_id from quiver.entries en join quiver.event_rounds rd using (round_id) join quiver.events ev using (event_id)
      where ev.event_key = c.event_key and en.member_number = c.member_number::text and en.source_aid = substring(c.scorecard_url from 'aid=([0-9]+)') limit 1),
    c.event_key, c.member_number::text, c.event_date, c.scorecard_url, c.reported_end_count, c.verified_end_count, c.ends_needing_review
  from public.quiver_scorecards c on conflict (card_id) do nothing;
  get diagnostics n_cards = row_count;
  insert into quiver.scorecard_stages (stage_id, card_id, stage_index, round_name, distance_m, target_type, target_face_cm, arrows_per_end, end_count, source_total, calculated_total)
  select s.stage_id, s.card_id, s.stage_index, s.round_name, s.distance_m, s.target_type, s.target_face_cm, s.arrows_per_end, s.end_count, s.source_total, s.calculated_total
  from public.quiver_scorecard_stages s where exists (select 1 from quiver.scorecards c where c.card_id = s.card_id) on conflict (stage_id) do nothing;
  get diagnostics n_stages = row_count;
  insert into quiver.scorecard_ends (end_id, card_id, end_number, distance, arrows, end_score, verification)
  select e.end_id, e.card_id, e.end_number, e.distance, array[e.arrow_1, e.arrow_2, e.arrow_3, e.arrow_4, e.arrow_5, e.arrow_6], e.end_score, e.verification
  from public.quiver_ends e where exists (select 1 from quiver.scorecards c where c.card_id = e.card_id) on conflict (end_id) do nothing;
  get diagnostics n_ends = row_count;
  return jsonb_build_object('scorecards', n_cards, 'stages', n_stages, 'ends', n_ends);
end $$;

-- Per-year counts old vs new. Every difference must be zero or explained before the website is switched.
create or replace function quiver.reconcile() returns table (year integer, measure text, old_count bigint, new_count bigint, difference bigint)
language sql stable security definer set search_path = pg_catalog, public, quiver as $$
  with old_side as (
    select extract(year from event_date)::int y, 'events' m, count(*) c from public.quiver_events group by 1
    union all select extract(year from event_date)::int, 'entries', count(*) from public.quiver_results group by 1
    union all select extract(year from event_date)::int, 'scorecards', count(*) from public.quiver_scorecards group by 1
    union all select extract(year from c.event_date)::int, 'ends', count(*) from public.quiver_ends e join public.quiver_scorecards c using (card_id) group by 1
    union all select extract(year from c.event_date)::int, 'arrows', count(*) filter (where a is not null and a <> '') from public.quiver_ends e join public.quiver_scorecards c using (card_id), lateral unnest(array[e.arrow_1, e.arrow_2, e.arrow_3, e.arrow_4, e.arrow_5, e.arrow_6]) a group by 1
  ), new_side as (
    select extract(year from event_date)::int y, 'events' m, count(*) c from quiver.events group by 1
    union all select extract(year from ev.event_date)::int, 'entries', count(*) from quiver.entries en join quiver.event_rounds rd using (round_id) join quiver.events ev using (event_id) group by 1
    union all select extract(year from event_date)::int, 'scorecards', count(*) from quiver.scorecards group by 1
    union all select extract(year from c.event_date)::int, 'ends', count(*) from quiver.scorecard_ends e join quiver.scorecards c using (card_id) group by 1
    union all select extract(year from c.event_date)::int, 'arrows', count(*) filter (where a is not null and a <> '') from quiver.scorecard_ends e join quiver.scorecards c using (card_id), lateral unnest(e.arrows) a group by 1
  )
  select coalesce(o.y, n.y), coalesce(o.m, n.m), coalesce(o.c, 0), coalesce(n.c, 0), coalesce(n.c, 0) - coalesce(o.c, 0)
  from old_side o full join new_side n on o.y = n.y and o.m = n.m order by 1, 2;
$$;
revoke all on function quiver.migrate_from_public(), quiver.migrate_cards_from_public(), quiver.reconcile() from public, anon, authenticated;
