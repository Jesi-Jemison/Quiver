import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileEntries,entryKey} from '../scripts/source/lifecycle.mjs';
const base={archer:'Fixture',division:'Recurve',round:'Sydney',ageClass:'Open',total:500,rating:40,average:8,percentGmb:70,stages:[{index:1,score:500,distance:'60m'}],scorecardUrl:'https://archersdiary.com/ViewScoresheet.aspx?aid=1'};
const existing=[{key:entryKey(base),state:'scored',row:base}];
test('rating, actual total and percentage corrections produce a dated correction even if total is unchanged',()=>{
 for(const patch of [{rating:41},{actual:480},{percentGmb:71},{average:8.1},{classification:'Blue'},{allowed:0},{flaggedInvalid:true}]){
 const r=reconcileEntries(existing,[{...base,...patch}],{eventDate:'2026-12-01',capturedOn:'2026-12-02'});
 assert.equal(r.ops.length,1,JSON.stringify(patch));assert.equal(r.ops[0].state,'corrected');
 }
});
test('native missing and zero stay distinct',()=>{
 const r=reconcileEntries(existing,[{...base,actual:0}],{eventDate:'2026-12-01',capturedOn:'2026-12-02'});
 assert.equal(r.ops.length,1);
 assert.equal(reconcileEntries(existing,[{...base}],{eventDate:'2026-12-01',capturedOn:'2026-12-02'}).ops.length,0);
});
