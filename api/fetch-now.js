// Staff-only "Fetch now": starts the Archer's Diary import straight away.
// The caller's own Supabase session is checked for the Data Mage role, then GitHub is asked to run the
// Source import workflow. The GitHub token lives only in the Vercel environment (GITHUB_DISPATCH_TOKEN).
const REPO = "Jesi-Jemison/Quiver";
const WORKFLOW_ID = "440261375";

async function handler(request, response, deps = {}) {
  const doFetch = deps.fetch || fetch;
  const env = deps.env || process.env;
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") return response.status(405).json({ error: "POST only" });
  const bearer = String(request.headers?.authorization || "");
  if (!/^Bearer \S+$/.test(bearer)) return response.status(401).json({ error: "Sign in first" });
  if (!env.GITHUB_DISPATCH_TOKEN) return response.status(501).json({ error: "not_configured" });
  const base = String(env.SUPABASE_URL || "").replace(/\/$/, "");
  let allowed = false;
  try {
    const r = await doFetch(base + "/rest/v1/rpc/quiver_has_role", {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY || "", authorization: bearer, "content-type": "application/json" },
      body: JSON.stringify({ minimum_role: "data_mage" }),
    });
    allowed = r.ok && (await r.json()) === true;
  } catch { allowed = false; }
  if (!allowed) return response.status(403).json({ error: "Data Mage access required" });
  const d = await doFetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW_ID}/dispatches`, {
    method: "POST",
    headers: {
      authorization: "Bearer " + env.GITHUB_DISPATCH_TOKEN,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
      "user-agent": "quiver-fetch-now",
    },
    body: JSON.stringify({ ref: "main", inputs: { apply: "true" } }),
  });
  if (d.status !== 204) return response.status(502).json({ error: "GitHub refused the request", status: d.status });
  return response.status(202).json({ started: true });
}
module.exports = (req, res) => handler(req, res);
module.exports.handler = handler;
