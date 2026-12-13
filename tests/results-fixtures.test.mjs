import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parseResultsPage, roundKey, sameRound } from '../scripts/source/results.mjs';

const dir = new URL('./fixtures/archers-diary/', import.meta.url);
const files = readdirSync(dir).filter(f => f.startsWith('results-'));

test('every anonymised real results page parses with no refusals and no false round mismatches', () => {
  assert.ok(files.length >= 18);
  for (const f of files) {
    const parsed = parseResultsPage(readFileSync(new URL(f, dir), 'utf8'));
    assert.ok(parsed.tables.length >= 1, `${f}: no results table found`);
    assert.deepEqual(parsed.reviews.map(r => r.code), [], `${f}: unexpected review items`);
  }
});

test('archer names are pseudonyms in the fixtures', () => {
  for (const f of files) {
    const parsed = parseResultsPage(readFileSync(new URL(f, dir), 'utf8'));
    for (const t of parsed.tables) for (const r of t.rows) assert.match(r.archer, /^Archer \d{3}$/, `${f}: a real-looking name remains`);
  }
});

test('round names that differ only in house style match; real differences do not', () => {
  assert.ok(sameRound('WA Indoor 18', 'WA Indoor 18m'));
  assert.ok(sameRound('FITA Indoor', 'WA Indoor 18m'));
  assert.ok(sameRound('WA60/900', 'WA 60/900 (Canberra)'));
  assert.ok(sameRound('20/720 122cm', 'SWFA 20/720 122cm'));
  assert.ok(!sameRound('Sydney', 'Short Adelaide'));
  assert.ok(!sameRound('WA 70/1440', 'WA 60/900'));
  assert.equal(roundKey(''), '');
});
