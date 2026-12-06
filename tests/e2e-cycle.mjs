// End-to-end: the real automatic cycle against a real (disposable, local) PostgreSQL that has every
// migration applied, calling the real reviewed-admin functions as a Data Mage. Only the Archer's
// Diary website is faked. Run by CI and by hand:
//   PGHOST=... PGPORT=... PGUSER=... PGDATABASE=... node tests/e2e-cycle.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { runCycle } from '../scripts/source/cycle.mjs';
import { fakeDiary, finalResults, LEAGUE_RESULTS_ID, realShapeUpcoming, SHIREWOOD_2026, sundayUpcoming } from './fixtures/source-pages.mjs';

const MAGE = '30000000-0000-0000-0000-0000000000e2';
// Windows psql can decode -v command-line values through the ANSI codepage.
// Send fixture literals through UTF-8 stdin, retaining proper SQL quote escaping.
const psql = (sql, vars = {}) => execFileSync('psql', ['-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', '-f', '-'],
  { input: sql.replace(/:'([a-z_]+)'/g, (_match,key) => {
      if(!Object.hasOwn(vars,key))throw Error('Missing fixture parameter '+key);
      const value=typeof vars[key]==='string'?vars[key]:JSON.stringify(vars[key]);
      return "'"+value.replaceAll("'","''")+"'";
    }), env:{...process.env,PGCLIENTENCODING:'UTF8'}, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const json = sql => JSON.parse(psql(`select coalesce(jsonb_agg(t),'[]')::text from (${sql}) t;`));

// The signed-in Data Mage, as PostgREST would present them.
function rpc(name, payload) {
  const args = Object.keys(payload);
  const call = `select public.${name}(${args.map(a => `:'${a}'${a === 'p_row' ? '::jsonb' : a === 'p_request' ? '::uuid' : ''}`).join(',')})::text;`;
  const out = psql(`select set_config('request.jwt.claim.sub','${MAGE}',false);\nset role authenticated;\n${call}`, payload).split('\n').filter(Boolean).pop();
  try { return JSON.parse(out); } catch { return out; }
}

// --- set up a clean database: a Data Mage plus a little club history (fictional) ---
psql(`
insert into auth.users(id,email) values('${MAGE}','automation@example.invalid') on conflict do nothing;
insert into quiver_user_roles(user_id,role) values('${MAGE}','data_mage') on conflict(user_id) do update set role='data_mage';
insert into quiver_members(member_number,name,original_name) values
 ('100001','Robin Fletcher','Robin Fletcher'),('100002','Kit Arrowsmith','Kit Arrowsmith'),('100003','Samuel Bowyer','Samuel Bowyer') on conflict do nothing;
insert into quiver_events(event_key,event_date,event_name,event_id,registered_count,attended_count,no_show_count) values
 ('e2e-41','2026-11-22','SWFA League 41','0b2222222-2222-4333-8444-555555555555',0,0,0),
 ('e2e-42','2026-11-29','SWFA League 42','${LEAGUE_RESULTS_ID}',0,0,0) on conflict do nothing;
-- history: "Sam Bowyer" is how Archer's Diary has always spelled Samuel Bowyer
insert into quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,status,score,division,round_name)
 values('e2e-r1','100003','Sam Bowyer','e2e-41','2026-11-22','SWFA League 41','Attended',500,'Barebow','Junior 30m') on conflict do nothing;`);
const records = () => ({
  events: json('select event_key,event_date::text,event_name,event_id,results_url,registered_count,attended_count,no_show_count from quiver_events'),
  members: json('select member_number,name,original_name from quiver_members'),
  results: json('select result_id,member_number,member_name,event_key,event_date::text,status,score,division,class_name,gender,round_name,scorecard_url,average,rating,gmb_percent,classification from quiver_results'),
  scorecards: json('select card_id,event_key,member_number,scorecard_url,scorecard_urls from quiver_scorecards'),
  eventSource: Object.fromEntries(json('select event_key,shoot_type,source_shoot_type from quiver_event_source_details').map(r => [r.event_key, r]))
});
const count = t => Number(psql(`select count(*) from ${t};`));
const today = '2026-12-03';
const run = (apply, upcoming) => runCycle({ session: fakeDiary({ 2026: SHIREWOOD_2026 }, { upcoming }).session, records: records(), today, rpc, apply, log: () => {} });

// 1. Check only: nothing is written.
const before = ['quiver_results', 'quiver_events', 'quiver_members', 'quiver_upcoming_registrations', 'quiver_data_quality'].map(count);
const check = await run(false, realShapeUpcoming);
assert.equal(check.stopped, null);
assert.ok(check.planned > 0);
assert.deepEqual(['quiver_results', 'quiver_events', 'quiver_members', 'quiver_upcoming_registrations', 'quiver_data_quality'].map(count), before, 'a check writes nothing');
console.log(`check: ${check.planned} changes planned, nothing written`);

// 2. Apply: new event + register, results, a provisional member, notices, scorecards.
const applied = await run(true, realShapeUpcoming);
assert.equal(applied.stopped, null, JSON.stringify(applied.stopped));
console.log(`apply: ${applied.written} rows written through the reviewed workflow`);
assert.equal(count('quiver_results'), 5, '1 seeded history row + 4 new results (3 known archers and 1 new)');
assert.equal(Number(psql(`select count(*) from quiver_members where source_kind='source updater (provisional)';`)), 1);
assert.ok(count('quiver_data_quality') >= 1);
assert.equal(Number(psql(`select count(*) from quiver_upcoming_registrations where status='registered';`)), 4, 'the register is saved');
assert.equal(psql(`select shoot_type from quiver_event_source_details where event_key='e2e-42';`), 'non_league');
assert.equal(psql(`select attended_count from quiver_events where event_key='e2e-42';`), '4');
assert.ok(count('quiver_ends') > 0 && count('quiver_scorecard_stages') > 0, 'scorecards, ends and distances saved');
assert.equal(psql(`select count(*) from quiver_events where event_id='0f6666666-2222-4333-8444-555555555555';`), '1', 'event added from the register');
assert.ok(Number(psql(`select count(*) from quiver_admin_change_requests where committed_at is not null;`)) >= applied.written, 'every write is an audited reviewed change');

// 3. Run it again: nothing new, nothing duplicated.
const snapshot = ['quiver_results', 'quiver_events', 'quiver_members', 'quiver_upcoming_registrations', 'quiver_data_quality', 'quiver_ends'].map(count);
const again = await run(true, realShapeUpcoming);
assert.equal(again.stopped, null);
assert.deepEqual(['quiver_results', 'quiver_events', 'quiver_members', 'quiver_upcoming_registrations', 'quiver_data_quality', 'quiver_ends'].map(count), snapshot, 'second run adds nothing');
assert.equal(again.written, 0, 'a repeat run saves nothing at all');
console.log(`second run: ${again.written} rows written`);

// 4. A Data Mage's League setting survives; a changed score becomes a notice, not an overwrite.
const key = psql(`select result_id from quiver_results where member_number='100001' and event_key='e2e-42';`);
psql(`update quiver_results set score=score+1 where result_id='${key}';`);
const corrected = await run(true, realShapeUpcoming);
assert.equal(corrected.stopped, null);
assert.ok(corrected.held_for_review >= 1, 'a changed score is held for a Data Mage');
assert.equal(Number(psql(`select score from quiver_results where result_id='${key}';`)), 513 - 0, 'the existing score is left alone');
assert.ok(Number(psql(`select count(*) from quiver_data_quality where issue like 'Result changed%';`)) >= 1);
console.log('score change: held as a notice, existing score untouched');

// 5. Safety limit: too many changes writes nothing.
const refused = await runCycle({ session: fakeDiary({ 2026: SHIREWOOD_2026 }, { upcoming: sundayUpcoming }).session, records: { ...records(), results: [], events: [], members: [] }, today, rpc, apply: true, maxChanges: 5, log: () => {} });
assert.match(refused.stopped.reason, /above the limit/);
console.log('limit: refused to write an unexpectedly large change');
console.log('E2E OK');
