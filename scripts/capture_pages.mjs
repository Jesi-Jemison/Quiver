#!/usr/bin/env node
// Stage 2 of the rebuilt pipeline: fetch Archer's Diary pages politely and keep the raw bytes, by checksum,
// in the private quiver-captures bucket plus an index row. Nothing is parsed or interpreted here, and
// page contents are never printed (they hold names).
//
//   node scripts/capture_pages.mjs --events ID,ID [--cards 2]
//
// Needs QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD (a Data Mage account); the public address and key come from /api/config.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
import { Session, fetchResultsPage, HOST } from './source/fetch.mjs';
import { eventGuid, sha256 } from './source/hash.mjs';

const { values } = parseArgs({ options: { events: { type: 'string' }, cards: { type: 'string', default: '0' } } });
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are required.');
const config = await (await fetch('https://swfa.jesicat.online/api/config')).json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { supabaseUrl: url, supabaseAnonKey: anonKey } = config;
const rpc = await signIn({ url, anonKey, email, password });
const headers = extra => ({ apikey: anonKey, authorization: `Bearer ${rpc.token}`, ...extra });

async function keep(kind, pageUrl, html, eventId) {
  const bytes = Buffer.from(html, 'utf8'), digest = sha256(bytes), path = `${kind}/${digest}.html`;
  const up = await fetch(`${url}/storage/v1/object/quiver-captures/${path}`, { method: 'POST', headers: headers({ 'content-type': 'text/html; charset=utf-8', 'x-upsert': 'true' }), body: bytes });
  if (!up.ok) throw new Error(`Storage upload failed (${up.status}).`);
  const row = await fetch(`${url}/rest/v1/quiver_captures?on_conflict=url,sha256`, { method: 'POST', headers: headers({ 'content-type': 'application/json', prefer: 'resolution=ignore-duplicates,return=minimal' }),
    body: JSON.stringify({ url: pageUrl, kind, sha256: digest, byte_size: bytes.length, storage_path: path, source_event_id: eventId ?? null }) });
  if (!row.ok) throw new Error(`Index insert failed (${row.status}).`);
  return digest;
}

const session = new Session();
const cardLimit = Number(values.cards) || 0;
let pages = 0, cards = 0;
for (const raw of (values.events ?? '').split(',').map(x => x.trim()).filter(Boolean)) {
  const guid = eventGuid(raw);
  if (!guid) throw new Error('An event id is not valid; nothing further captured.');
  const pageUrl = `${HOST}/ViewResults.aspx?id=0${guid}`;
  const html = await fetchResultsPage(session, pageUrl);
  await keep('results', pageUrl, html, guid); pages++;
  const links = [...new Set([...html.matchAll(/href="([^"]*ViewScoresheet\.aspx[^"]*)"/gi)].map(m => new URL(m[1].replace(/&amp;/g, '&'), HOST).href))].filter(l => l.startsWith(HOST));
  for (const link of links.slice(0, cardLimit)) { await keep('scorecard', link, await session.request(link), guid); cards++; }
}
console.log(`Captured ${pages} results pages and ${cards} scorecards into the private bucket.`);
