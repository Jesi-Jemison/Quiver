import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), Q=require('../intelligence.js');
test('year selection, custom dates, clearing dates and reset have unambiguous state',()=>{
 let f=Q.changeDateFilter({},'year','2020'); assert.equal(f.from,'2020-01-01');assert.equal(f.to,'2020-12-31');
 f=Q.changeDateFilter(f,'from','2020-02-29');assert.equal(f.year,'Custom');assert.equal(f.to,'2020-12-31');
 assert.throws(()=>Q.changeDateFilter(f,'to','2019-12-31'));
 assert.throws(()=>Q.changeDateFilter(f,'from','2020-02-30'));
 f=Q.changeDateFilter(f,'year','All');assert.equal(f.from,'');assert.equal(f.to,'');assert.equal(f.year,'All');
});
test('membership uses inclusive calendar days and last-seen windows clamp leap days',()=>{
 assert.deepEqual(Q.membership('2020-02-29','2020-02-29'),{days:1,label:'1 day (same day)'});
 assert.equal(Q.membership('2020-02-28','2020-03-01').days,3);
 assert.equal(Q.membership('2020-03-01','2020-02-28').days,null);
 assert.equal(Q.previousYear('2020-02-29'),'2019-02-28');
 assert.equal(Q.previousYear('2010-06-20'),'2009-06-20');
});
test('comparison preserves all-time cohort and weights by arrow denominator',()=>{
 const rows=[{result_id:'a',member_number:'a',event_date:'2020-01-01',score:10,verified_arrows:1,verified_arrow_points:10,division:'Recurve',class_name:'Open'},
 {result_id:'b',member_number:'b',event_date:'2021-01-01',score:90,verified_arrows:90,verified_arrow_points:90,division:'Recurve',class_name:'Open'},
 {result_id:'zero',member_number:'c',event_date:'2022-01-01',score:0,verified_arrows:99,verified_arrow_points:99,division:'Recurve',class_name:'Open'}];
 const a=Q.comparison(rows,'a',{year:'2025',division:'Recurve',class_name:'Open'});
 assert.equal(a.points.length,0);assert.equal(a.baseline.arrows,91);assert.equal(a.baseline.average,100/91);assert.equal(a.baseline.members,2);
 const b=Q.comparison(rows,'a',{year:'2020',division:'Recurve',class_name:'Open'});assert.deepEqual(a.baseline,b.baseline);
 assert.equal(Q.comparison([...rows,rows[0]],'a').baseline.arrows,91);
});
const result={result_id:'r',member_number:'a',event_key:'e',event_date:'2020-01-01',score:20,round_name:'R',division:'Recurve',class_name:'Open',verified_arrows:3,verified_arrow_points:20};
const card={card_id:'c',member_number:'a',event_key:'e',event_date:'2020-01-01'};
const end={end_id:'end',card_id:'c',round_name:'R',verification:'Verified',arrow_1:'X',arrow_2:'M',arrow_3:'10',arrow_4:null,arrow_5:'',arrow_6:null};
test('reconciliation preserves M, X and blanks and deduplicates only stable IDs',()=>{
 const [r]=Q.reconcile([result],[card],[end,end]);assert.equal(r.arrows,3);assert.equal(r.points,20);assert.equal(r.misses,1);assert.equal(r.xs,1);assert.equal(r.blanks,3);assert.equal(r.status,'reconciled');
 assert.equal(Q.arrow(''),null);assert.equal(Q.arrow(null),null);assert.equal(Q.arrow('?'),null);
});
test('unknown marks, missing arrows, duplicate rounds and mixed bow types require review',()=>{
 for(const [rows,ends] of [[[result],[{...end,arrow_3:'?'}]],[[result],[{...end,arrow_3:''}]],[[result,{...result,result_id:'r2'}],[end]],[[result,{...result,result_id:'r2',division:'Compound'}],[end]]]){
  assert.equal(Q.reconcile(rows,[card],ends)[0].status,'review');
 }
 assert.equal(Q.reconcile([{...result,score:0}],[card],[end])[0].status,'review');
});
test('source identity normalizes query ordering and rejects external hosts',()=>{
 assert.equal(Q.canonicalSource('https://www.archersdiary.com/Scorecard.aspx?B=2&ID=1#x'),Q.canonicalSource('https://archersdiary.com/scorecard.aspx?id=1&b=2'));
 assert.equal(Q.canonicalSource('javascript:alert(1)'),'');assert.equal(Q.canonicalSource('https://evil.invalid/scorecard'),'');
});
test('candidate matching requires exact IDs or reviewed aliases; collisions stay manual',()=>{
 const issue={scorecard_url:'https://archersdiary.com/Scorecard.aspx?id=1',event_id:'s',event_date:'2020-01-01',member_name:'Alias'};
 const events=[{event_key:'e',event_id:'s',event_date:'2020-01-01'}],members=[{member_number:'a'}],aliases=[{member_number:'a',source_alias:'Alias'}];
 const exact=Q.matchCandidate(issue,events,members,[],[],aliases);assert.equal(exact.conflicts.length,0);
 assert.equal(Q.matchCandidate(issue,events,members,[]).member,null);
 assert.match(Q.matchCandidate(issue,[...events,events[0]],members,[],[],aliases).conflicts.join(' '),/collision/);
 assert.equal(Q.matchCandidate(issue,events,members,[{scorecard_url:issue.scorecard_url}],[],aliases).duplicate,true);
});
test('classification retains original division and does not infer from round',()=>{
 let [r]=Q.classifications([result]);assert.equal(r.division,'Recurve');assert.equal(r.bow_type,'Recurve');assert.equal(r.competition_division,null);
 const mapping={mapping_id:'v',event_key:'e',round_name:'R',effective_from:'2019-01-01',competition_division:'Open Competition',enabled:true};
 [r]=Q.classifications([result],[mapping]);assert.equal(r.competition_division,'Open Competition');assert.equal(r.division,'Recurve');
 assert.match(Q.classifications([result],[mapping,mapping])[0].classification_conflict,/Conflicting/);
});
test('weights require approved, enabled, exact dimensions and retain raw scores',()=>{
 const dims={round_name:'R',distance:'20',competition_division:'Open Competition',class_name:'Open',bow_type:'Recurve',arrow_count:'3',target_face:'80'};
 const c={config_id:'v1',dimensions:dims,round_maximum:30,coefficient:1.2,enabled:true,effective_from:'2019-01-01',source_reference:'Synthetic test only',reason:'Approved fixture rule'};
 const r={...result,...dims};const metric=Q.weighted(r,c);assert.equal(metric.raw_score,20);assert.equal(metric.weighted_points,24);assert.equal(metric.denominator,30);
 for(const invalid of [{...c,enabled:false},{...c,coefficient:null},{...c,source_reference:''},{...c,effective_from:'2021-01-01'}])assert.equal(Q.weighted(r,invalid),null);
 assert.equal(Q.weighted({...r,target_face:'40'},c),null);assert.equal(r.score,20);
});
test('effective-date successors preserve historical assignments and disabled reversals',()=>{
 const original={mapping_id:'v1',event_key:'e',round_name:'R',effective_from:'2010-01-01',competition_division:'Original',enabled:true};
 const corrected={mapping_id:'v2',supersedes:'v1',event_key:'e',round_name:'R',effective_from:'2021-01-01',competition_division:'Corrected',enabled:true};
 assert.equal(Q.classifications([{...result,event_date:'2020-01-01'}],[original,corrected])[0].competition_division,'Original');
 assert.equal(Q.classifications([{...result,event_date:'2021-01-01'}],[original,corrected])[0].competition_division,'Corrected');
 assert.equal(Q.classifications([{...result,event_date:'2021-01-01'}],[original,{...corrected,enabled:false}])[0].competition_division,null);
});
test('all catalogue rules receive implementation, coverage, count and zero explanation',()=>{
 const rules=Array.from({length:120},(_,i)=>({milestone_id:'SWFA-'+String(i+1).padStart(3,'0'),milestone_name:'Fixture',required_data:'Event results',unlock_rule:'Fixture definition'}));
 const report=Q.milestoneAudit({milestone_catalogue:rules,results:[]});assert.equal(report.length,120);
 for(const r of report){assert.ok(r.implementation_status);assert.equal(r.qualifying_members,0);assert.ok(r.zero_reason);assert.equal(r.source_coverage.result_rows,0);}
});
test('precision evidence requires reconciled expanded marks and ambiguous rules remain pending',()=>{
 const rules=[{milestone_id:'SWFA-041',threshold:1},{milestone_id:'SWFA-042',threshold:1}];
 const data={meta:{snapshot_through:'2020-01-01'},results:[result],scorecards:[card],ends:[end],milestone_catalogue:rules};
 const evidence=Q.additionalMilestoneEvidence(data);assert.ok(evidence.some(e=>e.milestone_id==='SWFA-041'));assert.ok(!evidence.some(e=>e.milestone_id==='SWFA-042'));
 assert.equal(Q.additionalMilestoneEvidence({...data,ends:[{...end,arrow_3:'?'}]}).length,0);
});
