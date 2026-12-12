#!/usr/bin/env node
// Read-only source updater: fetches Archer's Diary pages for Shirewood Forest
// Archers, compares them with the public Quiver tables and saves a proposal.
// It never writes to Supabase. Applying a proposal is a separate, reviewed step.
//
//   node scripts/check_source_updates.mjs upcoming [--html FILE] [--quiver FILE] [--show-names]
//   node scripts/check_source_updates.mjs results --url RESULTS_URL [--quiver FILE] [--show-names]
//   node scripts/check_source_updates.mjs results --html FILE --event-id ID --date YYYY-MM-DD [--title T]
//   node scripts/check_source_updates.mjs latest [--quiver FILE] [--no-scorecards]   (finds the newest results itself)
//
// Needs Node 20+ and nothing else. SUPABASE_URL and SUPABASE_ANON_KEY (the public
// key the website uses) let it read current Quiver records; --quiver FILE reads a
// saved copy instead. Reports, captures and names stay in .private-data/ (ignored by Git).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CLUB, fetchResultsPage, fetchUpcoming, HOST, Session } from './source/fetch.mjs';
import { sydneyToday } from './source/dates.mjs';
import { sha256 } from './source/hash.mjs';
import { planResults, planUpcoming } from './source/plan.mjs';
import { loadQuiver } from './source/quiver-data.mjs';
import { parseResultsPage } from './source/results.mjs';
import { parseUpcomingEvents } from './source/upcoming.mjs';
import { checkLatest, fetchMissingCards } from './source/latest.mjs';

const PRIVATE = resolve(process.env.QUIVER_PRIVATE_DIR ?? '.private-data/source-updates');
const { positionals: [command], values } = parseArgs({
  allowPositionals: true,
  options: {
    html: { type: 'string' }, url: { type: 'string' }, quiver: { type: 'string' }, 'event-id': { type: 'string' },
    date: { type: 'string' }, title: { type: 'string' }, today: { type: 'string' }, 'show-names': { type: 'boolean', default: false },
    'refresh-stages': { type: 'boolean', default: false }, 'no-scorecards': { type: 'boolean', default: false }
  }
});
const today = values.today ?? sydneyToday();
const show = values['show-names'];
const who = name => (show ? name : '(name hidden)');

async function quiverRecords() {
  if (values.quiver) return JSON.parse(await readFile(values.quiver, 'utf8'));
  // Members, results and scorecards are staff-only: sign in as the automation account (QUIVER_BOT_EMAIL/PASSWORD) to read them.
  const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password, SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = process.env;
  if (!email || !password) throw new Error('Reading Quiver data needs QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD (members, results and scorecards are staff-only), or pass --quiver FILE.');
  const { signIn } = await import('./source/auth.mjs');
  const rpc = await signIn({ url, anonKey: key, email, password });
  return loadQuiver({ url, key, token: rpc.token });
}

