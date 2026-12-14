#!/usr/bin/env node
// Applies parsed results observations to the private quiver entry store using the lifecycle rules.
// Dry run by default (plans only, nothing written). Logs counts only: never names or cells.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
import { planTables, wireOp, summarise } from './source/entry-adapter.mjs';

const { values } = parseArgs({ options: { limit: { type: 'string', default: '20' }, apply: { type: 'boolean', default: false } } });
const limit = Number(values.limit);
if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw Error('limit must be 1-100');
const config = await (await fetch('https://swfa.jesicat.online/api/config')).json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw Error('Unexpected database');
const rpc = await signIn({ url: config.supabaseUrl, anonKey: config.supabaseAnonKey, email: process.env.QUIVER_BOT_EMAIL, password: process.env.QUIVER_BOT_PASSWORD });
const batch = await rpc('quiver_unapplied_results', { p_limit: limit });
const total = { observations: batch.length, mode: values.apply ? 'apply' : 'dry-run', inserts: 0, review: 0, newRounds: 0, written: 0, failed: 0 };
for (const item of batch) {
  try {
    const snapshot = await rpc('quiver_entry_snapshot', { p_event_key: item.event_key });
    const plans = planTables(snapshot, item.parsed, { eventDate: item.event_date, capturedOn: item.captured_on, shell: item.status === 'shell' });
    const s = summarise(plans);
    for (const [k, v] of Object.entries(s)) total[k] = (total[k] || 0) + v;
    if (!values.apply) continue;
    for (const p of plans) {
      await rpc('quiver_apply_entry_ops', { p_event_key: item.event_key, p_round_label: p.roundLabel, p_table_order: p.tableOrder, p_signature: p.signature,
        p_captured_on: item.captured_on, p_capture: item.capture_id, p_ops: p.ops.map(wireOp), p_review: p.review.map(r => ({ ...r, applied_capture: item.capture_id })) });
      total.written += p.ops.length;
    }
  } catch { total.failed++; }
}
console.log(JSON.stringify(total));
if (total.failed) process.exitCode = 1;
