-- Restore confirmed future source events. Source swfa tables are read only.
-- No registration, attendance, score or scorecard is inferred from a scheduled event.
insert into public.quiver_events(event_key,event_date,event_name,event_id,results_url)
select s.id,s.event_date,s.title,substring(s.results_url from '[?&]id=([^&]+)'),s.results_url
from swfa.events s
where s.event_date between date '2026-11-29' and date '2026-12-20'
  and s.title in ('SWFA League 42','SWFA League 43','SWFA 2026 Xmas Fun Shoot')
  and s.kind='shoot'
  and not exists(select 1 from public.quiver_events q where q.event_key=s.id
    or lower(q.results_url)=lower(s.results_url)
    or (q.event_date=s.event_date and lower(q.event_name)=lower(s.title)))
on conflict(event_key) do nothing;
