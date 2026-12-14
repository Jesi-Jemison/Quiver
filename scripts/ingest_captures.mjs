#!/usr/bin/env node
// Verify and parse a bounded batch from private storage. Only aggregate counts reach logs.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
import { parseCapture, CAPTURE_ADAPTER_VERSION } from './source/capture-parser.mjs';

const {values} = parseArgs({options:{limit:{type:'string',default:'100'}}});
const limit = Number(values.limit);
if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw Error('limit must be 1-500');
const configResponse = await fetch('https://swfa.jesicat.online/api/config');
if (!configResponse.ok) throw Error('Configuration unavailable');
const config = await configResponse.json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw Error('Unexpected database');
const url = config.supabaseUrl, anonKey = config.supabaseAnonKey;
const rpc = await signIn({url,anonKey,email:process.env.QUIVER_BOT_EMAIL,password:process.env.QUIVER_BOT_PASSWORD});
const captures = await rpc('quiver_pending_captures',{p_limit:limit,p_adapter:CAPTURE_ADAPTER_VERSION});
const summary = {selected:captures.length,ok:0,refused:0,shell:0,replayed:0,failed:0};
for (const capture of captures) {
  try {
    const r = await fetch(url+'/storage/v1/object/authenticated/quiver-captures/'+capture.storage_path, {headers:{apikey:anonKey,authorization:'Bearer '+rpc.token}});
    if (!r.ok) throw Error('Private capture unavailable');
    const document = parseCapture(capture,Buffer.from(await r.arrayBuffer()));
    const result = await rpc('quiver_record_capture_parse',{p_capture:capture.capture_id,p_document:document,p_observed:capture.last_fetched_at});
    if (result.replayed) summary.replayed++; else summary[document.status]++;
  } catch {
    summary.failed++;
  }
}
console.log(JSON.stringify(summary));
if (summary.failed) process.exitCode=1;
