-- Preserve the original combined URL field while repairing its structured URL array.
alter table public.quiver_scorecard_stages add column source_scorecard_url text,add column source_stage_index integer,add column source_capture_sha256 text;
create function public.quiver_normalise_card_urls(p_card text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare c public.quiver_scorecards;urls text[];begin
 if auth.uid() is null or not public.quiver_has_role('data_mage') then raise exception 'Data Mage required' using errcode='42501';end if;
 select * into c from quiver_scorecards where card_id=p_card for update;if not found then raise exception 'Card not found';end if;
 select array_agg(url order by first_seen) into urls from(select btrim(u) url,min(n) first_seen from unnest(array_prepend(c.scorecard_url,c.scorecard_urls)) with ordinality raw(value,n) cross join lateral regexp_split_to_table(raw.value,'\s*\|\s*') u where btrim(u)<>'' group by btrim(u)) x;
 if urls is null or exists(select 1 from unnest(urls) u where u!~*'^https://(www\.)?archersdiary\.com/ViewScoresheet\.aspx\?') then raise exception 'Unsupported source URL';end if;
 if urls is distinct from c.scorecard_urls then
  update quiver_scorecards set scorecard_urls=urls where card_id=p_card;
  insert into quiver_admin_audit(actor_user_id,action,before_value,after_value) values(auth.uid(),'normalise_source_card_urls',to_jsonb(c),jsonb_build_object('card_id',p_card,'scorecard_urls',urls));
 end if;
 return to_jsonb(urls);
end $$;
revoke all on function public.quiver_normalise_card_urls(text) from public,anon;
grant execute on function public.quiver_normalise_card_urls(text) to authenticated;
