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

const { values } = parseArgs({ options: { events: { type: 'string' }, cards: { type: 'string', default: '0' }, recent: {type:'string'} } });
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are required.');
const config = await (await fetch('https://swfa.jesicat.online/api/config')).json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { supabaseUrl: url, supabaseAnonKey: anonKey } = config;
const rpc = await signIn({ url, anonKey, email, password });
const headers = extra => ({ apikey: anonKey, authorization: `Bearer ${rpc.token}`, ...extra });

async function keep(kind, pageUrl, html, eventId) {
  const bytes = Buffer.from(html, 'utf8'), digest = sha256(bytes), path = `${kind}/${digest}.html`;
  const up = await fetch(`${url}/storage/v1/object/quiver-captures/${path}`, { method: 'POST', headers: headers({ 'content-type': 'text/html; charset=utf-8', 'x-upsert': 'false' }), body: bytes });
  if (!up.ok) { const problem=await up.json().catch(()=>({})); if(up.status!==409 && String(problem.statusCode)!=='409')throw new Error(`Storage upload failed (${up.status}).`); }
  const row = await fetch(`${url}/rest/v1/quiver_captures?on_conflict=url,sha256`, { method: 'POST', headers: headers({ 'content-type': 'application/json', prefer: 'resolution=ignore-duplicates,return=representation' }),
    body: JSON.stringify({ url: pageUrl, kind, sha256: digest, byte_size: bytes.length, storage_path: path, source_event_id: eventId ?? null }) });
  if (!row.ok) throw new Error(`Index insert failed (${row.status}).`);
  let saved=await row.json();
  if (!saved.length) {
    const existing=await fetch(`${url}/rest/v1/quiver_captures?select=capture_id&url=eq.${encodeURIComponent(pageUrl)}&sha256=eq.${digest}`,{headers:headers({})});
    if(!existing.ok)throw Error('Capture lookup failed');saved=await existing.json();
  }
  if(saved.length!==1)throw Error('Capture identity is ambiguous');
  await rpc('quiver_note_capture_fetch',{p_capture:saved[0].capture_id});
  return digest;
}

const session = new Session();
const cardLimit = Number(values.cards);
if(!Number.isInteger(cardLimit)||cardLimit<0||cardLimit>100)throw Error('cards must be 0-100');
let eventIds=(values.events??'').split(',').map(x=>x.trim()).filter(Boolean);
if(values.recent){
 const recent=Number(values.recent);if(!Number.isInteger(recent)||recent<1||recent>6)throw Error('recent must be 1-6');
 const r=await fetch(`${url}/rest/v1/quiver_events?select=event_id&order=event_date.desc&event_date=lte.${new Date().toLocaleDateString('en-CA',{timeZone:'Australia/Sydney'})}&limit=${recent}`,{headers:headers({})});
 if(!r.ok)throw Error('Recent event lookup failed');eventIds.push(...(await r.json()).map(e=>e.event_id));
}
eventIds=[...new Set(eventIds)];
if(!eventIds.length||eventIds.length>20)throw Error('Select 1-20 events');
let pages = 0, cards = 0;
for (const raw of eventIds) {
  const guid = eventGuid(raw);
  if (!guid) throw new Error('An event id is not valid; nothing further captured.');
  const pageUrl = `${HOST}/ViewResults.aspx?id=0${guid}`;
  const html = await fetchResultsPage(session, pageUrl);
  await keep('results', pageUrl, html, guid); pages++;
  const links = [...new Set([...html.matchAll(/href="([^"]*ViewScoresheet\.aspx[^"]*)"/gi)].map(m => new URL(m[1].replace(/&amp;/g, '&'), HOST).href))].filter(l => {const u=new URL(l);return u.protocol==='https:'&&u.hostname===new URL(HOST).hostname;});
  for (const link of links.slice(0, cardLimit)) { await keep('scorecard', link, await session.request(link), guid); cards++; }
}
console.log(`Captured ${pages} results pages and ${cards} scorecards into the private bucket.`);
