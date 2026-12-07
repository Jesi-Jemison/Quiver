// Runs one reviewed Data Mage change (prepare -> review -> commit) on a quiver_results row, as the automation account.
// Only the three verified summary fields can be set. Prints the before/after row fields, never names.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
const { values } = parseArgs({ options: { result: { type: 'string' }, arrows: { type: 'string' }, points: { type: 'string' }, ends: { type: 'string' }, apply: { type: 'boolean', default: false } } });
const { result, arrows, points, ends } = values;
if (!/^[0-9a-f]{24}$/.test(result ?? '') || ![arrows, points, ends].every(v => /^\d+(\.\d+)?$/.test(v ?? ''))) throw new Error('Needs --result (24 hex), --arrows, --points, --ends as numbers.');
const response = await fetch('https://swfa.jesicat.online/api/config');
const config = await response.json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are needed.');
const rpc = await signIn({ url: config.supabaseUrl, anonKey: config.supabaseAnonKey, email, password });
const row = { result_id: result, verified_arrows: Number(arrows), verified_arrow_points: Number(points), verified_ends: Number(ends) };
const prep = await rpc('quiver_prepare_admin_change', { p_table: 'quiver_results', p_operation: 'save', p_key: result, p_row: row });
const pick = r => r && Object.fromEntries(['verified_arrows', 'verified_arrow_points', 'verified_ends', 'score', 'round_name'].map(k => [k, r[k]]));
console.log(JSON.stringify({ before: pick(prep.before), after: row, blocked: prep.blocked, apply: values.apply }));
if (!values.apply) process.exit(0);
await rpc('quiver_review_admin_change', { p_request: prep.request_id });
console.log(JSON.stringify(await rpc('quiver_commit_admin_change', { p_request: prep.request_id, p_confirmation: prep.phrase }).then(r => ({ saved: r.saved, after: pick(r.row) }))));
