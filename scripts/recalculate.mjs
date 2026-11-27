// Local/manual path while Actions is unavailable. Uses a signed-in Data Mage
// access token in environment, never a service-role key or browser bypass.
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createInterface} from 'node:readline/promises';
const [url,key,token]=['SUPABASE_URL','SUPABASE_ANON_KEY','QUIVER_MAGE_ACCESS_TOKEN'].map(k=>process.env[k]);
if(!url||!key||!token)throw Error('Set SUPABASE_URL, SUPABASE_ANON_KEY and QUIVER_MAGE_ACCESS_TOKEN in your local environment.');
const args=process.argv.slice(2),publish=args.includes('--publish'),out=args.find(a=>a.startsWith('--out='))?.slice(6)||'.private-data/recalculation-dry-run.json';
async function rpc(name,payload){
 const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(payload)});
 if(!response.ok)throw Error((await response.json()).message||'RPC failed');return response.json();
}
const report=await rpc('quiver_build_calculation_report',{});
await mkdir(path.dirname(out),{recursive:true});
await writeFile(out,JSON.stringify(report,null,2));
console.log('Dry-run saved to '+out+'; source version '+report.source_version+'. Raw scores unchanged.');
if(publish){
 const queue=await rpc('quiver_intelligence_queue',{}),job=queue.jobs.find(j=>j.source_version===report.source_version&&j.calculation_version===report.calculation_version&&j.status!=='completed');
 if(!job)throw Error('No unpublished job matches this source version.');
 const row={change_id:crypto.randomUUID(),job_id:job.job_id,expected_source_version:report.source_version,reason:'Manual reviewed dry-run and complete derived version publication'};
 const review=await rpc('quiver_prepare_admin_change',{p_table:'quiver_recalculation_changes',p_operation:'save',p_key:row.change_id,p_row:row});
 const input=createInterface({input:process.stdin,output:process.stdout});
 try{
  if((await input.question('Review '+out+' and the proposed change. Type REVIEWED to continue: '))!=='REVIEWED')throw Error('Cancelled before review.');
  await rpc('quiver_review_admin_change',{p_request:review.request_id});
  const confirmation=await input.question('Type '+review.phrase+' to publish: ');
  try{await rpc('quiver_commit_admin_change',{p_request:review.request_id,p_confirmation:confirmation});}
  catch(error){await rpc('quiver_log_recalculation_retry',{p_job:job.job_id,p_error:error.message});throw error;}
  console.log('Published one complete derived version.');
 }finally{input.close();}
}
