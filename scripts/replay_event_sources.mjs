#!/usr/bin/env node
// Manual, hash-gated Data Mage replay. No private source rows are logged or uploaded.
import { createHash } from 'node:crypto';
import { aggregateEventSources } from './source/event-aggregation.mjs';
import { applyOperations, buildOperations } from './source/apply.mjs';

const email = process.env.QUIVER_BOT_EMAIL;
const password = process.env.QUIVER_BOT_PASSWORD;
const expected = process.env.EXPECTED_PROPOSAL_SHA256;
const apply = process.argv.includes('--apply');
if (!email || !password) throw Error('Dedicated Data Mage automation account is not configured.');
if (apply && !/^[a-f0-9]{64}$/.test(expected || '')) throw Error('Apply requires the reviewed 64-character proposal SHA256.');
const configResponse = await fetch('https://swfa.jesicat.online/api/config', { signal: AbortSignal.timeout(30000) });
if (!configResponse.ok) throw Error(`Public configuration unavailable: HTTP ${configResponse.status}`);
const config = await configResponse.json();
const url = config.supabaseUrl || config.supabase_url;
const key = config.supabaseAnonKey || config.supabase_anon_key;
if (!url || !key || !url.startsWith('https://rvflotbyhkxymmvyhpgo.supabase.co')) throw Error('Unexpected Quiver database configuration.');
const base = url.replace(/\/$/, '');
const auth = await fetch(`${base}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: key, 'content-type': 'application/json' },
  body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(30000)
});
const session = await auth.json().catch(() => null);
if (!auth.ok || !session?.access_token) throw Error(`Automation sign-in failed: HTTP ${auth.status}`);
const headers = { apikey: key, authorization: `Bearer ${session.access_token}` };
async function rpc(name, payload = {}) {
  const response = await fetch(`${base}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(30000)
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Error(`${name}: HTTP ${response.status} ${body?.message || ''}`);
  return body;
}
if (await rpc('quiver_current_role') !== 'data_mage') throw Error('Dedicated account is not a Data Mage.');
async function all(table, select, order) {
  const rows = [];
  for (let start = 0; ; start += 500) {
    const response = await fetch(`${base}/rest/v1/${table}?select=${select}&order=${order}`, {
      headers: { ...headers, Range: `${start}-${start + 499}`, 'Range-Unit': 'items' },
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw Error(`${table}: HTTP ${response.status}`);
    const page = await response.json();
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
const [events, results, details, eventSource] = await Promise.all([
  all('quiver_events', 'event_key,results_url', 'event_key'),
  all('quiver_results', 'result_id,event_key', 'result_id'),
  all('quiver_result_source_details', 'result_id,session_heading,source_shoot_type,session_event_title,competition_division,results_url', 'result_id'),
  all('quiver_event_source_details', '*', 'event_key')
]);
const proposal = aggregateEventSources({ events, results, details, eventSource }, { today: 'reviewed-replay' });
const digest = createHash('sha256').update(JSON.stringify(proposal.changes)).digest('hex');
const types = Object.fromEntries(['league', 'non_league', 'mixed', 'unknown'].map(type =>
  [type, proposal.coverage.filter(row => (row.source_shoot_type || 'unknown') === type).length]));
console.log(JSON.stringify({ proposal_sha256: digest, covered_events: proposal.coverage.length,
  changes: proposal.changes.length, orphan_details: proposal.orphanDetails.length,
  preserved_manual: proposal.coverage.filter(row => row.manual_override).length, types }));
if (!apply) process.exit(0);
if (digest !== expected) throw Error('Proposal changed since review. Run preview again.');
if (proposal.orphanDetails.length) throw Error('Orphan source details require review before apply.');
const operations = buildOperations(proposal);
if (operations.length !== proposal.changes.length || operations.some(op => op.table !== 'quiver_event_source_details'))
  throw Error('Unexpected operation in event-only replay.');
const outcome = await applyOperations(operations, rpc);
console.log(JSON.stringify({ committed: outcome.done.length, skipped: outcome.skipped.length, stopped: Boolean(outcome.stopped) }));
if (outcome.stopped || outcome.skipped.length) throw Error(`Reviewed replay did not apply every row after ${outcome.done.length} commits; regenerate and inspect the proposal.`);

