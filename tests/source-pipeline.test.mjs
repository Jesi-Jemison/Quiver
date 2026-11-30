import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceUrl, parsePage, collect, validateSnapshot, exportSnapshot, csv } from '../scripts/source-pipeline.mjs';
import { suppliedRounds, stageObservations } from '../scripts/rounds-reference.mjs';
const url = 'https://archersdiary.com/ViewResults.aspx?id=synthetic';
test('results section headings stay with their tables and source rows keep parents', () => {
  const p = parsePage('<h2>DIV 1 Grange</h2><table><tr><th>Archer</th><th>Score</th></tr><tr><td>Synthetic Archer</td><td>0</td></tr></table><h2>DIV 3 Newcastle</h2><table><tr><td>Second Archer</td><td></td></tr></table>', url);
  assert.equal(p.tables[0].rows[1].heading_text, 'DIV 1 Grange'); assert.equal(p.tables[1].heading_text, 'DIV 3 Newcastle');
  assert.equal(p.tables[0].rows[1].cells[1], '0'); assert.equal(p.tables[1].rows[0].cells[1], '');
  assert.equal(p.tables[0].rows[0].parent_key, p.tables[0].table_key);
});
test('unrecognized and complex formats are review cases rather than zero results', () => {
  assert.equal(parsePage('<p>Not published</p>', url).exceptions[0].code, 'no_tables');
  assert.equal(parsePage('<table><tr><td colspan="2">Partial</td></tr></table>', url).tables[0].status, 'complex-grid-review');
});
test('source URLs refuse authentication hosts, local URLs, credentials and ports', () => {
  for (const u of ['http://archersdiary.com/a','https://localhost/a','https://evil.example/a','https://name:pass@archersdiary.com/a','https://archersdiary.com:8443/a']) assert.throws(() => sourceUrl(u));
});
test('checksum-verified snapshot replay exports UTF-8 CSV without database calls', async () => {
  const fetcher = async () => new Response('<h2>DIV 2 Darwin</h2><table><tr><td>Test</td><td>X</td><td>M</td><td></td></tr></table>', { headers: { 'content-type': 'text/html' } });
  const snapshot = await collect(url, { fetcher, run_id: 'fixture' }); assert.deepEqual(validateSnapshot(snapshot), []);
  const dir = await mkdtemp(join(tmpdir(), 'quiver-source-'));
  try { const first = await exportSnapshot(snapshot, dir), second = await exportSnapshot(snapshot, dir); assert.deepEqual(first.files, second.files); assert.equal(first.rows, 1); assert.match(await readFile(first.files[2], 'utf8'), /source_record_key/); }
  finally { await rm(dir, { recursive: true, force: true }); }
  assert.equal(validateSnapshot({ ...snapshot, body: 'changed' }).length, 1);
});
test('HTTP and redirect failures never become an empty successful snapshot', async () => {
  await assert.rejects(collect(url, { fetcher: async () => new Response('failed', { status: 503 }), pause: async () => {} }), /HTTP 503/);
  await assert.rejects(collect(url, { fetcher: async () => new Response('', { status: 302, headers: { location: 'https://evil.example/login' } }) }), /Only public/);
});
test('transient requests use bounded backoff and long rate limits stop collection', async () => {
  let attempts=0;const waits=[];
  const s=await collect(url,{fetcher:async()=>++attempts<3?new Response('',{status:503}):new Response('<table><tr><td>Recovered</td></tr></table>',{headers:{'content-type':'text/html'}}),pause:async ms=>waits.push(ms)});
  assert.equal(attempts,3);assert.deepEqual(waits,[1000,2000]);assert.equal(s.tables.length,1);
  await assert.rejects(collect(url,{fetcher:async()=>new Response('',{status:429,headers:{'retry-after':'120'}}),pause:async()=>{throw Error('Should not wait');}}),/later retry/);
});
test('spreadsheet formulas are escaped while quotes and line breaks survive CSV', () => {
  const text = csv([{ value: '=SUM(1,2)' }, { value: 'X,"M"\n' }], ['value']); assert.match(text, /'=SUM/); assert.match(text, /""M""/);
});
test('supplied reference retains same-distance face blocks and unresolved variants', async () => {
  const rounds = await suppliedRounds();
  assert.equal(rounds.find(r => r.round_name === 'Newcastle').blocks[0].distance_m, 20);
  assert.equal(rounds.find(r => r.round_name === 'Grange').blocks[0].face_diameter_cm, 122);
  const aa = rounds.find(r => r.round_name === 'AA 40/1440'); assert.equal(aa.blocks.filter(s => s.distance_m === 30).length, 2);
  assert.ok(rounds.find(r => r.round_name === 'X-Newcastle').issues.length);
  assert.ok(rounds.find(r => r.round_name === 'OzBow 15').issues.length);
});
test('stage identities preserve repeated distance and reject identity collisions', () => {
  const stages = [{ stage_key: 'one', parent_key: 'card', stage_order: 1, distance_m: 30, face_diameter_cm: 122 }, { stage_key: 'two', parent_key: 'card', stage_order: 2, distance_m: 30, face_diameter_cm: 80 }];
  assert.equal(stageObservations(stages).length, 2); assert.throws(() => stageObservations([stages[0], stages[0]]));
});
