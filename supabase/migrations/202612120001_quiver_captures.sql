-- Phase 1 of the pipeline rebuild: raw Archer's Diary pages are kept privately, indexed by checksum.
-- Pages hold real names, so they live in a private Data Mage-only bucket and never in the public repository.
create table if not exists public.quiver_captures (
  capture_id uuid primary key default gen_random_uuid(),
  url text not null,
  kind text not null check (kind in ('results','scorecard','awards','event_index','register','other')),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_size integer not null check (byte_size >= 0),
  storage_path text not null,
  source_event_id text,
  fetched_at timestamptz not null default now(),
  unique (url, sha256)
);
alter table public.quiver_captures enable row level security;
revoke all on public.quiver_captures from public, anon, authenticated;
grant select, insert on public.quiver_captures to authenticated;
drop policy if exists quiver_captures_mage_read on public.quiver_captures;
drop policy if exists quiver_captures_mage_insert on public.quiver_captures;
create policy quiver_captures_mage_read on public.quiver_captures for select to authenticated using (public.quiver_has_role('data_mage'));
create policy quiver_captures_mage_insert on public.quiver_captures for insert to authenticated with check (public.quiver_has_role('data_mage'));

do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('quiver-captures', 'quiver-captures', false) on conflict (id) do update set public = false;
    drop policy if exists quiver_captures_mage_read on storage.objects;
    drop policy if exists quiver_captures_mage_insert on storage.objects;
    create policy quiver_captures_mage_read on storage.objects for select to authenticated using (bucket_id = 'quiver-captures' and public.quiver_has_role('data_mage'));
    create policy quiver_captures_mage_insert on storage.objects for insert to authenticated with check (bucket_id = 'quiver-captures' and public.quiver_has_role('data_mage'));
  end if;
end $$;
