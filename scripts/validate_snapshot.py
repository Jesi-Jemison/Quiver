#!/usr/bin/env python3
"""Validate generated data joins and the agreed score/attendance semantics."""
import gzip
import json
import re
import sys
from pathlib import Path

path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / ".private-data/quiver-snapshot.json.gz"
with gzip.open(path, "rt", encoding="utf-8") as file:
    data = json.load(file)

members = data["members"]
member_ids = [m["member_number"] for m in members]
assert all(re.fullmatch(r"\d{6}", x or "") for x in member_ids), "member number is not six digits"
assert len(member_ids) == len(set(member_ids)), "member number collision"
known = set(member_ids)
event_keys = {e["event_key"] for e in data["events"]}
card_ids = {c["card_id"] for c in data["scorecards"]}
assert all(r["member_number"] in known for r in data["results"]), "result missing member link"
assert all(c["member_number"] in known for c in data["scorecards"]), "scorecard missing member link"
assert all(c["event_key"] in event_keys for c in data["scorecards"]), "scorecard missing event link"
assert all((r["score"] == 0 and "did not attend" in r["status"].lower()) or (r["score"] is None or r["score"] == 0 or r["status"] == "Attended") for r in data["results"]), "attendance status does not match score"
assert all(e["card_id"] in card_ids for e in data["ends"]), "end has no scorecard"
assert all(e["member_number"] in known for e in data["ends"]), "end missing member link"
assert all(not e["verification"] or e["verification"] in {"Verified", "Captured", "Blank / incomplete"} for e in data["ends"]), "unexpected verification label"
assert sum(len(c.get("scorecard_urls", [])) for c in data["scorecards"]) >= data["meta"]["scorecard_count"], "scorecard URLs missing"
print(json.dumps({"valid": True, "members": len(members), "results": len(data["results"]), "events": len(data["events"]), "scorecards": len(data["scorecards"]), "ends": len(data["ends"]), "milestone_evidence": len(data["milestones"]), "source_urls": len(data["source_urls"])}, indent=2))
