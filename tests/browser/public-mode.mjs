// Mocked-REST check: an anonymous visitor must never request restricted tables.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { spawn } from "node:child_process";
const port = 4199;
const srv = spawn("node", ["dev-server.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
await new Promise(r => setTimeout(r, 1500));
const restricted = /\/rest\/v1\/(quiver_members|quiver_results|quiver_scorecards|quiver_ends|quiver_milestones|quiver_coverage)\b/;
const seen = [];
let failed = false;
try {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on("pageerror", e => { console.log("pageerror", e.message); failed = true; });
  await page.route("**/api/config", r => r.fulfill({ json: { supabaseUrl: "https://mock.supabase.test", supabaseAnonKey: "anon" } }));
  await page.route("https://mock.supabase.test/**", r => {
    const url = r.request().url(); seen.push(url);
    if (restricted.test(url)) return r.fulfill({ status: 401, json: { message: "denied" } });
    if (url.includes("quiver_public_club_summary")) return r.fulfill({ json: { members: 12, active_members: 5, events: 3, scored_attendances: 20, first_event: "2024-01-01", last_event: "2026-11-29", snapshot_through: "2026-11-30" } });
    if (url.includes("/rpc/")) return r.fulfill({ status: 401, json: {} });
    if (url.includes("quiver_events")) return r.fulfill({ json: [{ event_key: "e1", event_name: "Club Shoot", event_date: "2026-11-29", attended_count: 8, no_show_count: 1, registered_count: 9 }] });
    return r.fulfill({ json: [] });
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector("text=Scored attendances", { timeout: 10000 });
  if (!(await page.textContent("body")).includes("Club Shoot")) { console.log("recent shoot missing"); failed = true; }
  const bad = seen.filter(u => restricted.test(u));
  if (bad.length) { console.log("restricted requests:", bad); failed = true; }
  await browser.close();
} catch (e) { console.log(e.message); failed = true; }
srv.kill();
console.log(failed ? "FAIL" : "PASS public-mode");
process.exit(failed ? 1 : 0);
