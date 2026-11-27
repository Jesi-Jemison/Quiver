-- Add admin-controlled milestone visibility and an optional badge graphic URL.
-- Existing milestone records are preserved; current milestones default to visible.
alter table public.quiver_milestone_catalogue
  add column if not exists display_in_master boolean not null default true,
  add column if not exists display_as_badge boolean not null default true,
  add column if not exists badge_url text;

comment on column public.quiver_milestone_catalogue.display_in_master is
  'Whether this milestone appears in the public master milestones view.';
comment on column public.quiver_milestone_catalogue.display_as_badge is
  'Whether this milestone may appear as a badge on Archer profile and summary pages.';
comment on column public.quiver_milestone_catalogue.badge_url is
  'Optional public path to the approved milestone badge artwork.';
