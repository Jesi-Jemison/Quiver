// Sets League / Non League on named events through the audited quiver_set_event_type_manual rpc,
// signed in as the dedicated Data Mage account (same account as the importer). Prints event keys and counts only.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';

const { values } = parseArgs({ options: { type: { type: 'string' }, keys: { type: 'string' }, apply: { type: 'boolean', default: false } } });
if (!['league', 'non_league'].includes(values.type)) throw new Error('--type must be league or non_league');
const keys = (values.keys ?? '').split(',').map(k => k.trim()).filter(Boolean);
if (!keys.length || keys.length > 50) throw new Error('--keys needs 1 to 50 event keys');
const response = await fetch('https://swfa.jesicat.online/api/config');
if (!response.ok) throw new Error('Dashboard public configuration is unavailable');
const config = await response.json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are needed.');
const rpc = await signIn({ url: config.supabaseUrl, anonKey: config.supabaseAnonKey, email, password });
console.log(`${values.apply ? 'Setting' : 'Would set'} ${keys.length} event(s) to ${values.type}`);
let done = 0;
for (const key of keys) {
  if (!values.apply) { console.log(`  would set ${key}`); continue; }
  const r = await rpc('quiver_set_event_type_manual', { p_event_key: key, p_shoot_type: values.type });
  console.log(`  ${key}: ${r.shoot_type} (${r.shoot_type_source})`); done++;
}
console.log(JSON.stringify({ set: done, requested: keys.length }));
