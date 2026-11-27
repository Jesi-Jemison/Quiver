import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const config=createRequire(import.meta.url)('../api/config.js');
test('preview writes require an explicitly enabled isolated Supabase project',()=>{
 const keys=['VERCEL_ENV','SUPABASE_URL','QUIVER_ALLOW_PREVIEW_WRITES'],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const read=()=>{let result;config({}, {setHeader(){},status(){return this;},json(v){result=v;}});return result;};
 try{
  process.env.VERCEL_ENV='preview';process.env.SUPABASE_URL='https://RVFLOTBYHKXYMMVYHPGO.supabase.co:443/';process.env.QUIVER_ALLOW_PREVIEW_WRITES='true';assert.equal(read().writeEnabled,false);
  process.env.SUPABASE_URL='https://isolated-test.supabase.co';assert.equal(read().writeEnabled,true);
  delete process.env.QUIVER_ALLOW_PREVIEW_WRITES;assert.equal(read().writeEnabled,false);
  process.env.VERCEL_ENV='production';assert.equal(read().writeEnabled,true);
 }finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
});
