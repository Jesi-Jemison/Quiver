import test from 'node:test';
import assert from 'node:assert/strict';
import { eventGuid } from '../scripts/source/hash.mjs';
import { parseHtml } from '../scripts/source/html.mjs';
import { nameKey } from '../scripts/source/names.mjs';
import { applyFilters, Session, UPCOMING_FILTERS } from '../scripts/source/fetch.mjs';
import { classifyHeaders, LayoutReview, parseResultsPage } from '../scripts/source/results.mjs';
import { parseUpcomingEvents } from '../scripts/source/upcoming.mjs';
import { newMemberNumber, planResults, planUpcoming } from '../scripts/source/plan.mjs';
import { parseScorecardHtml } from '../scripts/source/scorecard.mjs';
import { applyOperations, buildOperations, registrationId } from '../scripts/source/apply.mjs';
import { chooseLatest, parseEventResultsList } from '../scripts/source/listing.mjs';
import { checkLatest } from '../scripts/source/latest.mjs';
import { runCycle } from '../scripts/source/cycle.mjs';
import {
  fakeDiary, scoresheet, eventResultsList, resultsPage, sessionHeading, SUNDAY_ENTRANTS, finalResults, handicapResults, LEAGUE_ID, LEAGUE_RESULTS_ID, preEventResults, sundayUpcoming, realShapeUpcoming, unknownLayoutResults, upcomingPage
} from './fixtures/source-pages.mjs';
const SUNDAY_THREE = [['30', 'Fletcher, Robin'], ['20', 'Arrowsmith, Kit'], ['15', 'Bowyer, Sam']];

