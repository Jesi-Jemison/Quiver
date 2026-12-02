import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRegistry, evaluateDependencies, affectedMetrics } from '../scripts/metric-dependencies.mjs';
const snapshot = { sourceVersion: 's1', policyVersion: 'p1', implementationVersion: 'i1' };
const rule = { key: 'rating', system: 'swfa_rating', version: '1', dependencies: [{ key: 'face', version: '1', route: 'historical_infill', requireComplete: true }] };
test('observed zero is valid; missing facts cannot calculate', () => {
  assert.equal(evaluateDependencies(rule, 'event:1', {face:{value:0,complete:true,sourceVersion:'s1'}}, snapshot).canCalculate,true);
  const result=evaluateDependencies(rule,'event:1',{},snapshot);
  assert.equal(result.state,'missing_evidence'); assert.equal(result.canCalculate,false);
  assert.equal(result.repairs[0].route,'historical_infill');
  assert.deepEqual(result,evaluateDependencies(rule,'event:1',{},snapshot));
});
test('sample, conflict and stale checks gate independently', () => {
  const r={...rule,dependencies:[{...rule.dependencies[0],minimumSample:3}]};
  const fact={value:50,complete:true,sourceVersion:'s1',sample:2};
  assert.equal(evaluateDependencies(r,'member:1',{face:fact},snapshot).state,'insufficient_evidence');
  assert.equal(evaluateDependencies(r,'member:1',{face:{...fact,conflicting:true}},snapshot).state,'conflicting_evidence');
  assert.equal(evaluateDependencies(r,'member:1',{face:{...fact,sourceVersion:'old'}},snapshot).state,'stale');
});
test('ranking policy invalidation does not touch ratings or unrelated milestones', () => {
  const registry=validateRegistry([rule,{key:'annual',system:'shirewood_ranking',version:'1',dependencies:[]},{key:'pb',system:'milestones',version:'1',dependencies:[]},{key:'annual_award',system:'milestones',version:'1',dependencies:[],upstream:['annual']}]);
  assert.deepEqual(affectedMetrics(registry,['annual']),['annual','annual_award']);
  assert.throws(()=>validateRegistry([{...rule,upstream:['rating']}]),/cycle/);
  assert.throws(()=>validateRegistry([{...rule,upstream:['unknown']}]),/Unknown/);
});
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
test('coverage UI evaluates as Data Mage, reads as staff, and never publishes metrics', async()=>{
 const window={}; vm.runInNewContext(readFileSync(new URL('../coverage-dependencies.js',import.meta.url),'utf8'),{window,Date,document:{createElement(){return {addEventListener(){}};}}});
 for(const isDataMage of [true,false]){
  const calls=[],control={addEventListener(){}};
  const target={append(){},isConnected:true,innerHTML:'',querySelector(){return control;}};
  await window.QuiverDependencies.render({target,isDataMage,year:2026,esc:String,rpc:async(name)=>{calls.push(name);return {metrics:[],issues:[]};}});
  assert.deepEqual(calls,isDataMage?['quiver_evaluate_dependencies','quiver_dependency_status']:['quiver_dependency_status']);
  assert.match(target.innerHTML,/No evidence evaluation/);
 }
 assert.match(readFileSync(new URL('../index.html',import.meta.url),'utf8'),/src="\/coverage-dependencies.js/);
});
