# Historical source enrichment acceptance - 3 December 2026

Verified against production after source replay, guarded apply and reconciliation:

| Check | Result |
| --- | --- |
| Existing results | 4,991; source %GMB and header Division captured for every row |
| Native Classification labels | 3,726; independent from issued-award evidence |
| Actual shooting score context | 4,991; 2,136 original totals include handicap adjustments and remain intact |
| Stored cards | 4,976; all have ordered structured stages |
| Observed stages | 12,485; distances, raw face, diameter and variant retained |
| Source-omitted target type | 18 stages on six 2016 cards say 122cm No X without a type; no WA assumption |
| Original ends | 75,108; unchanged by enrichment |
| Original members / events | 217 / 376 events with existing results; no inferred members or event rows added |
| Native explicit placing | Not supplied by these result tables; never inferred from alphabetical order |
| Native award/classification/record history | 2,563 distinct entries; issuance date/year/checkbox state retained separately |
| Award identities | All 217 checked; 203 verified against exact names and source-observed clubs; 14 require confirmation |
| Observed catalogues | 60 round names; 27 face/distance combinations; downloadable CSVs labelled observed |
| Source dependency issues | GMB and Division resolved across all 13 years; complete stage dimensions resolved for 12 years; 2016 omissions routed to recorder verification |
| Validation | 116 Node tests and eight PostgreSQL suites against the complete migration chain |

Raw captures and detailed reports remain in the private source archive. Audits retain capture hashes, identities and before/after evidence. Original scores, source URLs and arrow marks were preserved. Forty pipe-joined original URL fields are retained; their structured URL arrays are split safely, and each round's stage order remains distinguishable.

Data Mage can download the remaining award identity review CSV from Data Coverage. It contains Quiver IDs and unresolved source-match reasons, not a fabricated zero-award conclusion. Exact Archer's Diary/AA identity confirmation is required before attaching these remaining histories. Missing record labels are retained as null rather than invented round names.

This completes the capture/backfill pass for existing results and cards. It does not claim discovery of every missing historical event, imported national rankings, activated difficulty coefficients or published PB/rank/streak calculations. The separate calculation and export stages remain on the roadmap.
