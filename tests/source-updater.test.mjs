import test from 'node:test';
import assert from 'node:assert/strict';
import { eventGuid } from '../scripts/source/hash.mjs';
import { parseHtml } from '../scripts/source/html.mjs';
import { nameKey } from '../scripts/source/names.mjs';
import { applyFilters, Session, UPCOMING_FILTERS } from '../scripts/source/fetch.mjs';
import { classifyHeaders, LayoutReview, parseResultsPage } from '../scripts/source/results.mjs';
import { parseUpcomingEvents } from '../scripts/source/upcoming.mjs';
import { planResults, planUpcoming } from '../scripts/source/plan.mjs';
import {
  finalResults, handicapResults, LEAGUE_ID, LEAGUE_RESULTS_ID, preEventResults, sundayUpcoming, unknownLayoutResults, upcomingPage
} from './fixtures/source-pages.mjs';

// Fictional Quiver records shaped like public.quiver_* rows.
const quiver = () => ({
  events: [
    { event_key: 'k41', event_date: '2026-11-22', event_name: 'SWFA League 41', event_id: '0b2222222-2222-4333-8444-555555555555', registered_count: 3 },
    { event_key: 'k42', event_date: '2026-11-29', event_name: 'SWFA League 42', event_id: LEAGUE_RESULTS_ID, registered_count: 0 },
    { event_key: 'k43', event_date: '2026-12-13', event_name: 'SWFA League 43', event_id: '0c3333333-2222-4333-8444-555555555555', registered_count: 0 }
  ],
  members: [
    { member_number: '100001', name: 'Robin Fletcher', original_name: 'Robin Fletcher' },
    { member_number: '100002', name: 'Kit Arrowsmith', original_name: 'Kit Arrowsmith' },
    { member_number: '100003', name: 'Samuel Bowyer', original_name: 'Samuel Bowyer' }
  ],
  results: [
    { result_id: 'r1', member_number: '100003', member_name: 'Sam Bowyer', event_key: 'k41', status: 'Attended', score: 500 },
    { result_id: 'r2', member_number: '100001', member_name: 'Robin Fletcher', event_key: 'k41', status: 'Attended', score: 480 }
  ]
});

test('register and results ids reduce to the same Archer\'s Diary GUID', () => {
  assert.equal(eventGuid(LEAGUE_RESULTS_ID), LEAGUE_ID);
  assert.equal(eventGuid(LEAGUE_ID.toUpperCase()), LEAGUE_ID);
  assert.equal(eventGuid('not-an-id'), null);
});

test('names compare across "Surname, Given" and "Given Surname"', () => {
  assert.equal(nameKey('Fletcher, Robin'), nameKey('Robin Fletcher'));
  assert.equal(nameKey('  O\'Neil,  Zoë '), nameKey('Zoe ONeil'));
});

test('upcoming page: events, registers and counts are read per event', () => {
  const parsed = parseUpcomingEvents(sundayUpcoming());
  assert.equal(parsed.selectedClub, 'Shirewood Forest Archers');
  assert.equal(parsed.events.length, 3);
  const league = parsed.events[0];
  assert.equal(league.sourceEventId, LEAGUE_ID);
  assert.equal(league.date, '2026-11-29');
  assert.equal(league.registered, 4);
  assert.deepEqual(league.entrants.map(e => e.ozbow), [30, 20, 15, 40]);
  assert.deepEqual(parsed.events[1].entrants, []);
  assert.deepEqual(parsed.issues, []);
});

test('upcoming page: a count that disagrees with the list is reported', () => {
  const html = sundayUpcoming().replace('4 (26 places left)', '5 (25 places left)');
  assert.ok(parseUpcomingEvents(html).issues.some(i => i.code === 'register_count_mismatch'));
});

test('Sunday entrants are proposed as registrations, not results, and matched to members', () => {
  const plan = planUpcoming(parseUpcomingEvents(sundayUpcoming()), quiver(), { today: '2026-11-28' });
  const league = plan.events[0];
  assert.equal(league.quiver_event_key, 'k42');
  assert.equal(league.event_match, 'archers_diary_id');
  assert.equal(league.status, 'registered');
  const byName = Object.fromEntries(league.entrants.map(e => [e.name, e]));
  assert.equal(byName['Robin Fletcher'].member_number, '100001');
  assert.equal(byName['Kit Arrowsmith'].member_number, '100002');
  assert.equal(byName['Sam Bowyer'].member_number, '100003', 'matched through an earlier result name');
  assert.equal(byName['Jordan Quill'].match, 'new_archer');
  assert.deepEqual(league.proposed.map(p => p.action), ['save_upcoming_registrations', 'update_event_registered_count']);
  assert.ok(plan.review.some(r => r.code === 'new_archer' && r.detail.startsWith('Jordan Quill')));
  // The notice is classified as a notice, not a shoot with no entrants.
  assert.equal(plan.events[1].kind, 'notice');
  assert.equal(plan.events[2].status, 'upcoming');
});

