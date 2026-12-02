// Bounded evidence scans. No source import, sporting writes or metric publication.
const [url,key,token]=['SUPABASE_URL','SUPABASE_ANON_KEY','QUIVER_MAGE_ACCESS_TOKEN'].map(k=>process.env[k]);
if(!url||!key||!token)throw Error('Set Supabase URL, anon key and a Data Mage access token in the environment.');
const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/quiver_process_dependency_scans',{method:'POST',headers:{apikey:key,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({p_limit:3})});
if(!response.ok)throw Error('Dependency scan failed: HTTP '+response.status);
console.log(JSON.stringify(await response.json()));
