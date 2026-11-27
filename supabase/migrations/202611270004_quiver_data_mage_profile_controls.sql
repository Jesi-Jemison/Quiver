-- Quiver Data Mage controls, private Archer profile metadata, and avatar storage.
-- Branch-only until reviewed and applied through the normal migration rollout.

-- Profile metadata is private to its owner and Data Mage reviewers.
create table if not exists public.quiver_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  avatar_path text,
  updated_at timestamptz not null default now()
);
alter table public.quiver_profiles enable row level security;
revoke all on public.quiver_profiles from anon, authenticated;
grant select, insert, update on public.quiver_profiles to authenticated;

drop policy if exists quiver_profiles_owner_read on public.quiver_profiles;
create policy quiver_profiles_owner_read on public.quiver_profiles
  for select to authenticated
  using (user_id = auth.uid() or public.quiver_has_role('data_mage'));
drop policy if exists quiver_profiles_owner_write on public.quiver_profiles;
create policy quiver_profiles_owner_write on public.quiver_profiles
  for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists quiver_profiles_owner_update on public.quiver_profiles;
create policy quiver_profiles_owner_update on public.quiver_profiles
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create or replace function public.quiver_sync_profile_directory()
returns trigger language plpgsql security definer
set search_path = public, auth
as $$
begin
  insert into public.quiver_profiles(user_id, email, display_name)
  values(
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name')
  )
  on conflict (user_id) do update set
    email = excluded.email,
    display_name = coalesce(excluded.display_name, public.quiver_profiles.display_name),
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists quiver_auth_profile_directory on auth.users;
create trigger quiver_auth_profile_directory
  after insert or update of email, raw_user_meta_data on auth.users
  for each row execute function public.quiver_sync_profile_directory();

insert into public.quiver_profiles(user_id, email, display_name)
select id, email, coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name')
from auth.users
on conflict (user_id) do update set
  email = excluded.email,
  display_name = coalesce(excluded.display_name, public.quiver_profiles.display_name),
  updated_at = now();

-- Keep Archer claim review within the Data Mage role.
drop policy if exists quiver_user_archers_owner_read on public.quiver_user_archers;
create policy quiver_user_archers_owner_read on public.quiver_user_archers
  for select to authenticated
  using (user_id = auth.uid() or public.quiver_has_role('data_mage'));
drop policy if exists quiver_user_archers_admin_manage on public.quiver_user_archers;
drop policy if exists quiver_user_archers_data_mage_manage on public.quiver_user_archers;
create policy quiver_user_archers_data_mage_manage on public.quiver_user_archers
  for all to authenticated
  using (public.quiver_has_role('data_mage'))
  with check (public.quiver_has_role('data_mage'));

-- Only Data Mages can change milestone visibility and artwork.
drop policy if exists quiver_milestone_catalogue_admin_write on public.quiver_milestone_catalogue;
drop policy if exists quiver_milestone_catalogue_data_mage_write on public.quiver_milestone_catalogue;
create policy quiver_milestone_catalogue_data_mage_write on public.quiver_milestone_catalogue
  for all to authenticated
  using (public.quiver_has_role('data_mage'))
  with check (public.quiver_has_role('data_mage'));

-- Master list visibility starts enabled. Profile badges start disabled.
alter table public.quiver_milestone_catalogue
  alter column display_in_master set default true,
  alter column display_as_badge set default false;
update public.quiver_milestone_catalogue
set display_in_master = true,
    display_as_badge = false;

-- Private per-user avatar bucket. Objects are stored beneath the auth UUID.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values('quiver-avatars', 'quiver-avatars', false, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists quiver_avatar_owner_select on storage.objects;
create policy quiver_avatar_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'quiver-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists quiver_avatar_owner_insert on storage.objects;
create policy quiver_avatar_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'quiver-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists quiver_avatar_owner_update on storage.objects;
create policy quiver_avatar_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'quiver-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'quiver-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists quiver_avatar_owner_delete on storage.objects;
create policy quiver_avatar_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'quiver-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Publicly viewable milestone artwork, writable only by Data Mages.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values('quiver-milestone-art', 'quiver-milestone-art', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists quiver_milestone_art_public_read on storage.objects;
create policy quiver_milestone_art_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'quiver-milestone-art');
drop policy if exists quiver_milestone_art_data_mage_insert on storage.objects;
create policy quiver_milestone_art_data_mage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'quiver-milestone-art' and public.quiver_has_role('data_mage'));
drop policy if exists quiver_milestone_art_data_mage_update on storage.objects;
create policy quiver_milestone_art_data_mage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'quiver-milestone-art' and public.quiver_has_role('data_mage'))
  with check (bucket_id = 'quiver-milestone-art' and public.quiver_has_role('data_mage'));
drop policy if exists quiver_milestone_art_data_mage_delete on storage.objects;
create policy quiver_milestone_art_data_mage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'quiver-milestone-art' and public.quiver_has_role('data_mage'));

-- Claim review is audited and Data Mage-only.
create or replace function public.quiver_review_archer_claim(
  target_user_id uuid,
  approve boolean,
  note text default null
)
returns void language plpgsql security definer
set search_path = public, auth
as $$
declare
  claim public.quiver_user_archers%rowtype;
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then
    raise exception 'Data Mage permission required' using errcode = '42501';
  end if;
  select * into claim
  from public.quiver_user_archers
  where user_id = target_user_id
  for update;
  if not found then
    raise exception 'Archer profile request not found' using errcode = 'P0002';
  end if;
  if claim.claim_status <> 'pending' then
    raise exception 'Only pending requests can be reviewed' using errcode = '23514';
  end if;
  if approve and claim.member_number is null then
    raise exception 'A member record must be selected before approval' using errcode = '23514';
  end if;
  update public.quiver_user_archers
  set claim_status = case when approve then 'approved' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      review_note = nullif(left(coalesce(note,''),1000),'')
  where user_id = target_user_id;
  insert into public.quiver_admin_audit(actor_user_id, subject_user_id, action, before_value, after_value)
  values(
    auth.uid(), target_user_id, 'archer_claim_reviewed',
    jsonb_build_object('claim_status',claim.claim_status,'member_number',claim.member_number),
    jsonb_build_object('claim_status',case when approve then 'approved' else 'rejected' end,'member_number',claim.member_number,'review_note',nullif(left(coalesce(note,''),1000),''))
  );
end;
$$;
revoke all on function public.quiver_review_archer_claim(uuid,boolean,text) from public, anon;
grant execute on function public.quiver_review_archer_claim(uuid,boolean,text) to authenticated;