test('a second check reports who joined and who left', () => {
  const first = planUpcoming(parseUpcomingEvents(sundayUpcoming()), quiver(), { today: '2026-11-28' });
  const later = sundayUpcoming([['30', 'Fletcher, Robin'], ['20', 'Arrowsmith, Kit'], ['15', 'Bowyer, Sam'], ['25', 'Newbie, Alex']]);
  const second = planUpcoming(parseUpcomingEvents(later), quiver(), { today: '2026-11-29', previous: first });
  assert.deepEqual(second.events[0].since_last_check, { joined: ['Alex Newbie'], left: ['Jordan Quill'] });
});

test('day-of snapshot: rows without scores stay pending, never "did not attend"', () => {
  const plan = planResults(parseResultsPage(preEventResults()), quiver(),
    { sourceEventId: LEAGUE_RESULTS_ID, title: 'SWFA League 42', date: '2026-11-29' }, { today: '2026-11-29' });
  assert.equal(plan.quiver_event_key, 'k42');
  assert.equal(plan.changes.length, 0);
  assert.equal(plan.pending_entrants.length, 2);
  assert.equal(plan.kind_status.status, 'registered');
});

test('published results become proposed quiver_results rows; unknown archers are held', () => {
  const plan = planResults(parseResultsPage(finalResults()), quiver(),
    { sourceEventId: LEAGUE_RESULTS_ID, title: 'SWFA League 42', date: '2026-11-29', url: `https://archersdiary.com/ViewResults.aspx?id=${LEAGUE_RESULTS_ID}` },
    { today: '2026-11-30' });
  assert.deepEqual(plan.counts, { insert_result: 3, hold_new_archer: 1 });
  const robin = plan.changes.find(c => c.row?.member_number === '100001').row;
  assert.equal(robin.status, 'Attended');
  assert.equal(robin.score, 512);
  assert.equal(robin.round_name, 'WA 60/900');
  assert.match(robin.scorecard_url, /^https:\/\/archersdiary\.com\/ViewScoresheet\.aspx\?/);
  assert.equal(plan.kind_status.status, 'results_published');
});

test('replaying unchanged results proposes nothing; a corrected score is an update', () => {
  const records = quiver();
  const first = planResults(parseResultsPage(finalResults()), records, { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30' });
  for (const [i, c] of first.changes.filter(c => c.action === 'insert_result').entries()) records.results.push({ result_id: `n${i}`, ...c.row });
  const replay = planResults(parseResultsPage(finalResults()), records, { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30' });
  assert.deepEqual(replay.counts, { unchanged: 3, hold_new_archer: 1 });
  const corrected = planResults(parseResultsPage(finalResults({ robinTotal: 520 })), records, { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30' });
  const update = corrected.changes.find(c => c.action === 'update_result');
  assert.deepEqual(update.diff.score, { from: 512, to: 520 });
});

test('header grammar reads older handicap layouts and refuses unknown columns', () => {
  const old = parseResultsPage(handicapResults());
  assert.equal(old.tables[0].rows[0].actual, 600);
  assert.equal(old.tables[0].rows[0].total, 720);
  assert.deepEqual(old.tables[0].rows[0].warnings, []);
  const odd = parseResultsPage(unknownLayoutResults());
  assert.equal(odd.tables.length, 0);
  assert.match(odd.reviews[0].detail, /Unknown result column "Bonus"/);
  assert.throws(() => classifyHeaders(['Archer', 'Dist 2', 'Score', 'Total']), LayoutReview);
});

test('club filter is applied by postback in Country → State → Club order', async () => {
  const posted = [];
  const pages = [upcomingPage([], 'Canberra Archery Club'), upcomingPage([], 'Hilltop Archers'), sundayUpcoming()];
  const fetchImpl = async (url, init) => {
    if (init.body) posted.push(Object.fromEntries(new URLSearchParams(init.body)));
    const body = pages.shift();
    return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const html = await applyFilters(new Session({ fetchImpl, delayMs: 0 }), 'https://archersdiary.com/UpcomingEvents.aspx', UPCOMING_FILTERS);
  assert.equal(posted.length, 2, 'country already selected; state and club posted back');
  assert.equal(posted[0].__EVENTTARGET, 'ctl00$mainContent$ddlState');
  assert.equal(posted[1]['ctl00$mainContent$ddlClub'], '41');
  assert.equal(parseUpcomingEvents(html).selectedClub, 'Shirewood Forest Archers');
});

test('html reader tolerates unclosed cells and keeps nested tables separate', () => {
  const page = parseHtml('<table><tr><td>A<td>B<table><tr><td>inner</table></td></tr></table>');
  assert.deepEqual(page.tables[0].rows[0].cells.map(c => c.text), ['A', 'B']);
  assert.deepEqual(page.tables[0].rows[0].cells[1].tables, [1]);
});
