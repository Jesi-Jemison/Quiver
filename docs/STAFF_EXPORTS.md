# Staff exports

Migration `202612030015_quiver_staff_export_page.sql` exposes bounded, staff-only pages. It requires an authenticated Organiser or Data Mage role. Anonymous and ordinary member callers are denied. Each sheet is queried separately at its native grain, avoiding result totals repeated for every arrow.

In an authorised secure environment, set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `QUIVER_STAFF_ACCESS_TOKEN` outside Git. Then run:

```powershell
node scripts/export-quiver.mjs --csv members
node scripts/export-quiver.mjs --csv events --from 2026-11-01 --to 2026-11-30
node scripts/export-quiver.mjs --csv results --event EVENT_KEY
node scripts/export-quiver.mjs --xlsx all
node scripts/export-quiver.mjs --xlsx all --from 2026-11-01 --to 2026-11-30
node scripts/export-quiver.mjs --xlsx all --event EVENT_KEY
```

Outputs are created only under `.private-data/exports` by default. Do not commit or share them publicly. Date boundaries are inclusive. The workbook has Readme, Members, Events, Results, Scorecards, Stages, Ends, Native History, observed round/face catalogues, mapping and milestone catalogues, Coverage and Calculation Versions sheets. It splits sheets before the Excel row limit. IDs and source URLs are retained; result actual and adjusted totals, raw %GMB and club Division are separate from Bow Type. Missing values stay blank. Formula-like source text is quoted in CSV and written as safe text cells in XLSX.

The workbook reads live paginated pages, not an atomic database snapshot. Each list checks expected counts and unique join IDs, but a concurrent source correction could change data between sheets without changing counts. Review export time, source versions and counts before relying on a workbook for an award decision. The CLI reports only output path and row counts. It does not print credentials or row data.

Validation: 251-event SQL fixture proves second-page retrieval, inclusive start/end, per-event scope and role denial. Node fixtures cover multi-page collection, duplicate IDs, Unicode, quotes, formula-like names, null/zero and numeric %GMB. A sample XLSX archive expanded and its workbook and sheet XML parsed. Production migration, authenticated export against live data, and Excel/LibreOffice visual opening remain unverified.
