#!/usr/bin/env node
// Run in an authorised secure environment; outputs stay outside Git.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { SHEETS, csv, workbook } from './export/format.mjs';

export function parseOptions(args){
  const options={};for(let i=0;i<args.length;i++){
    const key=args[i];if(!['--csv','--xlsx','--from','--to','--event','--out'].includes(key)||!args[i+1])throw Error(`Invalid option ${key}`);
    options[key.slice(2)]=args[++i];
  }
  if(Boolean(options.csv)===Boolean(options.xlsx))throw Error('Select exactly one of --csv KIND or --xlsx all');
  if(options.csv&&!SHEETS.some(([kind])=>kind===options.csv))throw Error('Unsupported CSV kind');
  if(options.xlsx!=='all'&&options.xlsx)throw Error('Use --xlsx all');
  for(const key of ['from','to'])if(options[key]&&!/^\d{4}-\d{2}-\d{2}$/.test(options[key]))throw Error(`Invalid ${key} date`);
  if(options.from&&options.to&&options.from>options.to)throw Error('From must precede or equal To');
  if(options.event&&options.event.length>400)throw Error('Invalid event key');
  return options;
}
export async function collectPages(kind,request,scope={}){
  const ids=new Set(),key=SHEETS.find(([k])=>k===kind)?.[2];if(!key)throw Error('Unsupported export kind');
  let offset=0,total=null;const rows=[];
  do{
    const page=await request({p_kind:kind,p_from:scope.from||null,p_to:scope.to||null,p_event:scope.event||null,p_offset:offset});
    if(page.kind!==kind||!Array.isArray(page.rows)||!Number.isSafeInteger(page.total)||page.total<0||total!==null&&total!==page.total)throw Error(`Export scope changed while reading ${kind}`);
    total=page.total;
    for(const row of page.rows){const id=row[key];if(id==null||ids.has(String(id)))throw Error(`Missing or duplicate ${key} in ${kind}`);ids.add(String(id));rows.push(row)}
    if(page.next_offset!==null&&(!Number.isSafeInteger(page.next_offset)||page.next_offset<=offset||page.rows.length===0))throw Error(`Invalid pagination for ${kind}`);
    offset=page.next_offset;
  }while(offset!==null);
  if(rows.length!==total)throw Error(`Incomplete ${kind} export: ${rows.length} of ${total}`);
  return rows;
}
async function run(){
  const options=parseOptions(process.argv.slice(2));
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_ANON_KEY,token=process.env.QUIVER_STAFF_ACCESS_TOKEN;
  if(!url||!key||!token)throw Error('Secure SUPABASE_URL, SUPABASE_ANON_KEY and QUIVER_STAFF_ACCESS_TOKEN are required');
  const base=url.replace(/\/$/,'');const headers={apikey:key,authorization:`Bearer ${token}`,'content-type':'application/json'};
  const rpc=async(name,body)=>{
    const response=await fetch(`${base}/rest/v1/rpc/${name}`,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw Error(`${name}: HTTP ${response.status}`);
    return response.json();
  };
  const role=await rpc('quiver_current_role',{});
  if(!['organizer','data_mage'].includes(role))throw Error('Organiser or Data Mage required');
  const kinds=options.csv?[options.csv]:SHEETS.map(([kind])=>kind),data={};
  for(const kind of kinds)data[kind]=await collectPages(kind,args=>rpc('quiver_staff_export_page',args),options);
  const destination=resolve(options.out||'.private-data/exports');
  if(!destination.includes('.private-data'))throw Error('Export directory must be inside .private-data');
  await mkdir(destination,{recursive:true,mode:0o700});
  const timestamp=new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Sydney',dateStyle:'short',timeStyle:'medium'}).format(new Date()).replace(/[^0-9]/g,'');
  const name=`quiver-${options.event?'event-':'master-'}${options.csv||'all'}-${timestamp}`;
  const file=resolve(destination,name+(options.csv?'.csv':'.xlsx'));
  const bytes=options.csv?csv(data[options.csv]):workbook(data,{...options,exported_at:new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Sydney',dateStyle:'full',timeStyle:'long'}).format(new Date())});
  await writeFile(file,bytes,{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({file,counts:Object.fromEntries(kinds.map(kind=>[kind,data[kind].length]))}));
}
if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].replaceAll('\\','/')))run().catch(error=>{console.error(error.message);process.exitCode=1});
