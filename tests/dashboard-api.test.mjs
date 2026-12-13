import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),handler=require('../api/dashboard-arrows.js');
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},status(v){this.code=v;return this;},json(v){this.body=v;return this;}};}
test('filtered histogram preserves counts, uses Bow Type aliases and rejects partial source reads',async()=>{
 const old=global.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY;
 process.env.SUPABASE_URL='https://fixture.invalid';process.env.SUPABASE_ANON_KEY='fixture-key';
 const calls=[];let version=1;
 global.fetch=async(raw,options)=>{
  const url=new URL(raw);calls.push({url,options});
  const data=(v,total)=>({ok:true,json:async()=>v,headers:{get:()=>total===undefined?null:'0-'+(v.length-1)+'/'+total}});
  if(url.pathname.endsWith('quiver_data_version'))return data(version);
  if(url.pathname.endsWith('quiver_public_classifications'))return data({bow_types:[{source_division:'R',bow_type:'Recurve',effective_from:'2000-01-01'}]});
  if(url.pathname.endsWith('quiver_results'))return data([{result_id:'r',event_key:'e',event_date:'2020-01-01',member_number:'990001',round_name:'Round',division:'R'}],1);
  if(url.pathname.endsWith('quiver_ends'))return data([{end_id:'end',round_name:'Round',arrow_1:'M',arrow_2:'X',arrow_3:'10',arrow_4:'',arrow_5:null,arrow_6:'?',quiver_scorecards:{event_key:'e',member_number:'990001',event_date:'2020-01-01'}}],1);
  throw Error('Unexpected URL');
 };
 try{
  const r=response();await handler({method:'GET',url:'/api/dashboard-arrows?from=2020-01-01&to=2020-12-31&division=Recurve'},r);
  assert.equal(r.code,200);assert.equal(r.body.bins[0].count,1);assert.equal(r.body.bins[10].count,2);assert.equal(r.body.misses,1);assert.equal(r.body.xs,1);assert.equal(r.body.bins.reduce((a,b)=>a+b.count,0),3);
  const query=calls.find(c=>c.url.pathname.endsWith('quiver_results')).url.searchParams;
  assert.ok(query.getAll('event_date').includes('gte.2020-01-01'));assert.ok(query.getAll('event_date').includes('lte.2020-12-31'));
  assert.equal(query.has('division'),false); // Mapped labels are checked against source evidence after reading.
  version=2;global.fetch=async raw=>{
    if(String(raw).includes('quiver_data_version'))return {ok:true,json:async()=>version++};
    if(String(raw).includes('quiver_public_classifications'))return {ok:true,json:async()=>({bow_types:[]})};
    return {ok:true,json:async()=>[],headers:{get:()=> '0-0/0'}};
  };
  const changed=response();await handler({method:'GET',url:'/api/dashboard-arrows?gender=Female'},changed);assert.equal(changed.code,502);assert.match(changed.body.error,/changed during calculation/);
 }finally{global.fetch=old;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;}
});
test('histogram rejects unsupported methods and invalid date order',async()=>{
 const a=response();await handler({method:'POST',url:'/'},a);assert.equal(a.code,405);
 const oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY;process.env.SUPABASE_URL='https://fixture.invalid';process.env.SUPABASE_ANON_KEY='key';
 try{const b=response();await handler({method:'GET',url:'/?from=2020-12-31&to=2020-01-01'},b);assert.equal(b.code,400);}finally{if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;}
});
test('staff histogram forwards the caller token and does not reuse another caller cache',async()=>{
 const old=global.fetch,oldUrl=process.env.SUPABASE_URL,oldKey=process.env.SUPABASE_ANON_KEY;let reads=0;
 process.env.SUPABASE_URL='https://fixture-auth.invalid';process.env.SUPABASE_ANON_KEY='fixture';
 global.fetch=async(url,options)=>{assert.match(options.headers.authorization,/^Bearer fixture-[ab]$/);if(String(url).includes('quiver_results'))reads++;let body=String(url).includes('quiver_data_version')?100:String(url).includes('quiver_public_classifications')?{bow_types:[]}:[];return{ok:true,json:async()=>body,headers:{get:()=> '0-0/0'}};};
 try{for(const token of ['a','b']){const out=response();await handler({method:'GET',url:'/api/dashboard-arrows',headers:{authorization:'Bearer fixture-'+token}},out);assert.equal(out.code,200);}assert.equal(reads,2);}
 finally{global.fetch=old;if(oldUrl===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=oldUrl;if(oldKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=oldKey;}
});
