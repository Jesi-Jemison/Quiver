-- The real register shows each entrant's flight and competition division
-- ("Flight: 1 - DIV 1 - Shire - Shire"), not just an OzBow value. Additive columns only.
alter table public.quiver_upcoming_registrations
  add column if not exists entry_detail text,
  add column if not exists flight integer,
  add column if not exists competition_division text;
