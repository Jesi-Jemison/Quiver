#!/usr/bin/env node
// Read-only production acceptance. Output contains counts, never private rows.
import { collectPages } from './export-quiver.mjs';
import { SHEETS } from './export/format.mjs';

const email = process.env.QUIVER_BOT_EMAIL;
const password = process.env.QUIVER_BOT_PASSWORD;
if (!email || !password) throw Error('Dedicated automation account is not configured.');
const configResponse = await fetch('https://swfa.jesicat.online/api/config', { signal: AbortSignal.timeout(30000) });
if (!configResponse.ok) throw Error(`Public configuration HTTP ${configResponse.status}`);
const { supabaseUrl: url, supabaseAnonKey: key } = await configResponse.json();
if (!url || !key || !/^https:\/\/rvflotbyhkxymmvyhpgo\.supabase\.co\/?$/.test(url)) throw Error('Unexpected Quiver database.');
const base = url.replace(/\/$/, '');
const auth = await fetch(`${base}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: key, 'content-type': 'application/json' },
  body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(30000)
});
const session = await auth.json().catch(() => null);
if (!auth.ok || !session?.access_token) throw Error(`Automation sign-in HTTP ${auth.status}`);
const request = async (name, body, token = session.access_token) => {
  const response = await fetch(`${base}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000)
  });
  if (!response.ok) throw Error(`${name}: HTTP ${response.status}`);
  return response.json();
};
if (await request('quiver_current_role', {}) !== 'data_mage') throw Error('Automation account is not Data Mage.');
const anon = await fetch(`${base}/rest/v1/rpc/quiver_staff_export_page`, {
  method: 'POST', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
  body: JSON.stringify({ p_kind: 'events' }), signal: AbortSignal.timeout(30000)
});
if (anon.ok) throw Error('Anonymous staff export was unexpectedly allowed.');
const counts = {};
for (const [kind] of SHEETS) {
  const rows = await collectPages(kind, args => request('quiver_staff_export_page', args));
  counts[kind] = rows.length;
  if (kind === 'events' && rows.length > 250) {
    const second = await request('quiver_staff_export_page', { p_kind: kind, p_offset: 250 });
    if (!second.rows.length || second.total !== rows.length) throw Error('Second event page differs from full export.');
  }
}
console.log(JSON.stringify({ anonymous_denied: true, counts }));

