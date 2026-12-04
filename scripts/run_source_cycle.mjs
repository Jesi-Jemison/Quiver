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

const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false }, quiver: { type: 'string' }, today: { type: 'string' }, backfill: { type: 'string' } } });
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
const records = values.quiver ? JSON.parse(await readFile(values.quiver, 'utf8')) : await loadQuiver({ url, key: anonKey });
let rpc = null;
if (values.apply) {
  const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
  if (!email || !password) throw new Error('--apply needs QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD (a dedicated Data Mage account).');
  rpc = await signIn({ url, anonKey, email, password });
}
const report = await runCycle({ session: new Session(), records, today: values.today ?? sydneyToday(), rpc, apply: values.apply, backfill: (values.backfill ?? '').split(',').map(x => x.trim()).filter(Boolean), log: m => console.log(`  ${m}`) });
console.log(JSON.stringify(report, null, 2));
if (report.stopped) { console.error(`Stopped: ${report.stopped.reason}`); process.exit(1); }
