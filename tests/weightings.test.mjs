import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import '../performance-lab.js';
import '../weightings.js';
const W=globalThis.QuiverWeightings;
const row=(extra={})=>({result_id:'r1',member_number:'m1',event_date:'2026-11-01',score:600,round_name:'Newcastle',class_name:'60+',division:'Barebow Recurve',distance_m:20,face:'122 cm',...extra});
const plan=(extra={})=>({from:'2026-01-01',to:'2026-12-31',metric:'score',combine:'largest',rules:[{field:'class_name',value:'60+',factor:1.1}],...extra});
test('a group multiplier previews its effect without mutating source scores',()=>{
 const source=row(),before=JSON.stringify(source),p=W.preview([source],plan());assert.equal(p.rows[0].swfa_rating,660);assert.equal(p.affected,1);assert.equal(JSON.stringify(source),before);assert.match(p.rows[0].explanation,/Age class: 60\+/);
});
test('SWFA Rating is a separate output while score, source rating and %GMB are preserved',()=>{
 const source=row({rating:'55',rating_verified:true,gmb_percent:64,classification:'Source classification'}),before=structuredClone(source);
 const result=W.preview([source],plan({metric:'rating',output_field:'swfa_rating'}));
 assert.equal(result.output_field,'swfa_rating');assert.equal(result.rows[0].swfa_rating,60.50000000000001);
 for(const key of ['score','rating','gmb_percent','classification'])assert.equal(result.rows[0][key],before[key]);
 assert.deepEqual(source,before);assert.equal(result.rows[0].swfa_rating_base_metric,'rating');assert.equal(result.rows[0].swfa_rating_status,'preview');
 assert.throws(()=>W.preview([source],plan({output_field:'score'})),/separate swfa_rating/);
});
test('the source updater invalid-score flag excludes an SWFA Rating calculation',()=>{
 const result=W.preview([row({flagged_invalid:true})],plan());assert.equal(result.rows.length,0);assert.equal(result.excluded,1);
});
test('bow source aliases, distances and face labels match their own groups',()=>{
 for(const [field,value] of [['bow_type','Barebow Recurve'],['distance_m','20'],['face','122 cm']])assert.equal(W.preview([row()],plan({rules:[{field,value,factor:1.2}]})).rows[0].swfa_rating,720);
});
test('multiple matches use the explicitly selected largest or product policy',()=>{
 const p=plan({rules:[{field:'class_name',value:'60+',factor:1.1},{field:'bow_type',value:'Barebow Recurve',factor:1.2}]});assert.equal(W.preview([row()],p).rows[0].factor,1.2);p.combine='multiply';assert.equal(W.preview([row()],p).rows[0].factor,1.32);
});
test('unmatched groups and dates do not alter scores',()=>{
 const p=W.preview([row({class_name:'Open'}),row({result_id:'old',event_date:'2025-12-31'})],plan());assert.equal(p.rows.length,1);assert.equal(p.rows[0].factor,1);assert.equal(p.affected,0);
});
test('blank, invalid, repeated and nonpositive weights stay out of a preview',()=>{
 for(const factor of ['',null,0,-1,'bad',Infinity])assert.throws(()=>W.preview([row()],plan({rules:[{field:'class_name',value:'60+',factor}]})),/multiplier above zero/);
 assert.throws(()=>W.preview([row()],plan({combine:''})),/combine/);assert.throws(()=>W.preview([row()],plan({rules:[]})),/at least one/);
 assert.throws(()=>W.preview([row()],plan({rules:[{field:'class_name',value:'60+',factor:1.1},{field:'class_name',value:'60+',factor:1.2}]})),/same group/);
});
test('rating evidence, partial scores and numeric overflow remain review cases',()=>{
 assert.equal(W.preview([row({rating:'20'})],plan({metric:'rating'})).excluded,1);
 assert.equal(W.preview([row({partial:true})],plan()).rows.length,0);
 assert.throws(()=>W.preview([row()],plan({rules:[{field:'class_name',value:'60+',factor:1e308}]})),/too large/);
});
test('preview integration keeps synthetic staff separate from real user roles',async()=>{
 const source=fs.readFileSync(new URL('../lab-preview.js',import.meta.url),'utf8');let call;
 const ctx=vm.createContext({URLSearchParams,location:{search:'?labDemo=1&labView=lab-rules'},crypto:{randomUUID:()=> 'synthetic-id'},structuredClone,Date,QuiverLabWorkspace:{render:async c=>{call=c;}}});
 vm.runInContext(source,ctx);assert.equal(ctx.QuiverLabDemo.enabled,true);await ctx.QuiverLabDemo.render({view:'lab-rules',content:{},esc:String,notify(){}});assert.equal(call.state.currentRole,'organizer');const p=await call.rpc('quiver_lab_read',{p_kind:'results',p_from:null,p_to:null,p_offset:0});assert.equal(p.rows.length,36);assert.match(p.rows[0].member_name,/Example/);
 const fixture=ctx.QuiverLabDemo.snapshot();assert.equal(fixture.members.length,6);assert.equal(fixture.events.length,6);assert.equal(fixture.scorecards.length,36);assert.equal(fixture.ends.length,540);for(const r of fixture.results){const id='card-'+r.result_id;assert.equal(fixture.ends.filter(e=>e.card_id===id).reduce((n,e)=>n+e.end_score,0),r.score);}
 const off=vm.createContext({URLSearchParams,location:{search:''},Date});vm.runInContext(source,off);assert.equal(off.QuiverLabDemo.enabled,false);
});

test('handicap totals never inflate the separate shooting-performance preview',()=>{
 const source=row({score:720,source_actual_score:600,recorded_score_kind:'adjusted_total'});const p=W.preview([source],plan());assert.equal(p.rows[0].base,600);assert.equal(p.rows[0].swfa_rating,660);assert.equal(source.score,720);
 assert.equal(W.preview([row({score:120,source_actual_score:0,recorded_score_kind:'adjusted_total'})],plan()).rows.length,0);
 assert.equal(W.preview([row({score:720,source_actual_score:null,recorded_score_kind:'adjusted_total'})],plan()).rows.length,0);
});
