module.exports = async function handler(request,response){
  if(request.method!=="GET")return response.status(405).json({error:"Use GET"});
  const {eventGuid}=await import('../scripts/source/hash.mjs');
  const id=eventGuid(request.query.id);
  if(!id)return response.status(400).json({error:"Invalid event ID"});
  try{
    const source=new URL('https://archersdiary.com/ViewEventClaims.aspx');
    source.searchParams.set('id',id);
    const result=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!result.ok)throw Error('Claims response unavailable');
    const {parseEventClaims}=await import('../scripts/source/awards.mjs');
    const rows=parseEventClaims(await result.text());
    response.setHeader('Cache-Control','public, s-maxage=300');
    return response.status(200).json({rows});
  }catch{
    return response.status(502).json({error:"Archer's Diary event awards could not load"});
  }
};
