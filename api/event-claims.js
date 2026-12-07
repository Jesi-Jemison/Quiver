module.exports = async function handler(request,response){
  if(request.method!=="GET")return response.status(405).json({error:"Use GET"});
  const {eventGuid}=await import('../scripts/source/hash.mjs');
  const id=eventGuid(request.query.id);
  if(!id)return response.status(400).json({error:"Invalid event ID"});
  try{
    const source=new URL('https://archersdiary.com/ViewEventClaims.aspx');
    source.searchParams.set('id',id);
    const signal=AbortSignal.timeout(25000);
    const headers={accept:'text/html', 'user-agent':'Quiver SWFA event awards reader'};
    let result=await fetch(source,{redirect:'manual',signal,headers});
    if([301,302,303,307,308].includes(result.status)){
      const next=new URL(result.headers.get('location'),source);
      if(!['https://archersdiary.com','https://www.archersdiary.com'].includes(next.origin)||
        next.pathname.toLowerCase()!=='/vieweventclaims.aspx'||next.searchParams.get('id')!==id)throw Error('Unexpected claims redirect');
      result=await fetch(next,{redirect:'error',signal,headers});
    }
    if(!result.ok)throw Error('Claims response unavailable');
    const {parseEventClaims}=await import('../scripts/source/awards.mjs');
    const rows=parseEventClaims(await result.text());
    response.setHeader('Cache-Control','public, s-maxage=300');
    return response.status(200).json({rows});
  }catch{
    return response.status(502).json({error:"Archer's Diary event awards could not load"});
  }
};
