import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseResultsPage } from '../scripts/source/results.mjs';
import { reconcileEntries, classifyState, entryKey, sourceAid, countsAsAttended } from '../scripts/source/lifecycle.mjs';

const row = (archer, total, aid, extra = {}) => ({ archer, division: 'Recurve', round: 'Sydney', ageClass: 'Open', total, stages: [{ score: total, distance: '60m' }], classification: 'n/a',
  scorecardUrl: aid ? `https://archersdiary.com/ViewScoresheet.aspx?eid=e&fid=1&aid=${aid}` : null, ...extra });
const apply = (existing, ops) => { const m = new Map(existing.map(e => [e.key, e])); for (const o of ops) { m.delete(o.key); m.set(o.adoptKey ?? o.key, { key: o.adoptKey ?? o.key, state: o.state, row: o.row }); } return [...m.values()]; };
const EVENT = '2026-11-29';

test('League 42 scenario: names before the shoot, scores on the day, a later correction', () => {
  const names = ['A', 'B', 'C', 'D', 'E'];
  // Friday: names only, zero scores, no scorecard links.
  let stored = [];
  let r = reconcileEntries(stored, names.map(n => row(n, 0, null)), { eventDate: EVENT, capturedOn: '2026-11-27' });
  assert.equal(r.ops.length, 5);
  assert.ok(r.ops.every(o => o.op === 'insert' && o.state === 'entered'));
  assert.ok(r.ops.every(o => !countsAsAttended(o.state)), 'no attendance may be inferred from a pre-event page');
  stored = apply(stored, r.ops);
  // Sunday evening: the same page now has scores and scorecard links (aids). Fingerprint entries must not be duplicated.
  const scored = names.map((n, i) => row(n, 400 + i, 100 + i));
  r = reconcileEntries(stored, scored, { eventDate: EVENT, capturedOn: '2026-11-29' });
  assert.equal(r.ops.filter(o => o.op === 'insert').length, 0, 'scoring must not create duplicates');
  assert.ok(r.ops.every(o => o.state === 'scored'));
  stored = apply(stored, r.ops);
  assert.equal(stored.length, 5);
  assert.ok(stored.every(e => countsAsAttended(e.state) && e.key.startsWith('aid:')), 'entries adopt the scorecard aid');
  // Monday: one total corrected.
  const fixed = scored.map(x => ({ ...x })); fixed[2] = { ...fixed[2], total: 399, stages: [{ score: 399, distance: '60m' }] };
  r = reconcileEntries(stored, fixed, { eventDate: EVENT, capturedOn: '2026-11-30' });
  assert.deepEqual(r.ops.map(o => [o.state, o.reason]), [['corrected', 'values changed']]);
  // Identical recapture changes nothing.
  stored = apply(stored, r.ops);
  assert.equal(reconcileEntries(stored, fixed, { eventDate: EVENT, capturedOn: '2026-11-30' }).ops.length, 0);
});

test('zeros three days after the event are flagged, not counted', () => {
  assert.equal(classifyState(row('A', 0, null), { eventDate: EVENT, capturedOn: '2026-11-29' }), 'entered');
  assert.equal(classifyState(row('A', 0, null), { eventDate: EVENT, capturedOn: '2026-12-02' }), 'zero_after_event');
  assert.equal(classifyState(row('A', 1, null), { eventDate: EVENT, capturedOn: '2026-12-02' }), 'scored');
  assert.ok(!countsAsAttended('zero_after_event'));
});

test('safety rules: removed scores go to review, shells never delete, missing rows are withdrawn', () => {
  const stored = [{ key: entryKey(row('A', 400, 1)), state: 'scored', row: row('A', 400, 1) }, { key: entryKey(row('B', 300, 2)), state: 'scored', row: row('B', 300, 2) }];
  let r = reconcileEntries(stored, [row('A', 0, 1), row('B', 300, 2)], { eventDate: EVENT, capturedOn: '2026-11-30' });
  assert.deepEqual(r.review.map(x => x.code), ['score_removed']);
  assert.equal(r.ops.length, 0);
  r = reconcileEntries(stored, [], { eventDate: EVENT, capturedOn: '2026-11-30', shell: true });
  assert.equal(r.ops.length, 0); assert.equal(r.review[0].code, 'shell_page');
  r = reconcileEntries(stored, [row('B', 300, 2)], { eventDate: EVENT, capturedOn: '2026-11-30' });
  assert.deepEqual(r.ops.map(o => o.state), ['withdrawn']);
  r = reconcileEntries([], [row('A', 1, 5), row('A', 2, 5)], { eventDate: EVENT, capturedOn: EVENT });
  assert.deepEqual(r.review.map(x => x.code), ['duplicate_entry']);
});

test('aid is the strongest key', () => {
  assert.equal(sourceAid('https://archersdiary.com/ViewScoresheet.aspx?eid=x&fid=1&aid=476973'), '476973');
  assert.equal(entryKey(row('A', 1, 9)), 'aid:9');
});

test('real fixtures: zero-score pages classify as entered, never as attendance', () => {
  const parsed = parseResultsPage(readFileSync(new URL('./fixtures/archers-diary/results-5b67702284.html', import.meta.url), 'utf8'));
  const rows = parsed.tables.flatMap(t => t.rows);
  assert.ok(rows.length >= 8);
  const out = reconcileEntries([], rows, { eventDate: '2021-12-05', capturedOn: '2021-12-05' });
  assert.ok(out.ops.every(o => o.state === 'entered' && !countsAsAttended(o.state)));
});
