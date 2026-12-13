# Annual observed tenure

Rule version `observed-tenure-v1`, 13 December 2026.

For each calendar year, count distinct archers with a positive recorded result within that year's selected dates and category filters. For each active archer, calculate elapsed days from their first positive result across all available prior history to the earliest of year-end, the selected end date, the dataset snapshot date and the explicit current as-of date. Divide the cohort's mean elapsed days by 365.2425 for displayed years.

Registrations, zero/negative/nonfinite scores, invalid dates and missing member identities do not qualify. Multiple rounds do not multiply a member. Category changes do not reset first attendance. Inactive intervening years have no mean (null), never a zero-tenure claim. Zero elapsed tenure is valid when the first attendance is on the cutoff date.

The staff Overview chart follows its year/custom-range, Bow Type, Class and Gender filters. Hover shows two-decimal values, active member counts and cutoffs; an expandable table supplies the same exact display values without hover. The chart is observed history, not paid membership length; source coverage can start later than actual membership.

This slice uses the complete already-authorised staff result dataset. It introduces no new data reads, role grants, publication, sporting awards or database migration. Public/basic-member aggregate tenure and a separate club-DIV selector are not included; issue #53 remains open for those and role/mobile acceptance. It does not imply bounded calculation publication or adoption is complete.

Validation covers registration-before-first-shoot, duplicates, leap-year days, historical/current cutoffs, category changes, custom/snapshot limits, future rows, missing identity/invalid data, inactive gaps and first-day zero tenure. UI regressions verify the staff table and exclusion from the public overview.
