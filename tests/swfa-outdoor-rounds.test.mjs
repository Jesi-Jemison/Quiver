import test from 'node:test';
import assert from 'node:assert/strict';
import { clubOutdoorRounds } from '../scripts/rounds-reference.mjs';

test('the club list preserves 38 distinct round definitions and block grains', async () => {
  const rounds = await clubOutdoorRounds();
  assert.equal(rounds.length, 38);
  assert.deepEqual(Object.fromEntries([72, 90, 120, 144].map(n =>
    [n, rounds.filter(round => round.arrows === n).length])), { 72: 12, 90: 14, 120: 6, 144: 6 });
  const aa40 = rounds.find(round => round.round_name === 'AA40/1440');
  assert.deepEqual(aa40.blocks.filter(block => block.distance_m === 30).map(block => block.face_diameter_cm), [122, 80]);
  const shire = rounds.find(round => round.round_name === 'Short Shire');
  assert.deepEqual(shire.blocks.map(block => [block.distance_m, block.face_diameter_cm]), [[40, 80], [25, 80]]);
  assert.ok(rounds.every(round => round.promotion === 'club-reference-only'));
});

