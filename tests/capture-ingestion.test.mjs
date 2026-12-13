import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseCapture} from '../scripts/source/capture-parser.mjs';
const dir=new URL('./fixtures/archers-diary/',import.meta.url);
const capture=(kind,bytes)=>({kind,url:'https://archersdiary.com/ViewResults.aspx?id=test',sha256:createHash('sha256').update(bytes).digest('hex'),byte_size:bytes.length});
test('all real results and scorecards produce private parser documents',()=>{
 let results=0,cards=0;
 for(const file of readdirSync(dir)){
  const kind=file.startsWith('results-')?'results':file.startsWith('scorecard-')?'scorecard':null;
  if(!kind)continue;
  const bytes=readFileSync(new URL(file,dir)), p=parseCapture(capture(kind,bytes),bytes);
  assert.equal(p.status,'ok',file);
  if(kind==='results')results++;else {cards++;assert.ok(p.parsed.stages.length);assert.equal(p.parsed.totals.unmapped_marks,0);}
 }
 assert.equal(results,18);assert.equal(cards,34);
});
test('tampered bytes and sizes cannot be parsed under a saved checksum',()=>{
 const bytes=Buffer.from('<html>shell</html>'),c=capture('results',bytes);
 assert.throws(()=>parseCapture({...c,sha256:'0'.repeat(64)},bytes),/checksum/);
 assert.throws(()=>parseCapture({...c,byte_size:1},bytes),/checksum/);
 assert.equal(parseCapture(c,bytes).status,'shell');
});
test('rejected scorecard errors retain no source text in log-safe error field',()=>{
 const bytes=Buffer.from('<html>Private Person 123</html>');
 const p=parseCapture(capture('scorecard',bytes),bytes);
 assert.equal(p.status,'refused');assert.equal(p.parsed.error,'Parser rejected the captured layout');
});
