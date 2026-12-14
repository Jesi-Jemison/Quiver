/* Data Mage review queue: items the entry writer and capture parser held back for a human. */
(function(root){
 'use strict';
 async function render(ctx){
  const {target,rpc,esc}=ctx;
  let status='open';
  async function draw(message){
   let data;
   try{data=await rpc('quiver_review_queue',{p_status:status,p_limit:200});}catch{target.innerHTML='<h2>Review queue</h2><p>The review queue is unavailable.</p>';return;}
   const counts=Object.entries(data.counts||{}).map(([k,n])=>esc(k)+' '+esc(n)).join(' · ')||'nothing';
   const fmt=v=>v?new Date(v).toLocaleDateString('en-AU',{timeZone:'Australia/Sydney'}):'';
   target.innerHTML='<h2>Review queue</h2><p>Held back for a person to check. Names are not shown here. '+(status==='open'?'Open':status[0].toUpperCase()+status.slice(1))+': '+counts+'.</p>'+
    '<p><label>Show <select id="rq-status">'+['open','resolved','dismissed'].map(s=>'<option value="'+s+'"'+(s===status?' selected':'')+'>'+s+'</option>').join('')+'</select></label></p>'+
    (message?'<p role="status">'+esc(message)+'</p>':'')+
    '<div class="table-scroll"><table><thead><tr><th>Raised</th><th>Event</th><th>Kind</th><th>Detail</th><th></th></tr></thead><tbody>'+
    ((data.items||[]).map(i=>'<tr><td>'+esc(fmt(i.created_at))+'</td><td>'+esc(i.event_title||'')+' '+esc(fmt(i.event_date))+'</td><td>'+esc(i.kind)+'</td><td><code>'+esc(JSON.stringify(i.detail||{}).slice(0,160))+'</code></td><td>'+
      (status==='open'?'<button type="button" class="secondary-button" data-id="'+esc(i.item_id)+'" data-to="resolved">Resolve</button> <button type="button" class="secondary-button" data-id="'+esc(i.item_id)+'" data-to="dismissed">Dismiss</button>':'<button type="button" class="secondary-button" data-id="'+esc(i.item_id)+'" data-to="open">Reopen</button>')+'</td></tr>').join('')||'<tr><td colspan="5" class="empty-row">Nothing here.</td></tr>')+'</tbody></table></div>';
   target.querySelector('#rq-status').addEventListener('change',e=>{status=e.target.value;draw('');});
   target.querySelectorAll('button[data-id]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{await rpc('quiver_resolve_review',{p_item:b.dataset.id,p_status:b.dataset.to});await draw('Updated.');}catch{await draw('Could not update that item.');}}));
  }
  await draw('');
 }
 root.QuiverReviewQueue={render};
})(window);
