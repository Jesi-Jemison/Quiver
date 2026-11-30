import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runWorker } from '../scripts/ingest-worker.mjs';
test('pilot worker refuses production before sending credentials',async()=>{
 let calls=0;await assert.rejects(runWorker({url:'https://rvflotbyhkxymmvyhpgo.supabase.co',key:'synthetic',fetcher:async()=>{calls++;}}),/separate approved test database/);assert.equal(calls,0);
});
test('worker archives a page and publishes only private observations under its lease',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'quiver-worker-')),bodies=[];
 const fetcher=async(url,options={})=>{
  if(url.endsWith('quiver_ingest_claim'))return new Response(JSON.stringify({run_id:'synthetic-run',lease_token:'synthetic-lease',scope:{mode:'latest-three'}}));
  if(url.includes('/quiver_events?'))return new Response(JSON.stringify([{event_key:'e',event_date:'2020-01-01',results_url:'https://archersdiary.com/ViewResults.aspx?id=synthetic'}]));
  if(url.endsWith('quiver_ingest_finish')){bodies.push(JSON.parse(options.body));return new Response('null');}
  if(url.startsWith('https://archersdiary.com/'))return new Response('<h2>DIV 1 Grange</h2><table><tr><td>Synthetic</td><td>0</td></tr></table>',{headers:{'content-type':'text/html'}});
  throw Error('Unexpected endpoint');
 };
 try{const result=await runWorker({url:'https://review.example.invalid',key:'synthetic',directory:dir,fetcher});assert.equal(result.status,'successful');assert.equal(bodies[0].p_lease,'synthetic-lease');assert.equal(bodies[0].p_observations[0].grain,'source_page');assert.equal(bodies[0].p_observations[0].payload.status,'captured-unmapped');assert.equal(bodies[0].p_observations[0].payload.body,undefined);}
 finally{await rm(dir,{recursive:true,force:true});}
});
