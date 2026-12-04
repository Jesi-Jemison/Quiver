-- Replace arrow-row expansion with per-end arithmetic to keep the reconciliation RPC under the authenticated statement timeout.
-- Output contract and reconciliation rules remain unchanged.

create or replace function public.quiver_reconciliation_rows()
returns table(
 member_number character,event_key text,round_name text,arrows bigint,points numeric,misses bigint,xs bigint,
 blanks bigint,unknown_marks bigint,unverified_ends bigint,summary_arrows bigint,summary_points numeric,
 official_score numeric,result_count bigint,card_count bigint,reconciled boolean
)
language sql stable set search_path=pg_catalog,public as $function$
 with result_groups as (
  select r.member_number,r.event_key,r.round_name,count(*) result_count,
   sum(r.verified_arrows)::bigint summary_arrows,sum(r.verified_arrow_points) summary_points,sum(r.score) official_score,
   count(distinct coalesce(r.division,'Unspecified')) bow_count
  from public.quiver_results r group by r.member_number,r.event_key,r.round_name
 ), expanded as (
  select c.member_number,c.event_key,e.round_name,count(distinct c.card_id) card_count,
   sum(
    case when e.verification='Verified' and upper(btrim(coalesce(e.arrow_1,''))) ~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(coalesce(e.arrow_2,''))) ~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(coalesce(e.arrow_3,''))) ~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(coalesce(e.arrow_4,''))) ~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(coalesce(e.arrow_5,''))) ~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(coalesce(e.arrow_6,''))) ~ '^(M|X|10|[0-9])$' then 1 else 0 end
   )::bigint arrows,
   coalesce(sum(case when e.verification='Verified' then
    case when upper(btrim(e.arrow_1))='X' then 10 when btrim(e.arrow_1) ~ '^(10|[0-9])$' then btrim(e.arrow_1)::numeric else 0 end+
    case when upper(btrim(e.arrow_2))='X' then 10 when btrim(e.arrow_2) ~ '^(10|[0-9])$' then btrim(e.arrow_2)::numeric else 0 end+
    case when upper(btrim(e.arrow_3))='X' then 10 when btrim(e.arrow_3) ~ '^(10|[0-9])$' then btrim(e.arrow_3)::numeric else 0 end+
    case when upper(btrim(e.arrow_4))='X' then 10 when btrim(e.arrow_4) ~ '^(10|[0-9])$' then btrim(e.arrow_4)::numeric else 0 end+
    case when upper(btrim(e.arrow_5))='X' then 10 when btrim(e.arrow_5) ~ '^(10|[0-9])$' then btrim(e.arrow_5)::numeric else 0 end+
    case when upper(btrim(e.arrow_6))='X' then 10 when btrim(e.arrow_6) ~ '^(10|[0-9])$' then btrim(e.arrow_6)::numeric else 0 end
   else 0 end),0) points,
   sum(
    case when e.verification='Verified' and upper(btrim(e.arrow_1))='M' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_2))='M' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_3))='M' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_4))='M' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_5))='M' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_6))='M' then 1 else 0 end
   )::bigint misses,
   sum(
    case when e.verification='Verified' and upper(btrim(e.arrow_1))='X' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_2))='X' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_3))='X' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_4))='X' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_5))='X' then 1 else 0 end+
    case when e.verification='Verified' and upper(btrim(e.arrow_6))='X' then 1 else 0 end
   )::bigint xs,
   sum(
    case when nullif(btrim(e.arrow_1),'') is null then 1 else 0 end+
    case when nullif(btrim(e.arrow_2),'') is null then 1 else 0 end+
    case when nullif(btrim(e.arrow_3),'') is null then 1 else 0 end+
    case when nullif(btrim(e.arrow_4),'') is null then 1 else 0 end+
    case when nullif(btrim(e.arrow_5),'') is null then 1 else 0 end+
    case when nullif(btrim(e.arrow_6),'') is null then 1 else 0 end
   )::bigint blanks,
   sum(
    case when nullif(btrim(e.arrow_1),'') is not null and upper(btrim(e.arrow_1)) !~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when nullif(btrim(e.arrow_2),'') is not null and upper(btrim(e.arrow_2)) !~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when nullif(btrim(e.arrow_3),'') is not null and upper(btrim(e.arrow_3)) !~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when nullif(btrim(e.arrow_4),'') is not null and upper(btrim(e.arrow_4)) !~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when nullif(btrim(e.arrow_5),'') is not null and upper(btrim(e.arrow_5)) !~ '^(M|X|10|[0-9])$' then 1 else 0 end+
    case when nullif(btrim(e.arrow_6),'') is not null and upper(btrim(e.arrow_6)) !~ '^(M|X|10|[0-9])$' then 1 else 0 end
   )::bigint unknown_marks,
   count(distinct e.end_id) filter(where e.verification is distinct from 'Verified')::bigint unverified_ends
  from public.quiver_ends e join public.quiver_scorecards c using(card_id)
  group by c.member_number,c.event_key,e.round_name
 )
 select coalesce(r.member_number,e.member_number),coalesce(r.event_key,e.event_key),coalesce(r.round_name,e.round_name),
  coalesce(e.arrows,0),coalesce(e.points,0),coalesce(e.misses,0),coalesce(e.xs,0),coalesce(e.blanks,0),
  coalesce(e.unknown_marks,0),coalesce(e.unverified_ends,0),coalesce(r.summary_arrows,0),coalesce(r.summary_points,0),
  r.official_score,coalesce(r.result_count,0),coalesce(e.card_count,0),
  coalesce(r.result_count=1 and r.bow_count=1 and e.card_count=1 and e.unknown_marks=0 and e.unverified_ends=0
   and e.arrows>0 and e.arrows=r.summary_arrows and e.points=r.summary_points and e.points=r.official_score,false)
 from result_groups r full join expanded e
  on e.member_number=r.member_number and e.event_key=r.event_key and e.round_name=r.round_name;
$function$;
