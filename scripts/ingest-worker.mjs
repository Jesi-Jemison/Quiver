#!/usr/bin/env node
// One private review job per invocation. Configure a durable private working directory.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { collect, exportSnapshot, digest } from './source-pipeline.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
export async function runWorker({ url, key, directory = '.private-data/worker', fetcher = fetch }) {
  if (!url || !key || !url.startsWith('https://')) throw Error('Worker URL and server-only credential required');
  // Review pilot is deliberately unable to write against production.
  if (new URL(url).hostname === 'rvflotbyhkxymmvyhpgo.supabase.co') throw Error('Pilot worker requires a separate approved test database');
  const base = url.replace(/\/$/, ''), headers = { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' };
  async function rpc(name, body) {
    const r = await fetcher(base + '/rest/v1/rpc/' + name, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw Error('Worker database request failed (' + r.status + ')');
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  const job = await rpc('quiver_ingest_claim', {}); if (!job) return { state: 'idle-or-leased' };
  const observations = [], failures = [], start = Date.now(), scope = job.scope;
  try {
    let query = '?select=event_key,event_date,results_url,registered_count&order=event_date.desc&limit=1000';
    if (scope.mode === 'event') query += '&event_key=eq.' + encodeURIComponent(scope.event_key);
    if (scope.mode === 'range') query += '&event_date=gte.' + encodeURIComponent(scope.from) + '&event_date=lte.' + encodeURIComponent(scope.to);
    if (scope.mode === 'year') query += '&event_date=gte.' + scope.year + '-01-01&event_date=lte.' + scope.year + '-12-31';
    const res = await fetcher(base + '/rest/v1/quiver_events' + query, { headers, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw Error('Event catalogue unavailable');
    let events = await res.json();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    events = events.filter(e => e.event_date <= today);
    if (scope.mode === 'latest-three') events = events.slice(0, 3);
    if (scope.mode === 'incomplete') events = events.filter(e => !e.registered_count);
    const urls = [...new Set(events.map(e => e.results_url).filter(Boolean))], visited = new Set();
    for (let i = 0; i < urls.length && visited.size < 100 && Date.now() - start < 210000; i++) {
      const source = urls[i]; if (visited.has(source)) continue; visited.add(source);
      try {
        const snapshot = await collect(source, { fetcher, run_id: job.run_id });
        const folder = resolve(directory, job.run_id); await mkdir(folder, { recursive: true });
        await writeFile(resolve(folder, snapshot.content_hash + '.json'), JSON.stringify(snapshot), { mode: 0o600 });
        await exportSnapshot(snapshot, folder);
        observations.push({ source_key: digest(snapshot.source_url), grain: 'source_page', source_url: snapshot.source_url, content_hash: snapshot.content_hash,
          parser_version: snapshot.parser_version, collected_at: snapshot.collected_at, complete: snapshot.tables.length > 0,
          payload: { ...snapshot, body: undefined, status: 'captured-unmapped', archive_hash: snapshot.content_hash } });
        for (const link of snapshot.links) if (/\/(?:View)?Scorecard\.aspx\?/i.test(link.url) && !visited.has(link.url) && !urls.includes(link.url)) urls.push(link.url);
        // Sequential public requests. No browser or authentication bypass.
        if (i < urls.length - 1) await new Promise(resolve => setTimeout(resolve, 1000));
      } catch { failures.push({ source_key: digest(source), error_code: 'source_fetch_or_parse_review' }); }
    }
    const remaining = urls.filter(u => !visited.has(u));
    const status = failures.length || remaining.length || observations.some(o => !o.complete) ? 'partial' : observations.length ? 'successful' : 'failed';
    await rpc('quiver_ingest_finish', { p_run: job.run_id, p_lease: job.lease_token, p_status: status,
      p_report: { pages: observations.length, failures, remaining_urls: remaining, elapsed_ms: Date.now() - start, publication: 'private observations only', error_code: status === 'failed' ? 'no_source_pages' : null }, p_observations: observations });
    return { run_id: job.run_id, status, pages: observations.length, remaining: remaining.length };
  } catch {
    await rpc('quiver_ingest_finish', { p_run: job.run_id, p_lease: job.lease_token, p_status: 'failed', p_report: { error_code: 'worker_failed', publication: 'unchanged' }, p_observations: [] });
    return { run_id: job.run_id, status: 'failed' };
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) runWorker({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY, directory: process.env.QUIVER_PRIVATE_WORKER_DIR }).then(r => console.log(JSON.stringify(r))).catch(e => { console.error(e.message); process.exitCode = 1; });
