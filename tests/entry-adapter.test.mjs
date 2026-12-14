import test from 'node:test';
import assert from 'node:assert/strict';
import { planTables, snapshotKey, summarise } from '../scripts/source/entry-adapter.mjs';
import { fingerprint } from '../scripts/source/lifecycle.mjs';

const row = (archer, total, aid) => ({ archer, division: 'Recurve', round: 'Sydney', ageClass: 'Open', total, average: null, rating: null, classification: null, stages: [],
  scorecardUrl: aid ? `https://archersdiary.com/ViewScoresheet.aspx?eid=e&fid=1&aid=${aid}` : null });
const parsed = rows => ({ tables: [{ tableIndex: 0, signature: 'sig', rows, session: {} }] });
const legacy = (name, total, state, aid) => ({ entry_id: name, round_label: 'SWFA Sydney', entry_key: 'legacy:' + name, source_aid: aid ?? null, archer_name: name, division: 'Recurve', class_name: 'Open', state, total, average: null, rating: null, classification: null, native: null });
const ctx = { eventDate: '2026-11-29', capturedOn: '2026-11-29' };

test('migrated entries match by aid or fingerprint and do not look corrected', () => {
  const snap = [legacy('A', '400.0', 'scored', '11'), legacy('B', '0', 'entered', null)];
  const plans = planTables(snap, parsed([row('A', 400, 11), row('B', 0, null)]), { ...ctx, capturedOn: '2026-11-29' });
  assert.equal(plans[0].newRound, false, 'house-style round label still matches');
  assert.equal(plans[0].ops.length, 0, JSON.stringify(plans[0].ops.map(o => [o.key, o.state])));
});
test('a changed legacy score becomes corrected; a new name inserts; a missing name is withdrawn', () => {
  const snap = [legacy('A', '400', 'scored', '11'), legacy('C', '300', 'scored', '13')];
  const plans = planTables(snap, parsed([row('A', 401, 11), row('D', 0, null)]), ctx);
  const byState = Object.fromEntries(plans[0].ops.map(o => [o.op + ':' + o.state, o.key]));
  assert.ok(byState['state:corrected'] && byState['insert:entered'] && byState['state:withdrawn']);
  assert.deepEqual(Object.keys(summarise(plans)).sort(), ['corrected', 'entered'.length ? 'inserts' : '', 'newRounds', 'review', 'withdrawn'].sort());
});
test('snapshot keys: native key kept, legacy gets aid then fingerprint', () => {
  assert.equal(snapshotKey({ entry_key: 'aid:9' }), 'aid:9');
  assert.equal(snapshotKey({ entry_key: 'legacy:x', source_aid: '12' }), 'aid:12');
  assert.equal(snapshotKey(legacy('A', 0, 'entered')), fingerprint({ archer: 'A', division: 'Recurve', round: 'SWFA Sydney', ageClass: 'Open' }));
});
test('shell pages never withdraw', () => {
  const plans = planTables([legacy('A', '400', 'scored', '11')], { tables: [{ tableIndex: 0, signature: 's', rows: [], session: {} }] }, { ...ctx, shell: true });
  assert.equal(plans[0].ops.length, 0);
});