// Fictional Quiver records shaped like public.quiver_* rows.
const quiver = () => ({
  events: [
    { event_key: 'k41', event_date: '2026-11-22', event_name: 'SWFA League 41', event_id: '0b2222222-2222-4333-8444-555555555555', registered_count: 3 },
    { event_key: 'k42', event_date: '2026-11-29', event_name: 'SWFA League 42', event_id: LEAGUE_RESULTS_ID, registered_count: 0, attended_count: 0, no_show_count: 0 },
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
  assert.deepEqual(league.proposed.map(p => p.action), ['save_upcoming_registrations', 'update_event_registered_count', 'save_event_source']);
  assert.equal(league.proposed[2].row.shoot_type, 'league', 'first guess from the register title');
  assert.ok(league.proposed[2].onlyIfNew, 'register title never replaces a recorded shoot type');
  assert.ok(plan.review.some(r => r.code === 'new_archer' && r.detail.startsWith('Jordan Quill')));
  const notice = league.data_quality.find(n => n.member_name === 'Jordan Quill');
  assert.equal(notice.issue, 'New archer from Archer\'s Diary');
  assert.equal(notice.member_number, null, 'no number is invented just for registering');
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
  assert.deepEqual(plan.changes.map(c => c.action), ['save_event_source'], 'no results, members or counts before scores exist');
  assert.equal(plan.pending_entrants.length, 2);
  assert.equal(plan.kind_status.status, 'registered');
});

test('published results become proposed quiver_results rows; new archers go in with a notice', () => {
  const plan = planResults(parseResultsPage(finalResults()), quiver(),
    { sourceEventId: LEAGUE_RESULTS_ID, title: 'SWFA League 42', date: '2026-11-29', url: `https://archersdiary.com/ViewResults.aspx?id=${LEAGUE_RESULTS_ID}` },
    { today: '2026-11-30' });
  assert.deepEqual(plan.counts, { insert_member: 1, insert_result: 4, save_result_source: 4, scorecard_not_fetched: 2, save_event_source: 1, update_event_counts: 1 });
  // New name: a provisional member with Quiver's own number scheme, the result, and a notice.
  const member = plan.changes.find(c => c.action === 'insert_member').member;
  assert.equal(member.name, 'Alex Newbie');
  assert.equal(member.original_name, 'Alex Newbie', 'original source name kept as written');
  assert.equal(member.source_kind, 'source updater (provisional)');
  assert.match(member.member_number, /^[0-9]{6}$/);
  assert.ok(!['100001', '100002', '100003'].includes(member.member_number));
  assert.ok(plan.changes.some(c => c.action === 'insert_result' && c.row.member_number === member.member_number));
  const notice = plan.data_quality.find(n => n.member_number === member.member_number);
  assert.equal(notice.issue, 'New archer from Archer\'s Diary');
  assert.match(notice.review, /provisional member/);
  assert.equal(notice.event_date, '2026-11-29');
  // League / Non League comes from the results headings.
  const ev = plan.changes.find(c => c.action === 'save_event_source').row;
  assert.equal(ev.source_shoot_type, 'non_league');
  assert.equal(ev.shoot_type, 'non_league');
  assert.deepEqual(ev.competition_divisions, ['DIV 1', 'DIV 2']);
  const div = Object.fromEntries(plan.changes.filter(c => c.action === 'save_result_source').map(c => [c.row.result_id, c.row]));
  const robinRow = plan.changes.find(c => c.action === 'insert_result' && c.row.member_number === '100001').row;
  assert.equal(div[robinRow.result_id].competition_division, 'DIV 1', 'competition division comes from the table heading');
  assert.equal(div[robinRow.result_id].session_round, 'WA 60/900');
  assert.equal(div[robinRow.result_id].practice_time, '9:00 AM');
  assert.equal(robinRow.division, 'Recurve', 'bow type stays in division');
  assert.deepEqual(plan.changes.at(-1).to, { registered_count: 4, attended_count: 4, no_show_count: 0 });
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
  for (const c of first.changes.filter(c => c.action === 'insert_member')) records.members.push(c.member);
  const replay = planResults(parseResultsPage(finalResults()), records, { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30' });
  assert.deepEqual(replay.counts, { unchanged: 4, save_result_source: 4, scorecard_not_fetched: 2, save_event_source: 1, update_event_counts: 1 });
  assert.equal(replay.data_quality.length, 0, 'the new-archer notice is raised once, not on every check');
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



test('scorecards become quiver_scorecards and quiver_ends rows that keep X and M', () => {
  const url = (aid) => `https://archersdiary.com/ViewScoresheet.aspx?eid=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee&fid=1&aid=${aid}`;
  const cards = new Map([
    [url(1), parseScorecardHtml(scoresheet([[['X', '9', 'M'], 19, 19], [['10', '10', '9'], 29, 48], [['9', '', ''], 9, 57]],
      "<tr><td>10's/X's</td><td>3</td><td>X's</td><td>1</td><td>Total:</td><td>57</td></tr>"))],
    [url(2), { error: 'Unrecognised score table header at table 1' }]
  ]);
  const plan = planResults(parseResultsPage(finalResults()), quiver(), { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30', cards });
  const card = plan.changes.find(c => c.action === 'insert_scorecard');
  assert.equal(card.card.member_number, '100001');
  assert.equal(card.card.verified_end_count, 2);
  assert.equal(card.card.ends_needing_review, 1);
  assert.deepEqual([card.ends[0].arrow_1, card.ends[0].arrow_2, card.ends[0].arrow_3, card.ends[0].arrow_4], ['X', '9', 'M', null]);
  assert.equal(card.ends[0].verification, 'Verified');
  assert.equal(card.ends[2].verification, 'Blank / incomplete', 'blanks are not misses');
  const robin = plan.changes.find(c => c.action === 'insert_result' && c.row.member_number === '100001').row;
  assert.equal(robin.verified_arrows, 6);
  assert.equal(robin.verified_arrow_points, 48);
  assert.ok(plan.changes.some(c => c.action === 'scorecard_parse_failed'));
  // Target type and face size are separate fields; the source's 10s/X counts are kept and checked.
  assert.deepEqual(card.stages[0], {
    stage_id: card.stages[0].stage_id, card_id: card.card_id, stage_index: 1, round_name: 'WA 60/900', distance_m: 18,source_scorecard_url:url(1),source_stage_index:1,source_capture_sha256:null,
    target_face_raw: 'WA 40cm (3 spot)', target_type: 'WA', target_face_cm: 40, target_face_variant: '3 spot',
    arrows_per_end: 3, end_count: 3, source_tens_including_x: 3, source_x_count: 1, source_total: 57,
    calculated_tens_including_x: 3, calculated_x_count: 1, calculated_total: null
  });
  assert.deepEqual(card.card_header, { archer: 'Robin Fletcher', event: 'SWFA 42 - Non League', date: '29/11/2026', round: 'WA 60/900', category: 'Open Female Recurve' });
  assert.ok(!plan.review.some(r => /stage_(tens|x)_mismatch|card_round_mismatch/.test(r.code)));
  assert.ok(plan.review.some(r => r.code === 'scorecard_parse_failed'));
  // A card already in Quiver is not proposed again.
  const records = quiver();
  records.scorecards = [{ card_id: 'c1', scorecard_url: url(1) }];
  const again = planResults(parseResultsPage(finalResults()), records, { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30', cards });
  assert.equal(again.changes.filter(c => c.action === 'insert_scorecard').length, 0);
});

// A fake of Quiver's prepare/review/commit RPCs over an in-memory table set.
function fakeQuiver(tables) {
  const keys = { quiver_members: 'member_number', quiver_data_quality: 'issue_id', quiver_event_source_details: 'event_key', quiver_upcoming_registrations: 'registration_id', quiver_events: 'event_key', quiver_results: 'result_id', quiver_scorecards: 'card_id', quiver_ends: 'end_id', quiver_scorecard_stages: 'stage_id', quiver_result_source_details: 'result_id' };
  const requests = new Map();
  const calls = [];
  const rpc = async (name, args) => {
    calls.push(name);
    if (name === 'quiver_prepare_admin_change') {
      const table = tables[args.p_table] ??= [];
      const before = table.find(r => r[keys[args.p_table]] === args.p_key) ?? null;
      const id = `req${requests.size}`;
      requests.set(id, { ...args, reviewed: false });
      return { request_id: id, before: before && { ...before }, phrase: `SAVE ${args.p_table}:${args.p_key}` };
    }
    const req = requests.get(args.p_request);
    if (name === 'quiver_review_admin_change') { req.reviewed = true; return null; }
    if (name === 'quiver_commit_admin_change') {
      assert.ok(req.reviewed, 'committed without review');
      assert.equal(args.p_confirmation, `SAVE ${req.p_table}:${req.p_key}`);
      const table = tables[req.p_table];
      const current = table.find(r => r[keys[req.p_table]] === req.p_key);
      if (current) Object.assign(current, req.p_row); else table.push({ ...req.p_row });
      return { saved: true };
    }
    throw new Error(name);
  };
  return { rpc, calls };
}

test('applying an upcoming proposal saves registrations and the event count, and is safe to repeat', async () => {
  const plan = planUpcoming(parseUpcomingEvents(sundayUpcoming()), quiver(), { today: '2026-11-28' });
  plan.source = { sha256: 'a'.repeat(64) };
  const ops = buildOperations(plan, { now: '2026-11-28T01:00:00Z' });
  assert.deepEqual(ops.map(o => o.kind), ['registration', 'registration', 'registration', 'registration', 'event_count', 'event_source', 'data_quality', 'event_source'], 'League 43 has no entrants yet but its title already says League');
  assert.equal(ops[3].row.member_number, null, 'new archer is registered without inventing a member number');
  const tables = { quiver_events: quiver().events.map(e => ({ ...e })) };
  const { rpc, calls } = fakeQuiver(tables);
  const first = await applyOperations(ops, rpc);
  assert.equal(first.done.length, 8);
  assert.equal(first.stopped, null);
  assert.equal(tables.quiver_upcoming_registrations.length, 4);
  assert.equal(tables.quiver_events.find(e => e.event_key === 'k42').registered_count, 4);
  assert.ok(calls.indexOf('quiver_review_admin_change') < calls.indexOf('quiver_commit_admin_change'));
  // Re-applying the same proposal changes nothing: every row is already up to date.
  const again = await applyOperations(ops, rpc);
  assert.equal(again.stopped, null);
  assert.equal(again.done.length, 0);
  // A stale proposal (the count moved since the check) still stops instead of overwriting.
  tables.quiver_events.find(e => e.event_key === 'k42').registered_count = 9;
  const stale = await applyOperations(ops.filter(o => o.kind === 'event_count'), rpc);
  assert.match(stale.stopped.reason, /registered_count is now 9, the proposal expected 0/);
  tables.quiver_events.find(e => e.event_key === 'k42').registered_count = 4;
  // Someone dropping off is recorded as withdrawn, not deleted.
  const later = planUpcoming(parseUpcomingEvents(sundayUpcoming(SUNDAY_THREE)), { ...quiver(), events: tables.quiver_events }, { today: '2026-11-29', previous: plan });
  later.source = { sha256: 'b'.repeat(64) };
  const result = await applyOperations(buildOperations(later), rpc);
  assert.equal(result.stopped, null);
  assert.ok(result.skipped.some(o => o.kind === 'event_source'), 'shoot type guess saved once');
  const quill = tables.quiver_upcoming_registrations.find(r => r.registration_id === registrationId('k42', 'Quill, Jordan'));
  assert.equal(quill.status, 'withdrawn');
  assert.equal(tables.quiver_upcoming_registrations.length, 4);
});

test('applying results inserts once; a replay skips rows already present', async () => {
  const url1 = 'https://archersdiary.com/ViewScoresheet.aspx?eid=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee&fid=1&aid=1';
  const cards = new Map([[url1, parseScorecardHtml(scoresheet([[['X', '9', 'M'], 19, 19]]))]]);
  const plan = planResults(parseResultsPage(finalResults()), quiver(), { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30', cards });
  const ops = buildOperations(plan);
  assert.deepEqual([...new Set(ops.map(o => o.table))], ['quiver_members', 'quiver_results', 'quiver_result_source_details', 'quiver_event_source_details', 'quiver_events', 'quiver_scorecards', 'quiver_scorecard_stages', 'quiver_ends', 'quiver_data_quality']);
  assert.ok(ops.some(o => o.table === 'quiver_results' && o.row.member_name === 'Alex Newbie'), 'new archer\'s result goes in');
  const tables = { quiver_events: quiver().events.map(e => ({ ...e })) };
  const { rpc } = fakeQuiver(tables);
  const first = await applyOperations(ops, rpc);
  assert.equal(first.done.length, ops.length);
  assert.equal(tables.quiver_events.find(e => e.event_key === 'k42').attended_count, 4);
  const inserts = ops.filter(o => o.mustBeNew);
  const replay = await applyOperations(inserts, rpc);
  assert.equal(replay.done.length, 0);
  assert.equal(replay.skipped.length, inserts.length);
  assert.equal(tables.quiver_result_source_details.length, 4);
  assert.ok(tables.quiver_data_quality.some(n => n.issue === 'New archer from Archer\'s Diary'));
  assert.ok(tables.quiver_data_quality.some(n => /arrows add to 19/.test(n.review)), 'a card that disagrees with its total is a notice too');
});

test('a shoot type set by a Data Mage is kept; the source view is still recorded', async () => {
  const plan = planResults(parseResultsPage(finalResults()), { ...quiver(), eventSource: { k42: { event_key: 'k42', shoot_type: 'league', source_shoot_type: 'non_league' } } },
    { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30' });
  assert.ok(plan.review.some(r => r.code === 'shoot_type_changed'));
  const ops = buildOperations(plan).filter(o => o.table === 'quiver_event_source_details');
  const tables = { quiver_event_source_details: [{ event_key: 'k42', shoot_type: 'league', shoot_type_source: 'Data Mage', source_shoot_type: 'non_league' }] };
  await applyOperations(ops, fakeQuiver(tables).rpc);
  assert.equal(tables.quiver_event_source_details[0].shoot_type, 'league');
  assert.equal(tables.quiver_event_source_details[0].shoot_type_source, 'Data Mage');
  assert.deepEqual(tables.quiver_event_source_details[0].competition_divisions, ['DIV 1', 'DIV 2']);
  // Not overridden (matches the source): the results headings replace the register's guess.
  const fresh = { quiver_event_source_details: [{ event_key: 'k42', shoot_type: 'league', source_shoot_type: 'league', shoot_type_source: 'register title' }] };
  const freshPlan = planResults(parseResultsPage(finalResults()), { ...quiver(), eventSource: { k42: fresh.quiver_event_source_details[0] } },
    { sourceEventId: LEAGUE_RESULTS_ID, date: '2026-11-29' }, { today: '2026-11-30' });
  await applyOperations(buildOperations(freshPlan).filter(o => o.table === 'quiver_event_source_details'), fakeQuiver(fresh).rpc);
  assert.equal(fresh.quiver_event_source_details[0].shoot_type, 'non_league');
});

test('provisional member numbers follow prepare_snapshot.py and skip numbers in use', () => {
  // Same algorithm as scripts/prepare_snapshot.py member_number(): stable for a name, never reused.
  const first = newMemberNumber('Alex Newbie', new Set());
  assert.equal(newMemberNumber('  alex   NEWBIE ', new Set()), first);
  const used = new Set([first]);
  const next = newMemberNumber('Alex Newbie', used);
  assert.equal(Number(next), Number(first) === 999999 ? 100000 : Number(first) + 1);
  assert.ok(used.has(next));
});

test('target faces split into type, size and variant; session headings give competition division', async () => {
  const { splitTargetFace } = await import('../scripts/source/scorecard.mjs');
  const { parseSessionHeading } = await import('../scripts/source/results.mjs');
  assert.deepEqual(splitTargetFace('WA 122cm'), { raw: 'WA 122cm', target_type: 'WA', face_cm: 122, face_variant: null });
  assert.deepEqual(splitTargetFace('WA 80cm (6 ring)'), { raw: 'WA 80cm (6 ring)', target_type: 'WA', face_cm: 80, face_variant: '6 ring' });
  assert.deepEqual(splitTargetFace('122cm No X'), { raw: '122cm No X', target_type: null, face_cm: 122, face_variant: 'No X' });
  const s = parseSessionHeading([{ text: 'SWFA 42 - Non League, DIV 2 - Darwin - 29/11/2026' }, { text: 'Practice:' }, { text: '9:00 AM' }, { text: 'Wind:' }]);
  assert.equal(s.event_title, 'SWFA 42 - Non League');
  assert.equal(s.competition_division, 'DIV 2');
  assert.equal(s.round_heading, 'Darwin');
  assert.equal(s.practice_time, '9:00 AM');
  assert.equal(s.wind, null);
  assert.equal(parseSessionHeading([{ text: 'SWFA League 12 - Short Canberra - 01/02/2023' }]).competition_division, null);
});

test('a results table without a session heading is flagged, not guessed', () => {
  const parsed = parseResultsPage(handicapResults());
  assert.ok(parsed.reviews.some(r => r.code === 'session_heading_missing'));
});

// ---- Finding the newest results by itself (EventResults.aspx) ----
const L41 = 'b2222222-2222-4333-8444-555555555555';
const L40 = 'd4444444-2222-4333-8444-555555555555';
const SHIREWOOD_2026 = [
  { id: 'c3333333-2222-4333-8444-555555555555', date: '13/12/2026', title: 'SWFA League 43' }, // future: listed only if "show future" is ticked
  { id: LEAGUE_ID, date: '29/11/2026', title: 'SWFA 42 - Non League' },
  { id: L41, date: '22/11/2026', title: 'SWFA League 41' },
  { id: L40, date: '15/11/2026', title: 'SWFA League 40' }
];


test('results list: dated rows with ViewResults links, newest first; future shoots are skipped', () => {
  const list = parseEventResultsList(eventResultsList({ rgb: 'Archery NSW', organiser: 'Shirewood Forest Archers', byYear: { 2026: SHIREWOOD_2026 } }));
  assert.equal(list.selectedOrganiser, 'Shirewood Forest Archers');
  assert.equal(list.selectedYear, '2026');
  assert.deepEqual(list.events.map(e => e.date), ['2026-12-13', '2026-11-29', '2026-11-22', '2026-11-15']);
  assert.equal(list.events[1].sourceEventId, LEAGUE_ID);
  assert.equal(list.events[1].url, `https://archersdiary.com/ViewResults.aspx?id=${LEAGUE_RESULTS_ID}`);
  assert.deepEqual(chooseLatest(list.events, { today: '2026-11-30' }).map(e => e.title), ['SWFA 42 - Non League', 'SWFA League 41', 'SWFA League 40']);
});

test('latest check: filters to Shirewood by postback, fully checks the newest and re-checks two', async () => {
  const { session, requests } = fakeDiary({ 2026: SHIREWOOD_2026 });
  const report = await checkLatest({ session, records: quiver(), today: '2026-11-30' });
  // GET, then RGB and Organiser postbacks (country and year are already right).
  assert.deepEqual(requests.filter(r => /EventResults/.test(r.path)).map(r => r.target), [null, 'ctl00$mainContent$ddlRGB', 'ctl00$mainContent$ddlOrganiser']);
  assert.deepEqual(report.checks.map(p => [p.role, p.date]), [['newest', '2026-11-29'], ['recheck', '2026-11-22'], ['recheck', '2026-11-15']]);
  const newest = report.checks[0];
  assert.equal(newest.quiver_event_key, 'k42');
  assert.equal(newest.counts.insert_result, 4);
  assert.equal(newest.counts.insert_scorecard, 2, 'scoresheets fetched for the newest shoot');
  assert.equal(requests.filter(r => /ViewScoresheet/.test(r.path)).length, 2);
  // Older shoots are re-checked without fetching scoresheets, and never create events.
  assert.equal(report.checks[2].event_match, 'not_in_quiver');
  assert.ok(!report.checks[2].changes.some(c => c.action === 'insert_event'));
  assert.ok(report.checks[2].review.some(r => r.code === 'event_not_in_quiver'));
});

test('latest check: a newest shoot Quiver has never seen is added as an event, with a notice', async () => {
  const records = quiver();
  records.events = records.events.filter(e => e.event_key !== 'k42');
  const { session } = fakeDiary({ 2026: SHIREWOOD_2026 });
  const report = await checkLatest({ session, records, today: '2026-11-30', scorecards: false });
  const newest = report.checks[0];
  const created = newest.changes.find(c => c.action === 'insert_event').row;
  assert.equal(created.event_id, LEAGUE_RESULTS_ID);
  assert.equal(created.event_date, '2026-11-29');
  assert.match(created.event_key, /^[0-9a-f]{24}$/);
  assert.ok(newest.changes.filter(c => c.action === 'insert_result').every(c => c.row.event_key === created.event_key));
  assert.ok(newest.data_quality.some(n => n.issue === 'Event added from Archer\'s Diary'));
  const ops = buildOperations(newest);
  assert.equal(ops[0].table, 'quiver_events', 'the event is saved before its results');
  assert.equal(ops.find(o => o.kind === 'event_counts')?.row.attended_count, 4);
});

test('latest check: early January also reads last year; a wrong organiser stops everything', async () => {
  const { session, requests } = fakeDiary({ 2027: [{ id: 'e5555555-2222-4333-8444-555555555555', date: '03/01/2027', title: 'SWFA League 1' }], 2026: SHIREWOOD_2026 });
  // The fake's default year is 2026, so reading 2027 is a Year postback.
  const report = await checkLatest({ session, records: quiver(), today: '2027-01-04', scorecards: false });
  assert.deepEqual(report.years, ['2027', '2026']);
  assert.deepEqual(report.chosen.map(e => e.date), ['2027-01-03', '2026-12-13', '2026-11-29']);
  assert.ok(requests.some(r => r.target === 'ctl00$mainContent$ddlYear'));
  const broken = async () => new Response(eventResultsList().padEnd(600), { status: 200, headers: { 'content-type': 'text/html' } });
  await assert.rejects(checkLatest({ session: new Session({ fetchImpl: broken, delayMs: 0 }), records: quiver(), today: '2026-11-30' }),
    /Option "Shirewood Forest Archers" not offered|not Shirewood Forest Archers/);
});

test('register as the real page shows it: flight and competition division per entrant, shoot type from the title', () => {
  const parsed = parseUpcomingEvents(realShapeUpcoming());
  assert.equal(parsed.selectedClub, 'Shirewood Forest Archers');
  const [non, xmas] = parsed.events;
  assert.equal(non.entrants.length, 4);
  assert.deepEqual(non.entrants.map(e => [e.flight, e.competition_division]), [[1, 'DIV 1'], [1, 'DIV 1'], [3, 'DIV 3'], [3, 'DIV 3']]);
  assert.equal(non.entrants[0].entry_detail, 'Flight: 1 - DIV 1 - Shire - Shire');
  assert.equal(non.entrants[0].ozbow, null);
  assert.equal(xmas.entrants.length, 0, '"No registered archers..." is an empty register, not an error');
  assert.deepEqual(parsed.issues, []);
  const records = quiver();
  records.events.push({ event_key: 'k43', event_date: '2026-12-06', event_name: 'SWFA 43 - Non League', event_id: 'f6666666-2222-4333-8444-555555555555', registered_count: 0, attended_count: 0, no_show_count: 0 });
  const plan = planUpcoming(parsed, records, { today: '2026-12-03' }); plan.source = { sha256: 'a'.repeat(64) };
  const ev = plan.events[0];
  assert.equal(ev.quiver_event_key, 'k43');
  assert.equal(ev.proposed.find(p => p.action === 'save_event_source').row.shoot_type, 'non_league');
  const ops = buildOperations(plan);
  const reg = ops.filter(o => o.kind === 'registration');
  assert.equal(reg.length, 4);
  assert.equal(reg[2].row.competition_division, 'DIV 3');
  assert.equal(reg[2].row.flight, 3);
});

test('someone registers for a shoot Quiver has never heard of: the event is added, then the register', () => {
  const parsed = parseUpcomingEvents(realShapeUpcoming());
  const plan = planUpcoming(parsed, quiver(), { today: '2026-12-03' });
  plan.source = { sha256: 'b'.repeat(64) };
  const ev = plan.events[0];
  assert.equal(ev.event_match, 'created_from_register');
  const created = ev.proposed.find(p => p.action === 'insert_event').row;
  assert.equal(created.event_id, '0f6666666-2222-4333-8444-555555555555');
  assert.equal(created.event_date, '2026-12-06');
  const ops = buildOperations(plan);
  assert.deepEqual(ops.slice(0, 2).map(o => o.table), ['quiver_events', 'quiver_upcoming_registrations'], 'event first, then who registered');
  assert.ok(ops.every(o => o.kind !== 'registration' || o.row.event_key === created.event_key));
  assert.equal(plan.events[1].event_match, 'not_in_quiver', 'an empty future event is not created');
  // The same event id found again later is matched, not created twice.
  const later = quiver(); later.events.push({ ...created });
  assert.equal(planUpcoming(parsed, later, { today: '2026-12-04' }).events[0].event_match, 'archers_diary_id');
});

test('event attendance counts a person once across positive and zero-score rounds', () => {
  const parsed=parseResultsPage(finalResults());
  const original=parsed.tables[0].rows[0];
  parsed.tables[0].rows.push({...original,round:'Second round',total:0,actual:null,state:'zero_or_entered',scorecardUrl:null});
  const plan=planResults(parsed,quiver(),{sourceEventId:LEAGUE_RESULTS_ID,date:'2026-11-29'},{today:'2026-12-03'});
  assert.deepEqual(plan.changes.find(c=>c.action==='update_event_counts').to,{registered_count:4,attended_count:4,no_show_count:0});
});

test('an explicit incomplete scoresheet warning excludes rating eligibility while retaining the published score', () => {
  const url='https://archersdiary.com/ViewScoresheet.aspx?eid=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee&fid=1&aid=1';
  const card=parseScorecardHtml(scoresheet([[['X','9','M'],19,19]]));
  card.source_validity='Incomplete Scoresheet';
  const plan=planResults(parseResultsPage(finalResults()),quiver(),{sourceEventId:LEAGUE_RESULTS_ID,date:'2026-11-29'},{today:'2026-12-03',cards:new Map([[url,card]])});
  const result=plan.changes.find(c=>c.action==='insert_result'&&c.row.member_number==='100001').row;
  assert.equal(result.score,512);
  assert.equal(plan.changes.find(c=>c.action==='save_result_source'&&c.row.result_id===result.result_id).row.flagged_invalid,true);
});

test('an explicit League override survives a later source change even if it initially matched the source',async()=>{
 const records=quiver();const plan=planResults(parseResultsPage(finalResults()),records,{sourceEventId:LEAGUE_RESULTS_ID,date:'2026-11-29'},{today:'2026-12-03'});
 const ops=buildOperations(plan).filter(o=>o.kind==='event_source');
 const tables={quiver_event_source_details:[{event_key:'k42',shoot_type:'league',source_shoot_type:'league',shoot_type_source:'Data Mage',manual_override:true,manual_reason:'Explicit fixture decision'}]};
 await applyOperations(ops,fakeQuiver(tables).rpc);
 assert.equal(tables.quiver_event_source_details[0].shoot_type,'league');
 assert.equal(tables.quiver_event_source_details[0].source_shoot_type,'non_league');
 assert.equal(tables.quiver_event_source_details[0].manual_override,true);
});

test('existing results propose missing native metrics and existing cards can receive stage-only enrichment',()=>{
 const parsed=parseResultsPage(finalResults());
 const first=planResults(parsed,quiver(),{sourceEventId:LEAGUE_RESULTS_ID,date:'2026-11-29'},{today:'2026-12-03'});
 const records={...quiver(),results:first.changes.filter(c=>c.action==='insert_result').map(c=>({...c.row,gmb_percent:null,classification:null,rating:null,average:null})),scorecards:[]};
 const url=records.results.find(r=>r.scorecard_url)?.scorecard_url;
 records.scorecards=[{card_id:'legacy-card',scorecard_url:url}];
 const replay=planResults(parsed,records,{sourceEventId:LEAGUE_RESULTS_ID,date:'2026-11-29'},{today:'2026-12-03',refreshStages:true,cards:new Map([[url,parseScorecardHtml(scoresheet([[['X','9','M'],19,19]]))]])});
 const changes=replay.changes.filter(c=>c.action==='update_result');
 assert.ok(changes.some(c=>Object.hasOwn(c.diff,'gmb_percent')));
 assert.ok(changes.some(c=>Object.hasOwn(c.diff,'classification')));
 const stage=replay.changes.find(c=>c.action==='enrich_scorecard_stages');
 assert.equal(stage.card_id,'legacy-card');assert.equal(stage.stages[0].card_id,'legacy-card');
 const ops=buildOperations(replay).filter(o=>o.kind==='stage_enrichment');
 assert.equal(ops.length,1);assert.equal(ops[0].table,'quiver_scorecard_stages');
 assert.equal(ops[0].row.target_face_cm,40);
 assert.equal(buildOperations(replay).some(o=>o.table==='quiver_ends'&&o.row.card_id==='legacy-card'),false);
});

test('handicap enrichment retains the recorded adjusted total and captures actual performance separately',()=>{
 const parsed=parseResultsPage(handicapResults());const records=quiver();
 records.events.push({event_key:'old',event_date:'2023-01-01',event_id:LEAGUE_RESULTS_ID});records.events=records.events.filter(e=>e.event_key!=='k42');
 const first=planResults(parsed,records,{sourceEventId:LEAGUE_RESULTS_ID,date:'2023-01-01'},{today:'2026-12-03'});
 const row=first.changes.find(c=>c.action==='insert_result').row;
 records.results=[{...row,score:720}];
 const replay=planResults(parsed,records,{sourceEventId:LEAGUE_RESULTS_ID,date:'2023-01-01'},{today:'2026-12-03'});
 assert.equal(replay.changes.some(c=>c.action==='update_result'&&c.diff.score),false);
 const facts=replay.changes.find(c=>c.action==='save_result_source').row;
 assert.equal(facts.source_actual_score,600);assert.equal(facts.source_adjusted_total,720);assert.equal(facts.source_allowance,120);assert.equal(facts.recorded_score_kind,'adjusted_total');
});

test('historic Change column is captured explicitly without shifting Rating or GMB',()=>{
 const html=finalResults().replace('<th>Total</th>','<th>Change</th><th>Total</th>').replace(/(<td>)(5[0-9][0-9])(<\/td>)/g,'$1$2$3');
 const header=['Archer','Division','Round','Dist 1','Score','Total','Handicap','Change','Average','Rating','% GMB','Classification'];
 const layout=classifyHeaders(header);
 assert.equal(layout.layout.suffix.handicapChange,7);assert.equal(layout.layout.suffix.rating,9);assert.equal(layout.layout.suffix.percentGmb,10);
});

test('combined workbook URL cells are split without discarding original URL identity',async()=>{const {scorecardUrls}=await import('../scripts/source/cards.mjs');const a='https://archersdiary.com/ViewScoresheet.aspx?eid=x&fid=1&aid=1',b='https://archersdiary.com/ViewScoresheet.aspx?eid=x&fid=2&aid=2';assert.deepEqual(scorecardUrls({scorecard_url:a+' | '+b,scorecard_urls:[a+' | '+b]}),[a,b]);});

test('a historic diameter-only face preserves unknown type and No X without assuming WA',()=>{const p=parseScorecardHtml(scoresheet([[['10','9','8'],27,27]]).replace('WA 40cm (3 spot)','122cm No X'));assert.equal(p.stages[0].target.target_type,null);assert.equal(p.stages[0].target.face_cm,122);assert.equal(p.stages[0].target.face_variant,'No X');});

test('an empty ranking-details modal is not an archer result table',()=>{const p=parseResultsPage('<table><tr><th>Date</th><th>Event Name</th><th>Score</th><th>Rating</th></tr></table>');assert.equal(p.tables.length,0);assert.equal(p.reviews.length,0);});

test('the real list-style register page (events as blocks, not table rows) is read', () => {
  const g1 = '09f1a188-7a03-4c11-8d5e-0123456789ab', g2 = '19f1a188-7a03-4c11-8d5e-0123456789ab';
  const html = `<html><body>
    <select id="ctl00_ddlClub" name="ctl00$ddlClub"><option value="1" selected>Shirewood Forest Archers</option></select>
    <div>Event</div><div>Date</div><div>Closes</div><div>Notes</div><div>Registered Archers</div>
    <div><span>Event Info</span><a href="EventEnrol.aspx?id=${g1}">SWFA 43 - Non League</a><span>SWFA 43 - Non League</span><span>06/12/2026</span><span>Club event</span>
      <table id="ctl00_mainContent_ListView1_ctrl0_gridArchers"><tr><td>Flight: 1 - DIV 1 - Shire - Shire</td><td>Fictional, Alex</td></tr><tr><td>Flight: 2 - DIV 2 - Shire - Shire</td><td>Example, Sam</td></tr></table></div>
    <div><span>Event Info</span><a href="EventEnrol.aspx?id=${g2}">SWFA 2026 Xmas Fun Shoot</a><span>SWFA 2026 Xmas Fun Shoot</span><span>20/12/2026</span><span>Club event</span>
      <table id="ctl00_mainContent_ListView1_ctrl1_gridArchers"><tr><td>No registered archers...</td></tr></table></div>
  </body></html>`;
  const { events, issues } = parseUpcomingEvents(html);
  assert.equal(events.length, 2);
  assert.deepEqual(events.map(e => [e.title, e.date, e.entrants.length]), [['SWFA 43 - Non League', '2026-12-06', 2], ['SWFA 2026 Xmas Fun Shoot', '2026-12-20', 0]]);
  assert.equal(events[0].entrants[1].competition_division, 'DIV 2');
  assert.deepEqual(issues, []);
});

test('backfill: an id that is not a Quiver event is refused before anything is planned or written', async () => {
  const { session } = fakeDiary({ 2026: SHIREWOOD_2026 });
  await assert.rejects(runCycle({ session, records: quiver(), today: '2026-11-28', backfill: ['0aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'], log: () => {} }), /not a Quiver event/);
});

test('a distance that was not shot (one blank cell spanning three columns) does not make the row unreadable', () => {
  const head = ['Archer','Gender','Club','Class','Division','Round','Dist 1','Score','Average','Dist 2','Score','Average','Total','Average','Rating','% GMB','Classification'];
  const html = `<html><body><select id="ctl00_ddlClub" name="ctl00$ddlClub"><option value="1" selected>Shirewood Forest Archers</option></select><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>
    <tr><td>Fictional, Alex</td><td>M</td><td>Shirewood Forest Archers</td><td>Open</td><td>Recurve</td><td>AA 20/40</td><td>20m</td><td>250</td><td>8.33</td><td colspan="3"></td><td>250</td><td>8.33</td><td>30.1</td><td>40.2</td><td></td></tr></table></body></html>`;
  const parsed = parseResultsPage(html, { sourceUrl: 'https://archersdiary.com/ViewResults.aspx?id=0aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' });
  assert.equal(parsed.reviews.filter(r => r.code === 'result_row_width').length, 0);
  assert.equal(parsed.tables[0].rows.length, 1);
});
