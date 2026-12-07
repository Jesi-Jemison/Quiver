// Clears "Unmatched scorecard" notices that are now stale: a stored result for the same member has the exact scorecard URL.
// Each removal goes through the reviewed Data Mage path (prepare, review, commit; audited with the full before row).
// Dry run unless --apply. Never prints names.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false } } });
const response = await fetch('https://swfa.jesicat.online/api/config');
if (!response.ok) throw new Error('Dashboard public configuration is unavailable');
const config = await response.json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are needed.');
const base = config.supabaseUrl, key = config.supabaseAnonKey;
const rpc = await signIn({ url: base, anonKey: key, email, password });
async function getAll(table, query) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${base}/rest/v1/${table}?${query}`, { headers: { apikey: key, Authorization: `Bearer ${rpc.token}`, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' } });
    if (!r.ok) throw new Error(`Reading ${table} failed: HTTP ${r.status}`);
    const page = await r.json(); rows.push(...page); if (page.length < 1000) return rows;
  }
}
const notices = await getAll('quiver_data_quality', 'select=issue_id,member_number,scorecard_url&issue=eq.Unmatched%20scorecard&order=issue_id');
const results = await getAll('quiver_results', 'select=member_number,scorecard_url&scorecard_url=not.is.null&order=result_id');
const seen = new Set(results.map(r => `${String(r.member_number).trim()}|${r.scorecard_url}`));
const stale = notices.filter(n => n.scorecard_url && seen.has(`${String(n.member_number).trim()}|${n.scorecard_url}`));
console.log(JSON.stringify({ notices: notices.length, stale: stale.length, apply: values.apply }));
if (!values.apply) process.exit(0);
let cleared = 0, blocked = 0;
for (const n of stale) {
  const prep = await rpc('quiver_prepare_admin_change', { p_table: 'quiver_data_quality', p_operation: 'delete', p_key: n.issue_id, p_row: null });
  if (prep.blocked) { blocked++; continue; }
  await rpc('quiver_review_admin_change', { p_request: prep.request_id });
  await rpc('quiver_commit_admin_change', { p_request: prep.request_id, p_confirmation: prep.phrase });
  cleared++;
}
console.log(JSON.stringify({ cleared, blocked }));