async function save(name, data) {
  await mkdir(PRIVATE, { recursive: true, mode: 0o700 });
  const path = join(PRIVATE, name);
  await writeFile(path, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  return path;
}

async function readPrevious() {
  try { return JSON.parse(await readFile(join(PRIVATE, 'latest-upcoming.json'), 'utf8')); } catch { return null; }
}

function printReview(review) {
  console.log(`Needs review: ${review.length}`);
  for (const r of review) console.log(`  ${r.code}: ${show ? r.detail : r.detail.replace(/^[^—(]+/, '(name hidden) ')}`);
}

async function upcoming() {
  const session = new Session({ captureDir: join(PRIVATE, 'captures') });
  const html = values.html ? await readFile(values.html, 'utf8') : await fetchUpcoming(session);
  const parsed = parseUpcomingEvents(html);
  if (!values.html && parsed.selectedClub !== CLUB.club) {
    throw new Error(`The club filter did not apply (page shows "${parsed.selectedClub}"). Nothing was saved.`);
  }
  const plan = planUpcoming(parsed, await quiverRecords(), { today, previous: await readPrevious() });
  plan.source = { page: values.html ?? `${HOST}/UpcomingEvents.aspx`, sha256: sha256(html), requests: session.captures.length };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const path = await save(`upcoming-${stamp}.json`, plan);
  await save('latest-upcoming.json', plan);
  console.log(`Club: ${plan.selected_club ?? 'unknown'} · ${plan.events.length} upcoming listings · checked ${today}`);
  for (const e of plan.events) {
    const known = e.entrants.filter(x => x.match === 'known').length;
    console.log(`\n${e.date}  ${e.title}  [${e.kind}/${e.status}]`);
    console.log(`  Quiver event: ${e.quiver_event_key ? `${e.quiver_event_name} (matched by ${e.event_match})` : `none (${e.event_match})`}`);
    console.log(`  Registered: ${e.registered_listed} (${known} known members, ${e.registered_listed - known} new or unclear) · Quiver shows ${e.quiver_registered_count ?? '—'}`);
    for (const x of e.entrants) console.log(`    ${x.match === 'known' ? `#${x.member_number}` : x.match.padEnd(7)}  ${who(x.name)}`);
    if (e.since_last_check) console.log(`  Since last check: +${e.since_last_check.joined.length} joined, −${e.since_last_check.left.length} left`);
    for (const p of e.proposed) console.log(`  Proposed: ${p.action}${p.from !== undefined ? ` ${p.from} → ${p.to}` : p.count !== undefined ? ` (${p.count})` : p.row?.shoot_type ? ` (${p.row.shoot_type})` : ''}`);
  }
  console.log('');
  printReview(plan.review);
  console.log(`\nProposal saved (private): ${path}\nNothing was written to Quiver.`);
}

async function results() {
  let html;
  const url = values.url;
  const session = new Session({ captureDir: join(PRIVATE, 'captures') });
  if (values.html) html = await readFile(values.html, 'utf8');
  else if (url) html = await fetchResultsPage(session, url);
  else throw new Error('results needs --url or --html');
  const id = values['event-id'] ?? (url ? new URL(url).searchParams.get('id') : null);
  const parsed = parseResultsPage(html, { sourceUrl: url ?? HOST });
  const records = await quiverRecords();
  const listing = { sourceEventId: id, date: values.date ?? null, title: values.title ?? parsed.title, url };
  let plan = planResults(parsed, records, listing, { today, refreshStages: values['refresh-stages'] });
  // Fetch only the scoresheets Quiver doesn't already have, then plan again with them.
  const wanted = plan.changes.filter(c => c.action === 'scorecard_not_fetched').map(c => c.scorecard_url);
  if (wanted.length && url && !values['no-scorecards']) {
    plan = planResults(parsed, records, listing, { today, cards: await fetchMissingCards(session, plan, url), refreshStages: values['refresh-stages'] });
  }
  plan.source = { page: values.html ?? url, sha256: sha256(html), requests: session.captures.length, captures: session.captures };
  const path = await save(`results-${(id ?? 'unknown').slice(0, 9)}-${Date.now()}.json`, plan);
  printPlan(plan);
  console.log(`\nProposal saved (private): ${path}\nNothing was written to Quiver.`);
}

function printPlan(plan) {
  console.log(`${plan.title} (${plan.date ?? 'date unknown'}) → Quiver event ${plan.quiver_event_key ?? 'not found'} (${plan.event_match})`);
  console.log(`Status: ${plan.kind_status.kind}/${plan.kind_status.status} — ${plan.kind_status.reason}`);
  console.log(`Layouts: ${plan.layouts.join('; ') || 'none'}`);
  console.log(`Proposed: ${JSON.stringify(plan.counts)}; entrants still waiting for scores: ${plan.pending_entrants.length}`);
  const ev = plan.changes.find(c => c.action === 'save_event_source');
  if (ev) console.log(`Shoot type from headings: ${ev.row.source_shoot_type ?? 'not stated'}`);
  console.log(`Data-quality notices for Data Mages: ${plan.data_quality.length}`);
  for (const c of plan.changes.filter(c => c.action === 'update_result')) console.log(`  update #${c.member_number}: ${Object.entries(c.diff).map(([k, v]) => `${k} ${v.from} → ${v.to}`).join(', ')}`);
  printReview(plan.review);
}

async function latest() {
  const session = new Session({ captureDir: join(PRIVATE, 'captures') });
  const report = await checkLatest({ session, records: await quiverRecords(), today, scorecards: !values['no-scorecards'] });
  console.log(`Results list (${report.years.join(', ')}): ${report.listed} shoots with results; checking the ${report.chosen.length} newest up to ${today}.`);
  const stamp = Date.now();
  for (const plan of report.checks) {
    console.log(`\n[${plan.role === 'newest' ? 'NEWEST — full check' : 'recheck for corrections'}]`);
    printPlan(plan);
    plan.saved_as = await save(`results-${plan.role}-${plan.date ?? 'undated'}-${stamp}.json`, plan);
  }
  const path = await save(`latest-${stamp}.json`, { ...report, checks: report.checks.map(p => ({ role: p.role, title: p.title, date: p.date, counts: p.counts, saved_as: p.saved_as })) });
  console.log(`\nProposals saved (private): ${report.checks.map(p => p.saved_as).join(', ')}\nSummary: ${path}\nApply one with: node scripts/apply_source_updates.mjs <proposal> (dry run first). Nothing was written to Quiver.`);
}

const commands = { upcoming, results, latest };
if (!commands[command]) {
  console.error('Usage: node scripts/check_source_updates.mjs upcoming|results [options] (see the top of this file)');
  process.exit(2);
}
commands[command]().catch(error => { console.error(error.message); process.exit(1); });
