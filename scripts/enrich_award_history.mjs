import{readFile,writeFile,mkdir}from'node:fs/promises';import{createHash}from'node:crypto';import{parseHtml}from'./source/html.mjs';import{Session}from'./source/fetch.mjs';import{parseAwardsPage}from'./source/awards.mjs';import{nameKey,displayName}from'./source/names.mjs';import{eventGuid}from'./source/hash.mjs';
if(!process.argv.includes('--apply'))throw Error('Explicit --apply required');
const root='.private-data/award-enrichment';await mkdir(root,{recursive:true});const cfg=await(await fetch('https://swfa.jesicat.online/api/config')).json();
const ar=await fetch(cfg.supabaseUrl+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:cfg.supabaseAnonKey,'content-type':'application/json'},body:JSON.stringify({email:process.env.QUIVER_BOT_EMAIL,password:process.env.QUIVER_BOT_PASSWORD})});if(!ar.ok)throw Error('Data Mage sign-in failed');const auth=await ar.json();const headers={apikey:cfg.supabaseAnonKey,authorization:'Bearer '+auth.access_token,'content-type':'application/json'};
async function rpc(name,args){const r=await fetch(cfg.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args)});const t=await r.text();if(!r.ok)throw Error(name+': '+r.status+' '+t.slice(0,100));return t?JSON.parse(t):null;}
if(await rpc('quiver_current_role',{})!=='data_mage')throw Error('Data Mage required');
async function all(table,key){const rows=[];for(let i=0;;i+=1000){const r=await fetch(cfg.supabaseUrl+'/rest/v1/'+table+'?select=*&order='+key,{headers:{...headers,range:i+'-'+(i+999)}});if(!r.ok)throw Error('Lookup failed');const page=await r.json();rows.push(...page);if(page.length<1000)return rows;}}
const members=await all('quiver_members','member_number'),events=await all('quiver_events','event_key');const hash=s=>createHash('sha256').update(s).digest('hex');
async function archive(path,body,type='text/html'){const r=await fetch(cfg.supabaseUrl+'/storage/v1/object/quiver-source-archive/'+path,{method:'POST',headers:{...headers,'content-type':type,'x-upsert':'true'},body});if(!r.ok)throw Error('Archive failed '+r.status);}
const report={started:new Date().toISOString(),checked:0,matched:0,rows:0,categories:{},held:[],errors:[],captures:[]};async function checkpoint(){await writeFile(root+'/report.json',JSON.stringify(report));await archive('award-enrichment/report.json',JSON.stringify(report),'application/json');}
const session=new Session({captureDir:root,delayMs:1100});const url='https://archersdiary.com/Awards.aspx';let page=await session.request(url);
for(const member of members){try{
 const name=displayName(member.original_name||member.name);const aliases=new Set([nameKey(name),nameKey(member.name)]);
 const r=await fetch('https://archersdiary.com/services/SiteJSON.asmx/GetAllNamesExtended',{method:'POST',headers:{'content-type':'application/json; charset=utf-8',referer:url},body:JSON.stringify({term:name})});if(!r.ok)throw Error('Source name lookup HTTP '+r.status);const result=await r.json();
 const candidates=(result.d||[]).filter(m=>aliases.has(nameKey(m.Given+' '+m.Surname))&&m.Club==='Shirewood Forest Archers');
 report.checked++;if(candidates.length!==1){report.held.push({member_number:member.member_number,reason:'No unique exact name and club match',candidates:candidates.map(m=>m.ID)});continue;}
 const native=candidates[0],p=parseHtml(page);page=await session.request(url,{form:{...p.hidden,__EVENTTARGET:'memberID',__EVENTARGUMENT:String(native.ID)},referer:url});
 const sha=hash(page);await archive('captures/'+sha+'.html',page);const capture={member_number:member.member_number,source_member_id:String(native.ID),source_url:url,sha256:sha,captured_at:new Date().toISOString()};report.captures.push(capture);await archive('awards/'+member.member_number+'.json',JSON.stringify(capture),'application/json');
 const parsed=parseAwardsPage(page);if(parsed.review.length)report.errors.push({member_number:member.member_number,review:parsed.review});
 const rows=parsed.rows.map(row=>{
  const sourceIds=row.source_links.map(l=>{try{const u=new URL(l);return eventGuid(u.searchParams.get('id')||u.searchParams.get('eid'));}catch{return null;}}).filter(Boolean);
  let es=events.filter(e=>sourceIds.includes(eventGuid(e.event_id)));if(es.length!==1)es=events.filter(e=>e.event_name===row.event_title);
  const event=es.length===1?es[0]:null;
  report.categories[row.category]=(report.categories[row.category]||0)+1;
  return {evidence_id:hash(JSON.stringify([native.ID,row.category,row.source_cells,row.source_links])).slice(0,32),member_number:member.member_number,source_member_id:String(native.ID),category:row.category,label:row.label,event_key:event?.event_key||null,event_title:row.event_title,round_name:row.round_name,score:row.score,issued_text:row.issued_text,issued_date:row.issued_date,issued_year:row.issued_year,issued_confirmed:row.issued_confirmed,record_date:row.record_date,capture_sha256:sha,parser_version:parsed.parser_version,source_table:row.source_table,source_cells:row.source_cells,source_links:row.source_links};
 });
 for(let i=0;i<rows.length;i+=500)await rpc('quiver_capture_award_evidence',{p_member:member.member_number,p_source_member:String(native.ID),p_sha:sha,p_rows:rows.slice(i,i+500)});
 report.matched++;report.rows+=rows.length;
 if(report.checked%10===0){await checkpoint();console.log(JSON.stringify({checked:report.checked,matched:report.matched,rows:report.rows,held:report.held.length,errors:report.errors.length}));}
 }catch(e){report.errors.push({member_number:member.member_number,reason:e.message});await checkpoint();}}
report.finished=new Date().toISOString();await checkpoint();console.log(JSON.stringify({checked:report.checked,matched:report.matched,rows:report.rows,categories:report.categories,held:report.held.length,errors:report.errors.length}));
