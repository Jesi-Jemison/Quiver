// Public, read-only histogram. Uses the same publishable key and RLS as the dashboard.
const cache=new Map();
function resultKey(event,member,round){return [event,String(member||"").trim(),String(round||"").trim().toLowerCase()].join("|");}
async function readRows(base,query,headers) {
  const first=await fetch(base+"?"+query.toString(),{headers:{...headers,Prefer:"count=exact",Range:"0-999"},signal:AbortSignal.timeout(20000)});
  if(!first.ok)throw new Error("Could not read verified dashboard records.");
  const rows=await first.json(),range=first.headers.get("content-range")||"",total=Number(range.split("/")[1]);
  if(!Number.isFinite(total)){if(rows.length===1000)throw new Error("Could not verify complete dashboard coverage.");return rows;}
  if(total>150000)throw new Error("The selected arrow dataset is too large.");
  const pages=Array.from({length:Math.max(0,Math.ceil(total/1000)-1)},(_,i)=>(i+1)*1000);
  for(let i=0;i<pages.length;i+=4){
    const batch=await Promise.all(pages.slice(i,i+4).map(async start=>{
      const response=await fetch(base+"?"+query.toString(),{headers:{...headers,Range:start+"-"+(start+999)},signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw new Error("Could not read the complete arrow dataset.");
      return response.json();
    }));
    for(const page of batch)rows.push(...page);
  }
  if(rows.length!==total)throw new Error("Incomplete arrow dataset; retry the request.");
  return rows;
}
module.exports=async function handler(request,response){
  if(request.method!=="GET"){response.status(405).json({error:"Method not allowed"});return;}
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_ANON_KEY;
  if(!url||!key){response.status(503).json({error:"Dashboard connection unavailable"});return;}
  const input=new URL(request.url,"https://quiver.invalid").searchParams;
  const filters={};for(const field of ["from","to","class_name","division","gender"]){
    const value=input.get(field)||"";if(value.length>100){response.status(400).json({error:"Invalid filter"});return;}
    if((field==="from"||field==="to")&&value&&!/^\d{4}-\d{2}-\d{2}$/.test(value)){response.status(400).json({error:"Invalid date"});return;}
    filters[field]=value;
  }
  if(filters.from&&filters.to&&filters.from>filters.to){response.status(400).json({error:"Invalid date range"});return;}
  const fingerprint=JSON.stringify(filters);
  const authorization=request.headers?.authorization;
  const authenticated=typeof authorization==="string"&&/^Bearer \S+$/i.test(authorization);
  const headers={apikey:key,...(authenticated?{authorization}:{})};
  const root=url.replace(/\/$/,"")+"/rest/v1/";
  try{
    const versionResponse=await fetch(root+"rpc/quiver_data_version",{method:"POST",headers:{...headers,"content-type":"application/json"},body:"{}",signal:AbortSignal.timeout(10000)});
    const version=versionResponse.ok?await versionResponse.json():null;
    const versionKey=fingerprint+"|"+version;
    const versionCached=version!==null?cache.get(versionKey):null;
    if(!authenticated&&versionCached&&versionCached.expires>Date.now()){response.setHeader("Cache-Control","no-store");response.status(200).json(versionCached.value);return;}
    const mappingsResponse=await fetch(root+"rpc/quiver_public_classifications",{method:"POST",headers:{...headers,"content-type":"application/json"},body:"{}",signal:AbortSignal.timeout(10000)});
    const mappings=mappingsResponse.ok?(await mappingsResponse.json()).bow_types||[]:[];
    const query=new URLSearchParams({select:"result_id,event_key,member_number,round_name,division,event_date",score:"gt.0",order:"result_id.asc"});
    if(filters.from)query.append("event_date","gte."+filters.from);
    if(filters.to)query.append("event_date","lte."+filters.to);
    const unspecified=[];
    for(const field of ["class_name","gender"])if(filters[field]&&filters[field]!=="All"){
      if(filters[field]==="Unspecified")unspecified.push("or("+field+".is.null,"+field+".eq.,"+field+".eq.Unspecified)");
      else query.set(field,"eq."+filters[field]);
    }
    if(unspecified.length)query.set("and","("+unspecified.join(",")+")");
    const resultRows=await readRows(root+"quiver_results",query,headers);
    const results=resultRows.filter(row=>{
      if(!filters.division||filters.division==="All")return true;
      const matches=mappings.filter(m=>m.source_division===row.division&&row.event_date>=m.effective_from&&(!m.effective_to||row.event_date<=m.effective_to));
      const bow=matches.length===1?matches[0].bow_type:row.division||"Unspecified";
      return bow===filters.division;
    });
    const selected=new Set(results.map(r=>resultKey(r.event_key,r.member_number,r.round_name)));
    const members=[...new Set(results.map(r=>String(r.member_number).trim()))];
    const bins=Array.from({length:11},(_,i)=>({label:String(i),count:0}));let misses=0,xs=0;
    if(members.length){
      const q=new URLSearchParams({select:"end_id,round_name,arrow_1,arrow_2,arrow_3,arrow_4,arrow_5,arrow_6,quiver_scorecards!inner(event_key,member_number,event_date)",verification:"eq.Verified",order:"end_id.asc",member_number:"in.("+members.join(",")+")"});
      if(filters.from)q.append("quiver_scorecards.event_date","gte."+filters.from);
      if(filters.to)q.append("quiver_scorecards.event_date","lte."+filters.to);
      const ends=await readRows(root+"quiver_ends",q,headers);
      const seen=new Set();
      for(const end of ends){
        const card=end.quiver_scorecards;
        if(!card||seen.has(end.end_id)||!selected.has(resultKey(card.event_key,card.member_number,end.round_name)))continue;
        seen.add(end.end_id);
        for(let i=1;i<=6;i++){
          const mark=String(end["arrow_"+i]??"").trim().toUpperCase();
          if(mark==="M"){misses++;bins[0].count++;}
          else if(mark==="X"){xs++;bins[10].count++;}
          else if(/^(?:[0-9]|10)$/.test(mark))bins[Number(mark)].count++;
        }
      }
    }
    if(version!==null){const check=await fetch(root+"rpc/quiver_data_version",{method:"POST",headers:{...headers,"content-type":"application/json"},body:"{}",signal:AbortSignal.timeout(10000)});if(!check.ok||await check.json()!==version)throw new Error("Source data changed during calculation. Retry for a consistent distribution.");}
    const value={bins,misses,xs};
    if(cache.size>=40)cache.delete(cache.keys().next().value);
    if(!authenticated&&version!==null)cache.set(versionKey,{expires:Date.now()+300000,value});
    response.setHeader("Cache-Control","no-store");response.status(200).json(value);
  }catch(error){response.setHeader("Cache-Control","no-store");response.status(502).json({error:error.message||"Arrow distribution unavailable"});}
};
module.exports.config={maxDuration:60};
