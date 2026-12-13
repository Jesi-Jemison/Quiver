/* Staff-only "Fetch now": queues a check for registrations and new results. The automation account runs it
   within about 10 minutes. Visible only to Organisers and Data Mages (the rpc refuses everyone else). */
(function(root){
 'use strict';
 const labels={pending:'Waiting for the automation to pick it up',running:'Running now',done:'Finished',failed:'Failed'};
 async function render(ctx){
  const {target,rpc,esc,fetchNow}=ctx;
  async function draw(message){
   let rows=[];
   try{rows=await rpc('quiver_source_refresh_status',{});}catch{target.innerHTML='<h2>Fetch from Archer\'s Diary</h2><p>Refresh status is unavailable.</p>';return;}
   const busy=rows.some(r=>r.status==='pending'||r.status==='running');
   const fmt=v=>v?new Date(v).toLocaleString('en-AU',{timeZone:'Australia/Sydney'}):'';
   target.innerHTML='<h2>Fetch from Archer\'s Diary</h2><p>Checks who has registered for upcoming events and looks for new or corrected results. It only adds records and holds score changes for review. Requests are picked up about every 10 minutes.</p>'+
    '<button type="button" class="primary-button" id="source-refresh-now"'+(busy?' disabled':'')+'>'+(busy?'Fetch queued':'Fetch now')+'</button>'+
    (message?'<p role="status">'+esc(message)+'</p>':'')+
    (rows.length?'<div class="table-scroll"><table><thead><tr><th>Requested</th><th>Status</th><th>Added</th><th>Held for review</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(fmt(r.requested_at))+'</td><td>'+esc(labels[r.status]||r.status)+(r.summary?.stopped?' ('+esc(r.summary.stopped)+')':'')+(r.summary?.error?' ('+esc(r.summary.error)+')':'')+'</td><td>'+esc(r.summary?.written??'')+'</td><td>'+esc(r.summary?.held??'')+'</td></tr>').join('')+'</tbody></table></div>':'<p>No refresh has been requested yet.</p>');
   target.querySelector('#source-refresh-now')?.addEventListener('click',async e=>{
    e.target.disabled=true;
    try{if(fetchNow){const s=await fetchNow();if(s==='started'){await draw('Fetch started. It runs now and takes a few minutes; reopen this page to see the result.');return;}}const r=await rpc('quiver_request_source_refresh',{});await draw(r.already_queued?'A refresh is already queued.':'Fetch queued. This page updates when you reopen it.');}
    catch(error){await draw(String(error.message||'').includes('55000')?'A refresh finished a moment ago. Try again in a few minutes.':'Refresh could not be requested.');}
   });
  }
  await draw('');
 }
 root.QuiverSourceRefresh={render};
})(window);
