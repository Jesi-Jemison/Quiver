import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { handler } = createRequire(import.meta.url)("../api/fetch-now.js");
const res = () => { const r = { h: {}, setHeader() {}, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };
const env = { GITHUB_DISPATCH_TOKEN: "t", SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "k" };
const req = (m = "POST", a = "Bearer jwt") => ({ method: m, headers: { authorization: a } });
const mk = (role, gh = 204) => async (url) => url.includes("supabase") ? { ok: true, json: async () => role } : { status: gh };
test("rejects non-POST, anonymous, missing token", async () => {
  assert.equal((await (async () => { const r = res(); await handler(req("GET"), r, { env }); return r; })()).code, 405);
  { const r = res(); await handler(req("POST", ""), r, { env }); assert.equal(r.code, 401); }
  { const r = res(); await handler(req(), r, { env: { ...env, GITHUB_DISPATCH_TOKEN: "" } }); assert.equal(r.code, 501); }
});
test("non data mage is refused, data mage dispatches", async () => {
  { const r = res(); await handler(req(), r, { env, fetch: mk(false) }); assert.equal(r.code, 403); }
  { const r = res(); await handler(req(), r, { env, fetch: mk(true) }); assert.equal(r.code, 202); }
  { const r = res(); await handler(req(), r, { env, fetch: mk(true, 403) }); assert.equal(r.code, 502); }
});
