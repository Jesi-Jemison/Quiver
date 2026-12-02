/* Staff-only evidence readiness; never publishes a rating or awards a milestone. */
(function(root){
 'use strict';
 async function render(ctx){
  const {target,isDataMage,rpc,esc,year=new Date().getFullYear()}=ctx;
  target.innerHTML='<h2>Metric evidence and repair work</h2><p>Checking readiness separately from calculated values...</p>';
  let selected=year,request=0;
  async function load(refresh=false){
   const ticket=++request;
   target.innerHTML='<h2>Metric evidence and repair work</h2><p role="status">Checking '+selected+' evidence...</p>';
   try{
    if(refresh&&isDataMage)await rpc('quiver_evaluate_dependencies',{p_year:selected});
    const report=await rpc('quiver_dependency_status',{p_year:selected});
    if(ticket!==request||!target.isConnected)return;
    target.innerHTML='<h2>Metric evidence and repair work</h2><p>Readiness checks do not publish ratings, rankings or awards. Unknown values remain missing. Each system retains its own policies and publication history.</p><label>Evidence year<select id="dependency-year">'+Array.from({length:year-2013},(_,i)=>year-i).map(y=>'<option value="'+y+'" '+(y===selected?'selected':'')+'>'+y+'</option>').join('')+'</select></label>'+(isDataMage?'<button type="button" id="dependency-refresh" class="secondary-button">Recheck evidence and queue repairs</button>':'')+
     '<div class="table-scroll"><table><thead><tr><th>System</th><th>Readiness</th><th>Evidence</th></tr></thead><tbody>'+report.metrics.map(m=>'<tr><td>'+esc(m.label)+'</td><td>'+esc(m.stale?'Recheck pending: source changed':m.state.replaceAll('_',' '))+'</td><td>'+m.checks.map(c=>esc(c.key)+': '+(c.evidence.expected===undefined?'':esc(c.evidence.observed)+' / '+esc(c.evidence.expected)+'; ')+esc(c.evidence.reason)).join('<br>')+'</td></tr>').join('')+'</tbody></table></div>'+
     (!report.metrics.length?'<p>No evidence evaluation is recorded for this year yet.</p>':'')+
     '<h3>Repair routing</h3><p>Queued work has not yet been imported or calculated. Development and identity/calendar review require implementation or a recorded decision.</p><ul>'+report.issues.filter(i=>i.state==='open').map(i=>'<li><strong>'+esc(i.dependency)+'</strong>: '+esc(i.reason)+' - '+esc((i.route||'review').replaceAll('_',' '))+' ('+esc(i.job_status||'pending')+')</li>').join('')+'</ul>';
    target.querySelector('#dependency-year').addEventListener('change',e=>{selected=Number(e.target.value);void load(isDataMage);});
    target.querySelector('#dependency-refresh')?.addEventListener('click',()=>void load(true));
    if(isDataMage){
     const all=document.createElement('button');all.type='button';all.className='secondary-button';all.textContent='Check all recorded years';target.append(all);
     all.addEventListener('click',async()=>{all.disabled=true;try{for(let i=0;i<5;i++){const batch=await rpc('quiver_process_dependency_scans',{p_limit:3});if(!batch.pending)break;}await load(false);}catch(error){all.disabled=false;all.textContent='Retry remaining archive checks';}});
    }
   }catch(error){if(ticket===request&&target.isConnected){target.innerHTML='<h2>Metric evidence could not load</h2><p>No readiness or zero value is assumed. Retry this section.</p><button class="secondary-button" type="button">Retry evidence checks</button>';target.querySelector('button').addEventListener('click',()=>void load(isDataMage));}}
  }
  await load(isDataMage);
 }
 root.QuiverDependencies={render};
})(window);
