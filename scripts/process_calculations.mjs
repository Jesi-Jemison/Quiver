// Bounded, resumable attendance worker. Does not publish or supersede jobs.
import {signIn} from './source/auth.mjs';
import {sydneyToday} from './source/dates.mjs';
const max=Number(process.env.QUIVER_CALC_MAX_TASKS||650);
if(!Number.isInteger(max)||max<1||max>1000)throw Error('QUIVER_CALC_MAX_TASKS must be 1-1000');
const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_ANON_KEY;
const asOf=process.env.QUIVER_CALC_AS_OF||sydneyToday();
if(!url||!key)throw Error('Set SUPABASE_URL and SUPABASE_ANON_KEY');
const rpc=await signIn({url,anonKey:key,email:process.env.QUIVER_BOT_EMAIL,password:process.env.QUIVER_BOT_PASSWORD});
const run=process.env.QUIVER_CALC_RUN_ID||await rpc('quiver_start_attendance_run',{p_as_of:asOf});
console.log(JSON.stringify({run_id:run,max_tasks:max}));
for(let i=0;i<max;i++){
 const claim=await rpc('quiver_claim_calculation',{p_run:run});
 if(claim.state!=='running'){
  console.log(JSON.stringify({state:claim.state,processed:i,
   ...(claim.failed_tasks==null?{}:{failed_tasks:claim.failed_tasks}),
   ...(claim.blocked_tasks==null?{}:{blocked_tasks:claim.blocked_tasks})}));
  break;
 }
 try{
  const result=await rpc('quiver_process_calculation',{p_task:claim.task_id,p_lease:claim.lease_token});
  console.log(JSON.stringify({state:result.state,elapsed_ms:result.elapsed_ms}));
  if(result.state!=='ready')break;
 }catch(error){
  // Separate request: survives rollback/cancellation of the calculation.
  await rpc('quiver_fail_calculation',{p_task:claim.task_id,p_lease:claim.lease_token,p_code:'CLIENT_REQUEST_FAILED',p_error:String(error.message).slice(0,1000)}).catch(()=>{});
  throw error;
 }
}

const status=await rpc('quiver_calculation_status',{p_run:run});
console.log(JSON.stringify({run_id:run,run_status:status.run?.status,tasks:status.tasks,source_version:status.source_version,run_source_version:status.run?.source_version}));

if(status.run?.status==="review"){
 const {privateReviewSummary}=await import("./source/calculation-review.mjs");
 const review=await rpc("quiver_review_attendance_run",{p_run:run});
 console.log(JSON.stringify(privateReviewSummary(review)));
}
