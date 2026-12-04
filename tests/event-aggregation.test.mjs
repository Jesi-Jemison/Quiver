import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateEventSources } from '../scripts/source/event-aggregation.mjs';
import { applyOperations, buildOperations } from '../scripts/source/apply.mjs';

function fixture(types = ['league']) {
  return { events: [{ event_key: 'e', event_name: 'Non League', results_url: 'source' }],
    results: types.map((_, i) => ({ result_id: `r${i}`, event_key: 'e', division: 'Recurve', score: 100 })),
    details: types.map((type, i) => ({ result_id: `r${i}`, session_heading: `Captured heading ${i}`, source_shoot_type: type,
      session_event_title: 'Recorded source title', competition_division: `DIV ${i + 1}`, results_url: 'source' })), eventSource: [] };
}

test('captured headings determine event type, keeping club DIV separate from Bow Type', () => {
  const f = fixture(); const p = aggregateEventSources(f);
  assert.equal(p.changes[0].row.source_shoot_type, 'league');
  assert.deepEqual(p.changes[0].row.competition_divisions, ['DIV 1']);
  assert.equal(f.results[0].score, 100);
  assert.equal(buildOperations(p)[0].table, 'quiver_event_source_details');
});
test('captured source type stays separate while title rule sets the effective type', () => {
  assert.equal(aggregateEventSources(fixture(['league', 'non_league'])).changes[0].row.source_shoot_type, 'mixed');
  const f = fixture(); f.details[0].session_heading = null;
  assert.equal(aggregateEventSources(f).changes[0].row.source_shoot_type, null);
  assert.equal(aggregateEventSources(f).changes[0].row.shoot_type, 'non_league');
  assert.equal(aggregateEventSources(fixture([null])).changes[0].row.shoot_type, 'non_league');
});
test('same-as-source manual overrides and legacy manual settings survive changed source', () => {
  for (const override of [{ manual_override: true }, { shoot_type_source: 'Data Mage' }, { source_shoot_type: 'non_league' }]) {
    const f = fixture(['non_league']);
    f.eventSource = [{ event_key: 'e', shoot_type: 'league', source_shoot_type: 'league', updated_at: 'v1', ...override }];
    const row = aggregateEventSources(f).changes[0].row;
    assert.equal(row.shoot_type, 'league'); assert.equal(row.source_shoot_type, 'non_league');
    assert.equal(Object.hasOwn(row, 'manual_override'), false);
  }
});
test('replay is idempotent with stable deduplicated headings and evidence IDs', () => {
  const f = fixture(['league', 'league']); f.details.push({ ...f.details[0], result_id: 'orphan' });
  const p = aggregateEventSources(f);
  assert.deepEqual(p.orphanDetails, ['orphan']);
  f.eventSource = [{ ...p.changes[0].row, updated_at: 'v1' }];
  assert.equal(aggregateEventSources(f).changes.length, 0);
  assert.deepEqual(p.changes[0].evidence_result_ids, ['r0', 'r1']);
});
test('events without captured details are untouched; multiple source URLs are not guessed', () => {
  const f = fixture(['league', 'league']); f.details[1].results_url = 'other'; f.events[0].results_url = 'unobserved';
  assert.equal(aggregateEventSources(f).changes[0].row.results_url, null);
  f.details = []; assert.equal(aggregateEventSources(f).changes.length, 0);
});
test('an edited event stops a saved replay before commit', async () => {
  const f = fixture(); f.eventSource = [{ event_key: 'e', updated_at: 'v1' }];
  const ops = buildOperations(aggregateEventSources(f)); const calls = [];
  const result = await applyOperations(ops, async (name) => {
    calls.push(name); return { before: { updated_at: 'v2' } };
  });
  assert.equal(result.done.length, 0); assert.match(result.stopped.reason, /updated_at/);
  assert.deepEqual(calls, ['quiver_prepare_admin_change']);
});
test('a manual override added after planning is preserved by reviewed apply', async () => {
  const ops = buildOperations(aggregateEventSources(fixture())); const calls = [];
  await applyOperations(ops, async (name, args) => {
    calls.push({ name, args }); return { before: { manual_override: true, shoot_type: 'non_league' }, request_id: 'r', phrase: 'p' };
  });
  // A new row must remain insert-only if another writer created it meanwhile.
  assert.equal(calls.length, 1);
  const f = fixture(); f.eventSource = [{ event_key: 'e', updated_at: 'v1' }]; calls.length = 0;
  await applyOperations(buildOperations(aggregateEventSources(f)), async (name, args) => {
    calls.push({ name, args }); return { before: { updated_at: 'v1', manual_override: true }, request_id: 'r', phrase: 'p' };
  });
  assert.equal(Object.hasOwn(calls[1].args.p_row, 'shoot_type'), false);
  assert.equal(calls.at(-1).name, 'quiver_commit_admin_change');
});
