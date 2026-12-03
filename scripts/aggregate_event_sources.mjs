#!/usr/bin/env node
// Read-only proposal. Apply separately with apply_source_updates.mjs.
import { mkdir, writeFile } from 'node:fs/promises';
import { aggregateEventSources } from './source/event-aggregation.mjs';

const [url, key, token] = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'QUIVER_MAGE_ACCESS_TOKEN'].map(k => process.env[k]);
if (!url || !key || !token) throw Error('Set SUPABASE_URL, SUPABASE_ANON_KEY and QUIVER_MAGE_ACCESS_TOKEN locally.');
const headers = { apikey: key, authorization: `Bearer ${token}` };
const roleResponse = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/quiver_current_role`, {
  method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000)
});
if (!roleResponse.ok || await roleResponse.json() !== 'data_mage') throw Error('Data Mage required');
async function all(table, select, order) {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${table}?select=${select}&order=${order}`, {
      headers: { ...headers, Range: `${offset}-${offset + 499}`, 'Range-Unit': 'items' }, signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw Error(`Reading ${table} failed: HTTP ${response.status}`);
    const page = await response.json(); rows.push(...page);
    if (page.length < 500) return rows;
  }
}
const [events, results, details, eventSource] = await Promise.all([
  all('quiver_events', 'event_key,results_url', 'event_key'),
  all('quiver_results', 'result_id,event_key', 'result_id'),
  all('quiver_result_source_details', 'result_id,session_heading,source_shoot_type,session_event_title,competition_division,results_url', 'result_id'),
  all('quiver_event_source_details', '*', 'event_key')
]);
const proposal = aggregateEventSources({ events, results, details, eventSource });
const root = '.private-data/event-source-aggregation';
await mkdir(root, { recursive: true });
const file = `${root}/proposal-${Date.now()}.json`;
await writeFile(file, JSON.stringify(proposal, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify({ applicable_events: proposal.coverage.length, changed_events: proposal.changes.length,
  unknown_events: proposal.coverage.filter(r => r.source_shoot_type === null).length, orphan_details: proposal.orphanDetails.length, proposal: file }));
