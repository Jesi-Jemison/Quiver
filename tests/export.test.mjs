import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { csv, workbook } from '../scripts/export/format.mjs';
import { collectPages, parseOptions } from '../scripts/export-quiver.mjs';

function files(buffer){
  const found=new Map();let offset=0;
  while(buffer.readUInt32LE(offset)===0x04034b50){
    const size=buffer.readUInt32LE(offset+18),nameLength=buffer.readUInt16LE(offset+26),extra=buffer.readUInt16LE(offset+28);
    const name=buffer.subarray(offset+30,offset+30+nameLength).toString(),start=offset+30+nameLength+extra;
    found.set(name,inflateRawSync(buffer.subarray(start,start+size)).toString());offset=start+size;
  }
  return found;
}
test('CSV protects formula-like text, quotes, Unicode and nulls while retaining numeric %GMB',()=>{
  const value=csv([{member_number:'000001',name:'=HYPERLINK("x")',round_name:'Darwin, "A"',gmb_percent:20.5,score:null},{member_number:'000002',name:'�lodie',round_name:'B',gmb_percent:0,score:0}]);
  assert.match(value,/^\ufeff/);assert.match(value,/"'=HYPERLINK\(""x""\)"/);assert.match(value,/"Darwin, ""A"""/);
  assert.match(value,/"20.5"/);assert.match(value,/"�lodie"/);assert.match(value,/"0"/);
});
test('workbook uses separate grains, numeric source percentages, safe strings and split sheets',()=>{
  const book=files(workbook({results:[{result_id:'r1',score:100,gmb_percent:20.5,member_name:'=1+2'},{result_id:'r2',score:0,gmb_percent:null}],ends:[{end_id:'e1',card_id:'c1',arrow_1:'X',arrow_2:'M',arrow_3:null}]},{exported_at:'2026-12-03',from:'2026-11-01',to:'2026-11-30'},1));
  assert.match(book.get('xl/workbook.xml'),/Results 2/);assert.match(book.get('xl/workbook.xml'),/Native History/);
  assert.match(book.get('xl/worksheets/sheet4.xml'),/<v>20.5<\/v>/); // Results follows Readme, Members, Events.
  assert.match(book.get('xl/worksheets/sheet4.xml'),/&apos;=1\+2/);
  assert.match(book.get('xl/worksheets/sheet8.xml'),/>X<\/t>/); // Ends after split Results, Scorecards and Stages.
  assert.match(book.get('xl/worksheets/sheet1.xml'),/not an atomic database snapshot/);
});
test('collection follows the second API page and rejects missing or repeated join IDs',async()=>{
  const rows=Array.from({length:251},(_,i)=>({event_key:`event-${i}`,event_date:'2026-11-30'}));
  const scopes=[];const result=await collectPages('events',async scope=>{scopes.push(scope);return {kind:'events',rows:rows.slice(scope.p_offset,scope.p_offset+250),total:251,next_offset:scope.p_offset===0?250:null}},{from:'2026-11-01',to:'2026-11-30'});
  assert.equal(result.length,251);assert.deepEqual(scopes.map(s=>s.p_offset),[0,250]);assert.equal(scopes[1].p_to,'2026-11-30');
  await assert.rejects(collectPages('events',async()=>({kind:'events',rows:[rows[0],rows[0]],total:2,next_offset:null})),/duplicate/);
  assert.throws(()=>parseOptions(['--xlsx','all','--from','2026-12-02','--to','2026-12-01']),/From/);
});
