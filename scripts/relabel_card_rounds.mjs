// Runs the Data Mage-only, audited quiver_relabel_unlabelled_card_rounds rpc as the automation account.
import { parseArgs } from 'node:util';
import { signIn } from './source/auth.mjs';
const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false } } });
const response = await fetch('https://swfa.jesicat.online/api/config');
if (!response.ok) throw new Error('Dashboard public configuration is unavailable');
const config = await response.json();
if (config.supabaseUrl !== 'https://rvflotbyhkxymmvyhpgo.supabase.co') throw new Error('Unexpected database endpoint');
const { QUIVER_BOT_EMAIL: email, QUIVER_BOT_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('QUIVER_BOT_EMAIL and QUIVER_BOT_PASSWORD are needed.');
const rpc = await signIn({ url: config.supabaseUrl, anonKey: config.supabaseAnonKey, email, password });
console.log(JSON.stringify(await rpc('quiver_relabel_unlabelled_card_rounds', { p_apply: values.apply })));
