module.exports = function handler(_request, response) {
  let isolatedTestProject=false;
  try { const endpoint=new URL(process.env.SUPABASE_URL||"");isolatedTestProject=endpoint.protocol==="https:"&&endpoint.hostname.endsWith(".supabase.co")&&endpoint.hostname!=="rvflotbyhkxymmvyhpgo.supabase.co"; } catch {}
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
    // A review deployment cannot mutate the production database. A separately
    // configured test project may opt into writes for authenticated role tests.
    writeEnabled: process.env.VERCEL_ENV !== "preview" || (
      process.env.QUIVER_ALLOW_PREVIEW_WRITES === "true" &&
      isolatedTestProject
    ),
  });
};
