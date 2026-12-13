import {signIn} from './source/auth.mjs';
import {reviewDigest,privateReviewSummary} from './source/calculation-review.mjs';
const run=process.env.QUIVER_CALC_RUN_ID,action=process.env.QUIVER_CALC_ACTION||'review';
if(!run||!['review','publish'].includes(action))throw Error('A run ID and review/publish action are required');
const response=await fetch('https://swfa.jesicat.online/api/config');
if(!response.ok)throw Error('Configuration unavailable');
const c=await response.json();
if(c.supabaseUrl!=='https://rvflotbyhkxymmvyhpgo.supabase.co')throw Error('Unexpected database');
const rpc=await signIn({url:c.supabaseUrl,anonKey:c.supabaseAnonKey,email:process.env.QUIVER_BOT_EMAIL,password:process.env.QUIVER_BOT_PASSWORD});
const review=await rpc('quiver_review_attendance_run',{p_run:run});
console.log(JSON.stringify(privateReviewSummary(review)));
if(action==='publish'){
 if(review.rule_version!=='attendance-positive-baseline-v2')throw Error('Baseline v1 includes pre-first-attendance no-shows; deploy and stage baseline v2 before publication');
 const expected=process.env.QUIVER_CALC_REVIEW_DIGEST;
 if(!/^[a-f0-9]{64}$/.test(expected??'')||reviewDigest(review)!==expected)throw Error('Review digest is missing or changed; inspect a fresh review');
 const id=await rpc('quiver_publish_attendance_run',{p_run:run,p_source:review.source_version,p_rule:review.rule_version});
 const status=await rpc('quiver_calculation_status',{p_run:run});
 if(status.run?.status!=='published')throw Error('Publication verification failed');
 console.log(JSON.stringify({published_run:id,status:status.run.status,legacy:status.legacy}));
}
