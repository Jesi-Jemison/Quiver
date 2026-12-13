import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const Q=createRequire(import.meta.url)('../intelligence.js');
const r=(member,date,score=10,bow='Recurve')=>({member_number:member,event_date:date,score,division:bow});
test('registration never starts tenure; duplicated rounds do not multiply members',()=>{
 const rows=[r('a','2019-01-01',0),r('a','2020-01-01'),r('a','2020-01-01'),r('b','2020-07-01')];
 const [x]=Q.annualObservedTenure(rows,{asOf:'2020-12-31'});
 assert.equal(x.member_count,2);assert.equal(x.mean_days,(365+183)/2);assert.equal(x.rule_version,'observed-tenure-v1');
});
test('historical cutoffs stay in their own year and the current year stops at asOf',()=>{
 const rows=[r('a','2020-01-01'),r('a','2021-02-01'),r('future','2022-01-01')];
 const x=Q.annualObservedTenure(rows,{asOf:'2021-06-01'});
 assert.equal(x[0].cutoff,'2020-12-31');assert.equal(x[0].mean_days,365);
 assert.equal(x[1].cutoff,'2021-06-01');assert.equal(x[1].member_count,1);
});
test('filters decide active cohort but preserve first positive attendance in earlier years and bow types',()=>{
 const rows=[r('a','2018-01-01',10,'Compound'),r('a','2020-04-01'),r('b','2020-01-01',10,'Compound')];
 const [x]=Q.annualObservedTenure(rows,{asOf:'2020-12-31',from:'2020-01-01',matches:r=>r.division==='Recurve'});
 assert.equal(x.member_count,1);assert.equal(x.mean_days,1095);
});
test('custom ranges and source snapshot clamp the cutoff without future activity',()=>{
 const rows=[r('a','2020-01-01'),r('a','2020-04-01'),r('b','2020-08-01')];
 const [x]=Q.annualObservedTenure(rows,{asOf:'2020-12-31',from:'2020-03-01',to:'2020-09-01',through:'2020-06-01'});
 assert.equal(x.cutoff,'2020-06-01');assert.equal(x.member_count,1);assert.equal(x.mean_days,152);
});
test('invalid dates, missing identities and nonpositive/nonfinite scores are excluded',()=>{
 const rows=[r('a','2020-02-30'),r('','2020-01-01'),r('a','2020-01-01',0),r('a','2020-01-01',Infinity),r('a','2020-01-02',-1)];
 assert.deepEqual(Q.annualObservedTenure(rows,{asOf:'2020-12-31'}),[]);
 assert.throws(()=>Q.annualObservedTenure([],{asOf:'bad'}),/as-of/);
 assert.throws(()=>Q.annualObservedTenure([],{asOf:'2020-12-31',to:'2020-02-30'}),/Invalid/);
});
test('inactive intervening years are missing rather than zero tenure',()=>{
 const x=Q.annualObservedTenure([r('a','2019-01-01'),r('a','2021-01-01')],{asOf:'2021-12-31'});
 assert.equal(x[1].year,2020);assert.equal(x[1].mean_years,null);assert.equal(x[1].member_count,0);
});
test('elapsed tenure is zero on a first shoot held at the cutoff',()=>{
 assert.equal(Q.annualObservedTenure([r('a','2020-12-31')],{asOf:'2020-12-31'})[0].mean_years,0);
});
