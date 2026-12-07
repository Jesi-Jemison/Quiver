// Finds the newest Shirewood results by itself: EventResults.aspx (filtered to the club and
// year) → the newest shoots that have happened → each results page → a proposal per shoot.
// The newest is checked in full (scoresheets too, and a Quiver event is created if missing);
// the two before it are re-checked for late corrections. Read-only: nothing is written.

import { CLUB, fetchEventResultsList, fetchResultsPage, HOST } from './fetch.mjs';
import { sha256 } from './hash.mjs';
import { chooseLatest, parseEventResultsList } from './listing.mjs';
import { planResults } from './plan.mjs';
import { parseResultsPage } from './results.mjs';
import { parseScorecardHtml } from './scorecard.mjs';

export const LATEST_VERSION = 'quiver-latest-1';

/** Fetches the scoresheets a plan says Quiver doesn't have yet. Returns url → parsed card or { error }. */
export async function fetchMissingCards(session, plan, referer) {
  const cards = new Map();
  for (const url of plan.changes.filter(c => c.action === 'scorecard_not_fetched').map(c => c.scorecard_url)) {
    const u = new URL(url);
    if (u.origin !== HOST || !/^\/ViewScoresheet\.aspx$/i.test(u.pathname)) { cards.set(url, { error: 'not an Archer\'s Diary scoresheet URL' }); continue; }
    try { cards.set(url, parseScorecardHtml(await session.request(u.href, { referer }))); }
    catch (error) { cards.set(url, { error: error.message }); }
  }
  return cards;
}

async function readList(session, year) {
  const list = parseEventResultsList(await fetchEventResultsList(session, year));
  // Same safeguard as the register: never record anything unless the page says it's Shirewood.
  if (list.selectedOrganiser !== CLUB.club) throw new Error(`Results list is showing "${list.selectedOrganiser ?? 'no organiser'}", not ${CLUB.club}; nothing recorded.`);
  if (list.selectedYear && list.selectedYear !== String(year)) throw new Error(`Results list is showing ${list.selectedYear}, not ${year}; nothing recorded.`);
  return list;
}

export async function checkLatest({ session, records, today, count = 3, scorecards = true }) {
  const year = Number(today.slice(0, 4));
  const lists = [await readList(session, year)];
  let events = lists[0].events;
  // Early January: top up from last year so there are always `count` shoots to look at.
  if (chooseLatest(events, { today, count }).length < count) {
    lists.push(await readList(session, year - 1));
    events = [...events, ...lists[1].events].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  const chosen = chooseLatest(events, { today, count });
  const checks = [];
  for (const [i, listing] of chosen.entries()) {
    const newest = i === 0;
    const html = await fetchResultsPage(session, listing.url);
    const parsed = parseResultsPage(html, { sourceUrl: listing.url });
    let plan = planResults(parsed, records, listing, { today, createMissingEvent: newest, refreshNotes: newest && scorecards });
    if (scorecards) {
      // Every checked shoot: any scoresheet Quiver doesn't hold yet is fetched (late uploads), not just the newest's.
      const cards = await fetchMissingCards(session, plan, listing.url);
      if (cards.size) plan = planResults(parsed, records, listing, { today, cards, createMissingEvent: newest, refreshNotes: newest && scorecards });
    }
    plan.role = newest ? 'newest' : 'recheck';
    plan.source = { page: listing.url, sha256: sha256(html), list: 'EventResults.aspx' };
    checks.push(plan);
  }
  return {
    checker: LATEST_VERSION, today, years: lists.map(l => l.selectedYear),
    listed: events.length, list_issues: lists.flatMap(l => l.issues),
    chosen: chosen.map(e => ({ title: e.title, date: e.date, url: e.url })), checks,
    requests: session.captures.length, captures: session.captures
  };
}
