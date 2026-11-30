#!/usr/bin/env node
// Applies a proposal saved by check_source_updates.mjs through Quiver's reviewed
// Data Mage workflow. Dry run by default: it only lists what would change.
//
//   node scripts/apply_source_updates.mjs .private-data/source-updates/latest-upcoming.json
//   node scripts/apply_source_updates.mjs PROPOSAL.json --apply
//
// --apply needs SUPABASE_URL, SUPABASE_ANON_KEY and a signed-in Data Mage's
// QUIVER_MAGE_ACCESS_TOKEN (the same as scripts/recalculate.mjs). Never a service-role key.
// You review the list, then type the exact confirmation it shows. Each row is still
// prepared, reviewed and committed individually by the database, and audited.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { applyOperations, buildOperations } from './source/apply.mjs';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const apply = args.includes('--apply');
if (!file) { console.error('Usage: node scripts/apply_source_updates.mjs PROPOSAL.json [--apply]'); process.exit(2); }

const proposal = JSON.parse(await readFile(file, 'utf8'));
const ops = buildOperations(proposal);
const byKind = {};
for (const op of ops) byKind[`${op.table} (${op.kind})`] = (byKind[`${op.table} (${op.kind})`] ?? 0) + 1;
console.log(`Proposal: ${proposal.kind} · planned ${proposal.today} · ${ops.length} row changes`);
for (const [k, n] of Object.entries(byKind)) console.log(`  ${String(n).padStart(4)}  ${k}`);
const notices = ops.filter(o => o.kind === 'data_quality').length;
const heldRows = (proposal.changes ?? []).filter(c => c.action === 'hold_ambiguous_archer').length;
if (notices) console.log(`Data-quality notices for Data Mages (Data coverage page): ${notices}. New archers go in as provisional members; check each notice.`);
if (heldRows) console.log(`Held: ${heldRows} result(s) whose name matches more than one member. Pick the member in Data Mage, then check again.`);
if (!ops.length) { console.log('Nothing to apply.'); process.exit(0); }
if (!apply) { console.log('\nDry run only. Add --apply to write these through the reviewed workflow.'); process.exit(0); }

const [url, key, token] = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'QUIVER_MAGE_ACCESS_TOKEN'].map(k => process.env[k]);
if (!url || !key || !token) throw new Error('Set SUPABASE_URL, SUPABASE_ANON_KEY and QUIVER_MAGE_ACCESS_TOKEN locally.');
async function rpc(name, payload) {
  const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload)
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${name}: ${body?.message ?? `HTTP ${response.status}`}`);
  return body;
}

const phrase = `APPLY ${ops.length} CHANGES`;
const input = createInterface({ input: process.stdin, output: process.stdout });
const answer = await input.question(`\nReview the proposal file, then type ${phrase} to continue: `);
input.close();
if (answer !== phrase) { console.log('Cancelled. Nothing was written.'); process.exit(1); }

let outcome;
try {
  outcome = await applyOperations(ops, rpc, { onProgress: (n, total) => process.stdout.write(`\r  committed ${n}/${total}`) });
} catch (error) {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
}
console.log('');
const log = join(dirname(file), `applied-${Date.now()}.json`);
await mkdir(dirname(log), { recursive: true });
await writeFile(log, JSON.stringify({ proposal: file, ...outcome }, null, 2) + '\n', { mode: 0o600 });
if (outcome) {
  console.log(`Committed ${outcome.done.length}, already present ${outcome.skipped.length}.`);
  if (outcome.stopped) { console.log(`Stopped at ${outcome.stopped.table} ${outcome.stopped.key}: ${outcome.stopped.reason}`); process.exitCode = 1; }
  else console.log('Done. Run node scripts/recalculate.mjs to refresh derived summaries.');
}
console.log(`Log (private): ${log}`);
