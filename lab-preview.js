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
const state={session:{user:{id:'synthetic-demo'}},currentRole:'organizer',view:'lab-performance',data:{localMode:false,meta:{snapshot_through:'2026-11-22'}}};
const content=document.querySelector('#content');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function notify(message){document.querySelector('#demo-toast').textContent=message;}
async function rpc(name,p){
 if(name==='quiver_lab_read'){
  const datasets={results,events,cards,quality,runs,policies};let rows=datasets[p.p_kind]||[];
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
async function render(){await globalThis.QuiverLabWorkspace.render({state,content,esc,rpc,notify});}
content.addEventListener('click',e=>{const button=e.target.closest('[data-action="view"]');if(button){state.view=button.dataset.view;history.replaceState(null,'','#'+state.view);void render();window.scrollTo({top:0,behavior:'smooth'});}});
if(/^#lab-(imports|performance|league|awards|handicaps|rules)$/.test(location.hash))state.view=location.hash.slice(1);
void render();
})();
