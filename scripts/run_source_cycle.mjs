#!/usr/bin/env node
// The scheduled job: check the register and the newest results, and (with --apply) write the
// additive changes through the reviewed Data Mage workflow. Names are never printed.
//
//   node scripts/run_source_cycle.mjs            # check only, writes nothing
//   node scripts/run_source_cycle.mjs --apply    # also write
//
// Needs SUPABASE_URL and SUPABASE_ANON_KEY (public) to read; --apply also needs
// QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD for a dedicated Data Mage account.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
import { runCycle } from './source/cycle.mjs';
import { Session } from './source/fetch.mjs';
import { sydneyToday } from './source/dates.mjs';
import { loadQuiver } from './source/quiver-data.mjs';

const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false }, quiver: { type: 'string' }, today: { type: 'string' }, backfill: { type: 'string' }, 'no-scorecards': { type: 'boolean', default: false }, 'claim-refresh': { type: 'boolean', default: false } } });
// Same public configuration the dashboard uses (scripts/check_hosted_source.mjs does the same).
let url = process.env.SUPABASE_URL, anonKey = process.env.SUPABASE_ANON_KEY;
if (!url || !anonKey) {
  const response = await fetch('https://swfa.jesicat.online/api/config');
  if (!response.ok) throw new Error('Dashboard public configuration is unavailable');
  const config = await response.json();
  if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
  url = config.supabaseUrl; anonKey = config.supabaseAnonKey;
}
let role;
try { role = JSON.parse(Buffer.from(anonKey.split('.')[1], 'base64url').toString()).role; } catch {}
if (role !== 'anon' && !anonKey.startsWith('sb_publishable_')) throw new Error('Only a public read-only API key is permitted');
// Staff "Refresh now" requests: pick one up (or stop quietly if there is none) and run with apply on.
let refreshId = null, claimRpc = null;
if (values['claim-refresh']) {
  const { QUIVER_BOT_EMAIL: e, QUIVER_BOT_PASSWORD: p } = process.env;
  if (!e || !p) throw new Error('--claim-refresh needs QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD.');
  claimRpc = await signIn({ url, anonKey, email: e, password: p });
  refreshId = await claimRpc('quiver_claim_source_refresh', {});
  if (!refreshId) { console.log('No refresh requested.'); process.exit(0); }
  values.apply = true;
  console.log('Refresh requested from the dashboard: running.');
}
// Members, results and scorecards are staff-only, so reading them needs the signed-in automation account (Data Mage).
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (values.apply && (!email || !password)) throw new Error('--apply needs QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD (a dedicated Data Mage account).');
if (!values.quiver && (!email || !password)) throw new Error('Reading Quiver data needs QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD (members, results and scorecards are staff-only), or pass --quiver FILE.');
let rpc = null;
if (email && password) rpc = await signIn({ url, anonKey, email, password });
const records = values.quiver ? JSON.parse(await readFile(values.quiver, 'utf8')) : await loadQuiver({ url, key: anonKey, token: rpc.token });
if (!values.apply) rpc = null;
let report;
try {
  report = await runCycle({ session: new Session(), records, today: values.today ?? sydneyToday(), rpc, apply: values.apply, scorecards: !values['no-scorecards'], backfill: (values.backfill ?? '').split(',').map(x => x.trim()).filter(Boolean), log: m => console.log(`  ${m}`) });
} catch (error) {
  if (refreshId) await claimRpc('quiver_finish_source_refresh', { p_request: refreshId, p_ok: false, p_summary: { error: String(error.message).slice(0, 200) } }).catch(() => {});
  throw error;
}
if (refreshId) await claimRpc('quiver_finish_source_refresh', { p_request: refreshId, p_ok: !report.stopped,
  p_summary: { planned: report.planned ?? null, written: report.written ?? null, held: report.held_for_review ?? null, stopped: report.stopped?.reason ?? null } });
// Newly written results start with zero verified arrows/points; fill them from their own verified scorecards.
// Audited, Data Mage only, and never fatal: the importer's own work is already done.
if (rpc && !report.stopped && (report.written ?? 0) > 0) {
  try { console.log(`Summaries: ${JSON.stringify(await rpc('quiver_fill_result_card_summaries', { p_apply: true }))}`); }
  catch (error) { console.error(`Summaries not filled (non-fatal): ${String(error.message).slice(0, 200)}`); }
}
console.log(JSON.stringify(report, null, 2));
if (report.stopped) { console.error(`Stopped: ${report.stopped.reason}`); process.exit(1); }
