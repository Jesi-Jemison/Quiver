# Attendance baseline v2 review

13 December 2026. The first normal automation Data Mage run completed 594 tasks (217 members, 377 events), source revision 10177, cutoff 13 December. Independent SQL checked all 217 member payloads: zero mismatches for distinct positive attendance, recorded registrations, raw zero-score no-shows and first/last positive dates.

That parity exposed a policy gap: v1 includes 48 zero-score event registrations before first positive attendance across 29 members. Issue #55 requires their exclusion from the member's attendance/no-show baseline. The v1 run remains private, reviewed and UNPUBLISHED; its review digest is not authorisation to adopt the wrong policy. All 10,178 legacy notifications remain preserved.

The additive migration introduces rule version `attendance-positive-baseline-v2` for new runs, preserves total recorded registrations and separate first registration, and adds eligible_registered plus prebaseline_registrations. Member no-shows count zero-only distinct events on/after first positive attendance; a member with no positive attendance has no eligible/no-show baseline. Positive rows take precedence over zero rows for the same event. Per-event register facts remain independent. V1 runs remain preserved; v1 publication and further v1 processing are refused.

Regression coverage includes pre-baseline zeros, post-baseline zeros, a positive/zero multi-round event, a member who never attended, future records, lease retries, source invalidation, review gates, atomic publication and role denial.

Release order: apply the baseline migration via a functioning authorised connection, stage a NEW v2 run, independently check its eligible/no-show values, inspect its fresh aggregate review/digest, then publish through normal Data Mage sign-in. Publication and authorised UI/export adoption remain separate. The capture migration in #84 remains unrelated and blocked. Do not clear unsupported legacy work or activate milestone/ranking awards from attendance-only output.
