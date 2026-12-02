import test from 'node:test';
import assert from 'node:assert/strict';
import '../performance-lab.js';
const L = globalThis.QuiverLab;
const row = (id, date, score = 100, extra = {}) => ({ result_id: id, event_key: id, member_number: '123456', event_date: date, score, round_name: 'Grange', division: 'Recurve', class_name: 'Open', gender: 'Male', discipline: 'target', ...extra });
test('calendar subtraction clamps leap and month-end boundaries', () => {
  assert.equal(L.monthsBefore('2024-02-29', 12), '2023-02-28'); assert.equal(L.monthsBefore('2026-03-31', 1), '2026-02-28');
  assert.equal(L.day('2026-02-30'), ''); assert.throws(() => L.monthsBefore('bad', 3));
});
test('all nine rolling windows exclude current and same-day shoots and future data', () => {
  for (const m of L.WINDOWS) {
    const current = row('current', '2026-11-30', 120);
    const earlier = row('boundary', L.monthsBefore(current.event_date, m), 100);
    const r = L.improvement(current, [earlier, earlier, current, row('same-day', '2026-11-30', 900), row('future', '2026-12-01', 900)], m, 'score', 1);
    assert.equal(r.samples, 1); assert.equal(r.baseline, 100); assert.equal(r.difference, 20);
  }
});
test('cold starts, null scores, missing rating parity and incomparable histories stay in review', () => {
  assert.equal(L.improvement(row('a', '2026-11-30'), [], 12).difference, null);
  assert.equal(L.measure(row('a', '2026-11-30', null), 'score'), null);
  assert.equal(L.measure(row('a', '2026-11-30', 100, { rating: '30' }), 'rating'), null);
  assert.equal(L.improvement(row('a', '2026-11-30'), [row('b', '2026-11-01', 10, { round_name: 'Darwin' })], 12, 'score', 1).samples, 0);
});
test('nested cross filters deduplicate results but never merge comparable round cohorts', () => {
  const a = row('a', '2026-11-01'), b = row('b', '2026-11-02', 200, { round_name: 'Darwin' });
  const selected = L.filter([a, a, b, row('c', '2024-01-01')], { gender: 'Male', bow_type: 'Recurve' }, '2026-11-30');
  assert.equal(selected.length, 2); assert.equal(L.group(selected, ['gender', 'bow_type']).length, 2);
});
test('average-arrow groups use total verified points over total arrows',()=>{
  const rows=[row('a','2026-11-01',10,{verified_arrows:1,verified_arrow_points:10}),row('b','2026-11-02',9,{verified_arrows:9,verified_arrow_points:9})];
  const result=L.group(rows,['gender'],'average_arrow')[0];assert.equal(result.mean,1.9);assert.equal(result.denominator,10);
});
test('first seen requires complete confirmed non-zero card and moves earlier on backfill', () => {
  const cards = [{ card_id: 'zero', event_date: '2014-01-01', confirmed: true, total: 0 }, { card_id: 'missing', event_date: '2015-01-01', confirmed: true, total: null }, { card_id: 'partial', event_date: '2016-01-01', confirmed: true, total: 10, partial: true }, { card_id: 'good', event_date: '2026-01-01', confirmed: true, total: 100 }];
  assert.equal(L.firstSeen(cards), '2026-01-01'); cards.push({ card_id: 'backfill', event_date: '2017-01-01', confirmed: true, total: 20 }); assert.equal(L.firstSeen(cards), '2017-01-01');
});
test('fifth distinct league event is preview-only and duplicate cards do not count twice', () => {
  const events = Array.from({ length: 6 }, (_, i) => ({ event_key: 'e' + i, event_date: '2026-01-0' + (i + 1), league_status: i === 5 ? 'unreviewed' : 'league' }));
  const cards = events.map(e => ({ card_id: e.event_key, member_number: 'm', event_key: e.event_key, event_date: e.event_date, total: 10, confirmed: true }));
  const result = L.league('m', [...cards, cards[0]], events, { from: '2026-01-01', to: '2026-12-31' });
  assert.equal(result.count, 5); assert.equal(result.fifth_shoot, '2026-01-05'); assert.equal(result.preview_marker, true); assert.equal(result.marker, false);
});
test('scoped overrides precede observed headings and conflicting equal scopes stay unresolved', () => {
  const r = row('a', '2026-11-30'), base = { enabled: true, effective_from: '2026-01-01', scope: { event_key: 'a' } };
  const observed = { ...base, kind: 'observed', value: 'DIV 1', mapping_id: 'source' }, override = { ...base, kind: 'override', value: 'DIV 2', mapping_id: 'manual' };
  assert.equal(L.resolveMapping(r, [observed, override]).rule, 'manual'); assert.equal(L.resolveMapping(r, [override, { ...override, mapping_id: 'collision' }]).value, null);
  assert.equal(L.resolveMapping({ ...r, event_date: '2025-12-31' }, [override]).value, null);
});
test('%GMB sample parity is experimental and zero/missing ratings stay unresolved', () => {
  for (const [rating, threshold, displayed] of [[16.4,80,'20.50'],[17.6,85,'20.71'],[51.2,80,'64.00'],[33.5,75,'44.67'],[48,95,'50.53'],[42.6,70,'60.86'],[24.8,65,'38.15'],[6.2,55,'11.27']]) assert.equal(L.gmbHypothesis(rating, threshold).percent.toFixed(2), displayed);
  assert.equal(L.gmbHypothesis(0, 80).percent, null); assert.equal(L.gmbHypothesis(90, 80).confers_classification, false);
});
test('handicap cutoff excludes event and requires calculator evidence', () => {
  assert.equal(L.handicapCutoff('2026-11-30', '2026-11-30'), '2026-11-29');
  assert.equal(L.handicapCutoff('2026-11-01', '2026-11-30'), '2026-11-01');
  assert.equal(L.handicapPreview({ maximum: 900, expected: 700, actual: 730 }), null);
  assert.equal(L.handicapPreview({ maximum: 900, expected: 700, actual: 730, calculator_evidence: 'official fixture' }).adjusted, 930);
});
const policy = { version: 'draft-1', source_reference: 'synthetic test policy', from: '2026-01-01', to: '2026-12-31', cohort: ['class_name','bow_type'], minimum_history: 1, ties: 'shared', improvement_months: 12, metric: 'score', attendance: 1, first: 3, second: 2, third: 1, most_improved: 1 };
test('club points preview shares ties and refuses missing coefficients or duplicate member rounds', () => {
  const rows = [row('a', '2026-11-30', 100, { event_key: 'e' }), row('b', '2026-11-30', 100, { event_key: 'e', member_number: 'other' })];
  const p = L.pointsPreview(rows, policy); assert.equal(p[0].points, 4); assert.equal(p[1].rank, 1);
  assert.throws(() => L.pointsPreview(rows, { ...policy, attendance: undefined }));
  assert.equal(L.pointsPreview([...rows, row('c', '2026-11-30', 101, { event_key: 'e' })], policy)[0].points, null);
});
