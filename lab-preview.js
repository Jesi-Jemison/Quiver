/* Public synthetic demo. No credentials, production queries or network mutations. */
(function(){
'use strict';
const dates=['2026-06-21','2026-07-19','2026-08-16','2026-09-20','2026-10-18','2026-11-22'];
const archers=[
{member:'900001',name:'Alex Example',bow:'Recurve',gender:'Female',class_name:'Open',round:'Newcastle',distance:20},
{member:'900002',name:'Morgan Example',bow:'Recurve',gender:'Male',class_name:'Open',round:'Newcastle',distance:20},
{member:'900003',name:'Taylor Example',bow:'Barebow Recurve',gender:'Female',class_name:'60+',round:'Darwin',distance:40},
{member:'900004',name:'Casey Example',bow:'Compound',gender:'Male',class_name:'Open',round:'Grange',distance:60},
{member:'900005',name:'Jordan Example',bow:'Recurve',gender:'Source unknown',class_name:'Under 16',round:'Newcastle',distance:20},
{member:'900006',name:'Riley Example',bow:'Recurve',gender:'Female',class_name:'Open',round:'Newcastle',distance:20}
];
const events=dates.map((date,i)=>({event_key:'demo-event-'+i,event_name:'Sample club shoot '+(i+1),event_date:date,league_status:i===5?'unreviewed':'league',review_version:null}));
const results=events.flatMap((event,i)=>archers.map((a,j)=>{
const score=390+j*37+i*(12+j*2),rating=Number((18+j*4+i*1.6).toFixed(1));
return{result_id:event.event_key+'-'+a.member,event_key:event.event_key,event_name:event.event_name,event_date:event.event_date,member_number:a.member,member_name:a.name,score,status:'Attended',division:a.bow,bow_type:a.bow,gender:a.gender,class_name:a.class_name,round_name:a.round,discipline:'Outdoor target',distance_m:a.distance,face:'122 cm',club_division:a.distance===20?'DIV 3':a.distance===40?'DIV 2':'DIV 1',verified_arrows:90,verified_arrow_points:score,rating,rating_verified:true,gmb_percent:Number((rating/80*100).toFixed(2)),classification:'Demo source value'};
}));
const cards=results.map(r=>({card_id:'card-'+r.result_id,member_number:r.member_number,event_key:r.event_key,event_date:r.event_date,total:r.score,confirmed:true,partial:false}));
const quality=[{issue_id:'demo-heading',issue:'Section heading needs club division review',event_date:'2026-11-22',evidence:'Example: DIV 3 Newcastle is retained as source evidence.'},{issue_id:'demo-face',issue:'Target face not recorded',event_date:'2026-10-18',evidence:'Missing is kept separate from inferred reference values.'},{issue_id:'demo-card',issue:'Partial scorecard needs review',event_date:'2026-09-20',evidence:'Earlier complete observations remain available.'}];
const runs=[{run_id:'demo-run-complete',status:'successful',attempts:1,created_at:'2026-11-22T08:30:00+11:00',finished_at:'2026-11-22T08:31:00+11:00',error_code:null,report:{pages:8,publication:'Private source review only'}},{run_id:'demo-run-partial',status:'partial',attempts:1,created_at:'2026-11-15T08:30:00+11:00',finished_at:'2026-11-15T08:31:00+11:00',error_code:null,report:{pages:5,review_cases:1}}];
const policies=[];
function snapshot(){
 const ends=[],scorecards=[];
 for(const r of results){let cumulative=0;const marks=Array.from({length:90},(_,i)=>Math.floor(r.score/90)+(i<r.score%90?1:0));
  const id='card-'+r.result_id;scorecards.push({card_id:id,member_number:r.member_number,member_name:r.member_name,event_key:r.event_key,event_date:r.event_date,event_name:r.event_name,reported_end_count:15,expanded_end_count:15,verified_end_count:15,ends_needing_review:0,scorecard_urls:[],link_method:'Fictional preview data'});
  for(let e=0;e<15;e++){const values=marks.slice(e*6,e*6+6),sum=values.reduce((a,b)=>a+b,0);cumulative+=sum;const end={end_id:id+'-end-'+e,card_id:id,member_number:r.member_number,round_name:r.round_name,distance:String(r.distance_m),target:'WA 122 cm',end_number:e+1,end_score:sum,cumulative_score:cumulative,average:sum/6,verification:'Verified',line_number:e+1};values.forEach((v,i)=>end['arrow_'+(i+1)]=String(v));ends.push(end);}
 }
 const members=archers.map(a=>{const own=results.filter(r=>r.member_number===a.member),points=own.reduce((n,r)=>n+r.score,0),distribution={};for(const e of ends.filter(e=>e.member_number===a.member))for(let i=1;i<=6;i++)distribution[e['arrow_'+i]]=(distribution[e['arrow_'+i]]||0)+1;return{member_number:a.member,name:a.name,original_name:a.name,activity_status:'Active',lifetime_attended_events:6,registered_no_shows:0,first_attended:dates[0],last_attended:dates[5],last_division:a.bow,most_common_division:a.bow,last_class:a.class_name,last_gender:a.gender,last_round:a.round,verified_arrows:540,average_arrow_score:points/540,overall_accuracy:points/5400,accuracy_percent:points/54,verified_x:0,score_distribution:distribution,source_kind:'Fictional preview data'};});
 return {meta:{snapshot_through:'2026-11-22',member_count:6},localMode:true,members,events:events.map(e=>({...e,registered_count:6,attended_count:6,no_show_count:0,divisions:{Recurve:4,'Barebow Recurve':1,Compound:1},rounds:{Newcastle:4,Darwin:1,Grange:1}})),results:structuredClone(results),scorecards,ends,milestone_catalogue:[],milestones:[],coverage:[{year:'2026',captured_event_records:6,events_with_results:6,result_rows:36,positive_result_rows:36,scorecards:36,expanded_ends:540}],growth_monthly:[],growth_yearly:[],source_urls:[],data_quality:structuredClone(quality)};
}
const state={session:{user:{id:'synthetic-demo'}},currentRole:'organizer',view:'lab-performance',data:{localMode:false,meta:{snapshot_through:'2026-11-22'}}};
let content,esc,notify;
async function rpc(name,p){
 if(name==='quiver_lab_read'||name==='quiver_swfa_rating_inputs'){
  const datasets={results,events,cards,quality,runs,policies};let rows=datasets[name==='quiver_swfa_rating_inputs'?'results':p.p_kind]||[];
  if(p.p_from)rows=rows.filter(r=>!r.event_date||r.event_date>=p.p_from);
  if(p.p_to)rows=rows.filter(r=>!r.event_date||r.event_date<=p.p_to);
  return{rows:structuredClone(rows.slice(p.p_offset,p.p_offset+250)),total:rows.length,next_offset:p.p_offset+250<rows.length?p.p_offset+250:null};
 }
 if(name==='quiver_ingest_request'){
  const id='demo-run-'+(runs.length+1);runs.unshift({run_id:id,status:'queued',attempts:0,created_at:new Date().toISOString(),report:{demo:true,message:'Sample queue only; no source collection occurs'}});
  notify('Demo request added. Use Refresh run status to see it.');return id;
 }
 if(name==='quiver_lab_review_event'){
  const event=events.find(e=>e.event_key===p.p_event);
  if(event.review_version!==p.p_expected)throw Error('Demo review changed. Reload this section.');
  event.league_status=p.p_status;event.review_version=crypto.randomUUID();notify('Demo event flag saved for this page session.');return event.review_version;
 }
 if(name==='quiver_lab_save_draft'){
  const id=crypto.randomUUID();policies.unshift({version_id:id,kind:p.p_kind,payload:p.p_payload,status:'preview',reason:p.p_reason,source_reference:p.p_source});
  notify('Demo draft saved for this page session.');return id;
 }
 throw Error('Unsupported demo operation');
}
const params=new URLSearchParams(location.search),requested=params.get('labView');
globalThis.QuiverLabDemo={
 snapshot,
 enabled:params.get('labDemo')==='1',
 initialView:/^lab-(imports|performance|league|awards|handicaps|rules)$/.test(requested||'')?requested:'lab-rules',
 async render(ctx){content=ctx.content;esc=ctx.esc;notify=ctx.notify;state.view=ctx.view;await globalThis.QuiverLabWorkspace.render({state,content,esc,rpc,notify});}
};
})();
