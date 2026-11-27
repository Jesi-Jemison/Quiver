-- Quiver application roles foundation.
-- Additive and branch-only until the role and RLS plan is reviewed.
-- No initial Data Mage is assigned by this migration.
-- Existing legacy allowlist users retain organiser capability.

create table if not exists public.quiver_user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('member','organizer','data_mage')),
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id)
);

create table if not exists public.quiver_admin_audit (
  audit_id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  subject_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz not null default now()
);

alter table public.quiver_user_roles enable row level security;
alter table public.quiver_admin_audit enable row level security;
revoke all on public.quiver_user_roles, public.quiver_admin_audit from anon, authenticated;
grant select on public.quiver_user_roles, public.quiver_admin_audit to authenticated;

create or replace function public.quiver_current_role()
returns text language sql stable security definer
set search_path = public, auth
as $$
  select coalesce(
    (select case when r.account_status = 'suspended' then 'suspended' else r.role end
       from public.quiver_user_roles r where r.user_id = auth.uid()),
    case when exists(select 1 from public.quiver_admins a where a.user_id = auth.uid())
      then 'organizer' else 'member' end
  );
$$;

create or replace function public.quiver_has_role(minimum_role text)
returns boolean language sql stable security definer
set search_path = public, auth
as $$
  select case public.quiver_current_role()
    when 'data_mage' then minimum_role in ('member','organizer','data_mage')
    when 'organizer' then minimum_role in ('member','organizer')
    when 'member' then minimum_role = 'member'
    else false
  end;
$$;

create or replace function public.quiver_is_admin()
returns boolean language sql stable security definer
set search_path = public, auth
as $$
  select public.quiver_has_role('organizer');
$$;

revoke all on function public.quiver_current_role() from public, anon;
revoke all on function public.quiver_has_role(text) from public, anon;
revoke all on function public.quiver_is_admin() from public, anon;
grant execute on function public.quiver_current_role() to authenticated;
grant execute on function public.quiver_has_role(text) to authenticated;
grant execute on function public.quiver_is_admin() to authenticated;

drop policy if exists quiver_user_roles_self_read on public.quiver_user_roles;
create policy quiver_user_roles_self_read on public.quiver_user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.quiver_has_role('data_mage'));

drop policy if exists quiver_admin_audit_data_mage_read on public.quiver_admin_audit;
create policy quiver_admin_audit_data_mage_read on public.quiver_admin_audit
  for select to authenticated
  using (public.quiver_has_role('data_mage'));

-- Preserve current legacy organiser access while giving those accounts explicit roles.
insert into public.quiver_user_roles(user_id, role)
select a.user_id, 'organizer'
from public.quiver_admins a
on conflict (user_id) do nothing;

create or replace function public.quiver_assign_user_role(target_user_id uuid, new_role text)
returns void language plpgsql security definer
set search_path = public, auth
as $$
declare
  old_role text;
begin
  if auth.uid() is null or not public.quiver_has_role('data_mage') then
    raise exception 'Data Mage permission required' using errcode = '42501';
  end if;
  if new_role not in ('member','organizer','data_mage') then
    raise exception 'Unsupported Quiver role' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(748221);
  select role into old_role from public.quiver_user_roles where user_id = target_user_id for update;
  if old_role is null then
    raise exception 'Target user role record does not exist' using errcode = 'P0002';
  end if;
  if old_role = 'data_mage' and new_role <> 'data_mage'
     and (select count(*) from public.quiver_user_roles where role='data_mage' and account_status='active') <= 1 then
    raise exception 'The final active Data Mage cannot be demoted' using errcode = '23514';
  end if;
  update public.quiver_user_roles
    set role = new_role, assigned_at = now(), assigned_by = auth.uid()
    where user_id = target_user_id;
  insert into public.quiver_admin_audit(actor_user_id, subject_user_id, action, before_value, after_value)
  values(auth.uid(), target_user_id, 'role_changed', jsonb_build_object('role',old_role),
         jsonb_build_object('role',new_role));
end;
$$;

revoke all on function public.quiver_assign_user_role(uuid,text) from public, anon;
grant execute on function public.quiver_assign_user_role(uuid,text) to authenticated;

create or replace function public.quiver_assign_default_member_role()
returns trigger language plpgsql security definer
set search_path = public, auth
as $$
begin
  insert into public.quiver_user_roles(user_id, role, account_status)
  values(new.id, 'member', 'active')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists quiver_auth_user_default_role on auth.users;
create trigger quiver_auth_user_default_role
  after insert on auth.users
  for each row execute function public.quiver_assign_default_member_role();

insert into public.quiver_user_roles(user_id, role, account_status)
select u.id, 'member', 'active'
from auth.users u
on conflict (user_id) do nothing;
