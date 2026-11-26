#!/usr/bin/env node
import fs from "node:fs/promises";
import { gunzipSync } from "node:zlib";

const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your local shell first.");
  process.exit(2);
}
if (!url.startsWith("https://")) {
  console.error("SUPABASE_URL must use HTTPS.");
  process.exit(2);
}

const compressed = await fs.readFile(new URL("../.private-data/quiver-snapshot.json.gz", import.meta.url));
const snapshot = JSON.parse(gunzipSync(compressed).toString("utf8"));
const tables = [
  ["quiver_snapshot_meta", [{ meta_key: "workbook_snapshot", meta_value: snapshot.meta }], "meta_key"],
  ["quiver_members", snapshot.members, "member_number"],
  ["quiver_events", snapshot.events, "event_key"],
  ["quiver_results", snapshot.results, "result_id"],
  ["quiver_scorecards", snapshot.scorecards, "card_id"],
  ["quiver_ends", snapshot.ends, "end_id"],
  ["quiver_milestones", snapshot.milestones, "evidence_id"],
  ["quiver_milestone_catalogue", snapshot.milestone_catalogue, "milestone_id"],
  ["quiver_coverage", snapshot.coverage, "year"],
  ["quiver_growth_monthly", snapshot.growth_monthly, "month"],
  ["quiver_growth_yearly", snapshot.growth_yearly, "year"],
  ["quiver_source_urls", snapshot.source_urls, "source_id"],
  ["quiver_data_quality", snapshot.data_quality, "issue_id"],
];

async function upsert(table, conflict, rows) {
  const chunks = [];
  for (let i = 0; i < rows.length; i += 250) chunks.push(rows.slice(i, i + 250));
  for (let i = 0; i < chunks.length; i += 1) {
    const response = await fetch(`${url}/rest/v1/${table}?on_conflict=${encodeURIComponent(conflict)}`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
        prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(chunks[i]),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400).replace(/\s+/g, " ");
      throw new Error(`${table} chunk ${i + 1}/${chunks.length} failed (${response.status}): ${detail}`);
    }
  }
  console.log(`${table}: ${rows.length} rows`);
}

console.log(`Importing workbook snapshot through ${snapshot.meta.snapshot_through}; ${snapshot.meta.member_count} generated member numbers.`);
console.log("This writes only the additive public.quiver_* tables. Existing SWFA tables are not touched.");
for (const [table, data, conflict] of tables) await upsert(table, conflict, data);
console.log("Snapshot import completed.");
