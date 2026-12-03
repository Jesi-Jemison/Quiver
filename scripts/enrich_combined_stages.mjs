// Recover dimensions for combined workbook cards and existing unmatched cards.
import{mkdir,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import{parseScorecardHtml}from'./source/scorecard.mjs';import{mapScorecard,scorecardUrls}from'./source/cards.mjs';import{nameKey}from'./source/names.mjs';
if(!process.argv.includes('--apply'))throw Error('Explicit --apply required');
const root='.private-data/combined-stage-enrichment';await mkdir(root,{recursive:true});const cfg=await(await fetch('https://swfa.jesicat.online/api/config')).json();const ar=await fetch(cfg.supabaseUrl+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:cfg.supabaseAnonKey,'content-type':'application/json'},body:JSON.stringify({email:process.env.QUIVER_BOT_EMAIL,password:process.env.QUIVER_BOT_PASSWORD})});if(!ar.ok)throw Error('Sign-in failed');const auth=await ar.json(),headers={apikey:cfg.supabaseAnonKey,authorization:'Bearer '+auth.access_token,'content-type':'application/json'};
async function rpc(name,args){const r=await fetch(cfg.supabaseUrl+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args)}),text=await r.text();if(!r.ok)throw Error(name+': '+text.slice(0,200));return text?JSON.parse(text):null;}
async function all(table,key){let rows=[];for(let i=0;;i+=1000){const r=await fetch(cfg.supabaseUrl+'/rest/v1/'+table+'?select=*&order='+key,{headers:{...headers,range:i+'-'+(i+999)}});if(!r.ok)throw Error('Read failed');const page=await r.json();rows.push(...page);if(page.length<1000)return rows;}}
const cards=await all('quiver_scorecards','card_id'),results=await all('quiver_results','result_id'),staged=new Set((await all('quiver_scorecard_stages','stage_id')).map(s=>s.card_id));
const hash=s=>createHash('sha256').update(s).digest('hex');function canon(s){try{const u=new URL(s);u.searchParams.sort();return u.href.toLowerCase();}catch{return null;}}
async function archive(path,body,type='text/html'){const r=await fetch(cfg.supabaseUrl+'/storage/v1/object/quiver-source-archive/'+path,{method:'POST',headers:{...headers,'content-type':type,'x-upsert':'true'},body});if(!r.ok)throw Error('Archive upload failed');}
const report={cards:0,stages:0,errors:[],captures:[]};
for(const c of cards.filter(c=>!staged.has(c.card_id)&&(scorecardUrls(c).length>1||!results.some(r=>r.event_key===c.event_key&&r.member_number===c.member_number&&scorecardUrls(c).some(u=>canon(u)===canon(r.scorecard_url)))))){
 try{const rows=[],captures=[];let index=0;
  for(const url of scorecardUrls(c)){await new Promise(r=>setTimeout(r,1100));const response=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Source HTTP '+response.status);const html=await response.text(),sha=hash(html);await writeFile(root+'/'+sha+'.html',html);await archive('captures/'+sha+'.html',html);
   const parsed=parseScorecardHtml(html),h=parsed.header;if(!h||![c.member_name,c.original_recorded_name].filter(Boolean).some(n=>nameKey(n)===nameKey(h.archer)))throw Error('Source archer does not match stored card');
   const [day,month,year]=h.date.split('/');if(year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0')!==c.event_date)throw Error('Source date does not match stored card');
   const rs=results.filter(r=>r.event_key===c.event_key&&r.member_number===c.member_number&&canon(r.scorecard_url)===canon(url));if(rs.length>1)throw Error('Ambiguous result');
   const result=rs[0]||{...c,round_name:h.round,score:0};
   const mapped=mapScorecard(parsed,result,{scorecardUrl:url,captureSha256:sha});
   for(const s of mapped.stages){s.card_id=c.card_id;s.stage_index=++index;s.stage_id=hash('quiver-enrichment-stage:'+c.card_id+':'+s.stage_index).slice(0,24);rows.push(s);}captures.push({url,sha256:sha,card_id:c.card_id});
  }
  await rpc('quiver_normalise_card_urls',{p_card:c.card_id});await rpc('quiver_enrich_card_stages',{p_card:c.card_id,p_sha:captures[0].sha256,p_stages:rows});report.cards++;report.stages+=rows.length;report.captures.push(...captures);
 }catch(e){report.errors.push({card_id:c.card_id,reason:e.message});}
 await writeFile(root+'/report.json',JSON.stringify(report));await archive('combined-stage-enrichment/report.json',JSON.stringify(report),'application/json');
}
report.finished=new Date().toISOString();await archive('combined-stage-enrichment/report.json',JSON.stringify(report),'application/json');console.log(JSON.stringify({cards:report.cards,stages:report.stages,errors:report.errors}));
