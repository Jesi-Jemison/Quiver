#!/usr/bin/env node
// Hosted read-only check. Resolve the same public configuration as the dashboard.
// Never accepts a service-role key and never applies a proposal.
import { spawnSync } from 'node:child_process';
const env = { ...process.env };
if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
  const response = await fetch('https://swfa.jesicat.online/api/config');
  if (!response.ok) throw Error('Dashboard public configuration is unavailable');
  const config = await response.json();
  if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw Error('Unexpected database endpoint');
  env.SUPABASE_URL = config.supabaseUrl;
  env.SUPABASE_ANON_KEY = config.supabaseAnonKey;
}
let role;
try { role = JSON.parse(Buffer.from(env.SUPABASE_ANON_KEY.split('.')[1], 'base64url').toString()).role; } catch {}
if (role !== 'anon' && !env.SUPABASE_ANON_KEY.startsWith('sb_publishable_')) throw Error('Only a public read-only API key is permitted');
const run = spawnSync(process.execPath, ['scripts/check_source_updates.mjs', ...process.argv.slice(2)], { env, stdio:'inherit' });
if (run.error) throw run.error;
process.exit(run.status ?? 1);
