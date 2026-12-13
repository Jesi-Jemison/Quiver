#!/usr/bin/env node
// Turns private captures into anonymised test fixtures that are safe for the public repository:
// every known archer name becomes a stable pseudonym, hidden form state is dropped, and the run
// FAILS if any known name still appears. Layout, headers, scores and structure are kept as they are.
//
//   node scripts/make_fixtures.mjs --out tests/fixtures/archers-diary [--limit 40]
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { signIn } from './source/auth.mjs';

const { values } = parseArgs({ options: { out: { type: 'string' }, limit: { type: 'string', default: '60' } } });
if (!values.out) throw new Error('--out is required');
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are required.');
const config = await (await fetch('https://swfa.jesicat.online/api/config')).json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { supabaseUrl: url, supabaseAnonKey: anonKey } = config;
const rpc = await signIn({ url, anonKey, email, password });
const h = { apikey: anonKey, authorization: `Bearer ${rpc.token}` };
const rest = async path => { const r = await fetch(`${url}/rest/v1/${path}`, { headers: h }); if (!r.ok) throw new Error(`Read failed (${r.status})`); return r.json(); };
const page = async (table, cols) => { let all = [], from = 0; for (;;) { const r = await fetch(`${url}/rest/v1/${table}?select=${cols}`, { headers: { ...h, Range: `${from}-${from + 999}` } }); if (!r.ok) throw new Error(`Read failed (${r.status})`); const rows = await r.json(); all = all.concat(rows); if (rows.length < 1000) return all; from += 1000; } };

const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const names = new Set();
for (const m of await page('quiver_members', 'name,original_name')) { names.add(norm(m.name)); names.add(norm(m.original_name)); }
for (const r of await page('quiver_results', 'member_name')) names.add(norm(r.member_name));
names.delete('');
const list = [...names].filter(n => n.split(' ').length >= 2).sort((a, b) => b.length - a.length);
const pseudo = new Map(list.map((n, i) => [n.toLowerCase(), `Archer ${String(i + 1).padStart(3, '0')}`]));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = list.flatMap(n => {
  const parts = n.split(' '), last = parts.at(-1), first = parts.slice(0, -1).join(' ');
  const variants = [n, `${last}, ${first}`, `${last} ${first}`];
  return variants.map(v => ({ re: new RegExp(esc(v).replace(/ /g, '(?:\\s|&nbsp;)+'), 'gi'), to: pseudo.get(n.toLowerCase()) }));
});

function anonymise(html) {
  let out = html.replace(/(<input[^>]*name="__(?:VIEWSTATE|EVENTVALIDATION|VIEWSTATEGENERATOR|PREVIOUSPAGE)"[^>]*value=")[^"]*/gi, '$1')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, 'redacted@example.invalid')
    .replace(/\b(?:\+?61|0)[\d\s-]{8,12}\d\b/g, '0000 000 000');
  for (const { re, to } of patterns) out = out.replace(re, to);
  return out;
}
function leaks(text) {
  const plain = text.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  return list.filter(n => { const p = n.split(' '); return new RegExp(`${esc(p[0])}.{0,3}${esc(p.at(-1))}|${esc(p.at(-1))}.{0,3}${esc(p[0])}`, 'i').test(plain); }).length;
}

await mkdir(values.out, { recursive: true });
const caps = await rest(`quiver_captures?select=sha256,kind,storage_path&order=kind,fetched_at&limit=${Number(values.limit)}`);
let written = 0, failed = 0;
for (const c of caps) {
  const r = await fetch(`${url}/storage/v1/object/authenticated/quiver-captures/${c.storage_path}`, { headers: h });
  if (!r.ok) throw new Error(`Download failed (${r.status})`);
  const clean = anonymise(await r.text());
  const left = leaks(clean);
  if (left) { failed++; console.log(`Held back ${c.kind} ${c.sha256.slice(0, 8)}: ${left} possible name(s) remain.`); continue; }
  await writeFile(`${values.out}/${c.kind}-${createHash('sha256').update(c.sha256).digest('hex').slice(0, 10)}.html`, clean);
  written++;
}
console.log(`Wrote ${written} anonymised fixtures; held back ${failed}.`);
if (failed) process.exitCode = 1;
