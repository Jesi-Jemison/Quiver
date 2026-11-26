#!/usr/bin/env python3
"""Create a private, normalized Quiver import snapshot from the formula workbook.

Usage: python scripts/prepare_snapshot.py /path/to/QUIVER_Formula_Dashboard.xlsx
The output goes to .private-data/ (ignored by Git); it is never copied into public assets.
"""
from __future__ import annotations

import csv
import gzip
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".private-data"


def clean(value):
    if value is None:
        return None
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def norm(value):
    return re.sub(r"\s+", " ", str(value or "")).strip().casefold()


def event_id_norm(value):
    return str(value or "").strip().lower().lstrip("0")


def key_hash(*parts, length=24):
    payload = "\x1f".join(str(part or "") for part in parts).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()[:length]


def rows(sheet):
    iterator = sheet.iter_rows(values_only=True)
    header = next(iterator)
    header = [str(x).strip() if x is not None else "" for x in header]
    return header, [dict(zip(header, row)) for row in iterator if any(v is not None for v in row)]


def number_or_none(value):
    if value is None or value == "":
        return None
    try:
        return int(value) if int(value) == float(value) else float(value)
    except (TypeError, ValueError):
        return value


def display_token(value):
    value = clean(value)
    if value is None:
        return None
    if isinstance(value, str) and value.strip().upper() in {"M", "X"}:
        return value.strip().upper()
    try:
        numeric = float(value)
        return int(numeric) if numeric.is_integer() else numeric
    except (ValueError, TypeError):
        return str(value)


def parse_ends(encoded):
    parsed = []
    for line_no, line in enumerate(str(encoded or "").split(";"), start=1):
        cells = [clean(c) for c in line.split(",")]
        if len(cells) < 4:
            continue
        round_name, distance, target = cells[:3]
        if not (round_name or distance or target):
            continue
        end_number = number_or_none(cells[3])
        arrow_tokens = cells[4:10]
        arrow_tokens += [None] * (6 - len(arrow_tokens))
        score_idx = 10
        arrows = [display_token(v) for v in arrow_tokens[:6]]
        has_arrows = any(v is not None for v in arrows)
        parsed.append({
            "line_number": line_no,
            "round_name": round_name or "Unlabelled round",
            "distance": distance,
            "target": target,
            "end_number": end_number,
            "arrows": arrows,
            "end_score": number_or_none(cells[score_idx]) if len(cells) > score_idx else None,
            "cumulative_score": number_or_none(cells[score_idx + 1]) if len(cells) > score_idx + 1 else None,
            "average": number_or_none(cells[score_idx + 2]) if len(cells) > score_idx + 2 else None,
            "verification": cells[score_idx + 3] if len(cells) > score_idx + 3 else ("Captured" if has_arrows else "Blank / incomplete"),
        })
    return parsed


def main(workbook_path):
    book_path = Path(workbook_path).expanduser().resolve()
    wb = load_workbook(book_path, data_only=True, read_only=False)
    required = ["Members", "Event Score List", "Scorecard data", "Milestones earned", "Milestone catalogue", "Coverage", "Growth monthly", "Growth yearly", "Source URLs", "Data quality"]
    missing = [name for name in required if name not in wb.sheetnames]
    if missing:
        raise SystemExit("Workbook is missing sheets: " + ", ".join(missing))

    _, member_rows = rows(wb["Members"])
    _, result_rows = rows(wb["Event Score List"])
    _, scorecard_rows = rows(wb["Scorecard data"])
    _, earned_rows = rows(wb["Milestones earned"])
    _, catalogue_rows = rows(wb["Milestone catalogue"])
    _, coverage_rows = rows(wb["Coverage"])
    _, monthly_rows = rows(wb["Growth monthly"])
    _, yearly_rows = rows(wb["Growth yearly"])
    _, source_rows = rows(wb["Source URLs"])
    _, quality_rows = rows(wb["Data quality"])

    names = {}
    def add_name(value):
        value = clean(value)
        if value:
            names.setdefault(norm(value), value)
    for row in member_rows:
        add_name(row.get("Recorded name"))
    for row in result_rows:
        add_name(row.get("Recorded name"))
    for row in scorecard_rows:
        add_name(row.get("Member name"))
    register_path = OUT / "member-number-register.csv"
    numeric_ids = {}
    used = set()
    if register_path.exists():
        with register_path.open("r", encoding="utf-8-sig", newline="") as f:
            for previous in csv.DictReader(f):
                previous_name = previous.get("Full name")
                previous_number = previous.get("Member number")
                if norm(previous_name) and re.fullmatch(r"\d{6}", previous_number or ""):
                    previous_key = norm(previous_name)
                    if previous_key in numeric_ids and numeric_ids[previous_key] != previous_number:
                        raise SystemExit(f"The saved member-number register has conflicting IDs for {previous_name}.")
                    numeric_ids[previous_key] = previous_number
                    used.add(int(previous_number))
        if len(used) != len(numeric_ids):
            raise SystemExit("The saved member-number register contains an ID collision; resolve it before rebuilding.")
    for canonical in sorted(names):
        if canonical in numeric_ids:
            continue
        seed = int(hashlib.sha256(("quiver-member-v1:" + canonical).encode()).hexdigest()[:12], 16)
        candidate = 100000 + seed % 900000
        while candidate in used:
            candidate = 100000 + ((candidate - 100000 + 1) % 900000)
        used.add(candidate)
        numeric_ids[canonical] = f"{candidate:06d}"
    def member_number(name):
        return numeric_ids.get(norm(name))

    members_by_norm = {norm(row.get("Recorded name")): row for row in member_rows if clean(row.get("Recorded name"))}
    members = []
    for canonical in sorted(names, key=lambda x: x):
        source = members_by_norm.get(canonical)
        if source is None:
            continue
        distribution = {}
        for score in range(0, 11):
            distribution[str(score)] = number_or_none(source.get(str(score))) or 0
        distribution["M"] = number_or_none(source.get("M")) or 0
        distribution["X"] = number_or_none(source.get("X")) or 0
        members.append({
            "member_number": numeric_ids[canonical],
            "name": names[canonical],
            "original_name": clean(source.get("Original recorded name")),
            "activity_status": clean(source.get("Activity status")),
            "lifetime_attended_events": number_or_none(source.get("Lifetime attended events")) or 0,
            "registered_no_shows": number_or_none(source.get("Registered no-shows")) or 0,
            "first_attended": str(clean(source.get("First attended")) or "") or None,
            "last_attended": str(clean(source.get("Last attended")) or "") or None,
            "last_division": clean(source.get("Last division")),
            "last_class": clean(source.get("Last class")),
            "last_gender": clean(source.get("Last gender")),
            "last_round": clean(source.get("Last round")),
            "verified_arrows": number_or_none(source.get("Verified arrows")) or 0,
            "average_arrow_score": number_or_none(source.get("Average arrow score")),
            "overall_accuracy": number_or_none(source.get("Overall accuracy")),
            "accuracy_percent": number_or_none(source.get("Accuracy percent")),
            "verified_x": number_or_none(source.get("Verified X")) or 0,
            "most_common_division": clean(source.get("Most common division")),
            "average_raw_event_total": number_or_none(source.get("Average raw event total")),
            "score_distribution": distribution,
            "source_kind": "workbook member summary",
        })

    event_lookup = {}
    event_names = {}
    result_records = []
    events = {}
    for index, source in enumerate(result_rows, start=1):
        name = clean(source.get("Recorded name"))
        event_id = str(clean(source.get("Event ID")) or "")
        date = str(clean(source.get("Date")) or "")
        title = str(clean(source.get("Event")) or "Unknown event")
        event_key = key_hash(date, title, event_id_norm(event_id))
        event_lookup[(member_number(name), event_id_norm(event_id))] = event_key
        event_names[(date, title)] = event_key
        score = number_or_none(source.get("Overall score"))
        if isinstance(score, str):
            try: score = float(score)
            except ValueError: score = None
        if isinstance(score, float) and score.is_integer(): score = int(score)
        attended = score is not None and score != 0
        card_url = clean(source.get("Scorecard URL"))
        result_url = clean(source.get("Results URL"))
        result_id = key_hash(member_number(name), event_key, source.get("Round"), card_url, index)
        row = {
            "result_id": result_id,
            "member_number": member_number(name),
            "member_name": name,
            "event_key": event_key,
            "event_date": date or None,
            "event_name": title,
            "event_id": event_id,
            "status": "Attended" if attended else ("Registered, did not attend" if score == 0 else "Unknown"),
            "score": score,
            "division": clean(source.get("Division")),
            "class_name": clean(source.get("Class")),
            "gender": clean(source.get("Gender")),
            "round_name": clean(source.get("Round")),
            "verified_arrows": number_or_none(source.get("Verified arrows")) or 0,
            "verified_arrow_points": number_or_none(source.get("Verified arrow points")) or 0,
            "verified_ends": number_or_none(source.get("Verified ends")) or 0,
            "ends_needing_review": number_or_none(source.get("Ends needing review")) or 0,
            "scorecard_url": card_url,
            "results_url": result_url,
            "year": str(clean(source.get("Year")) or date[:4]),
        }
        result_records.append(row)
        if event_key not in events:
            events[event_key] = {"event_key": event_key, "event_date": date or None, "event_name": title, "event_id": event_id, "results_url": result_url, "registered_count": 0, "attended_count": 0, "no_show_count": 0, "division_count": Counter(), "round_count": Counter()}
        e = events[event_key]
        e["registered_count"] += 1
        e["attended_count"] += int(attended)
        e["no_show_count"] += int(score == 0)
        if row["division"]: e["division_count"][row["division"]] += 1
        if row["round_name"]: e["round_count"][row["round_name"]] += 1
    events = [{**{k: v for k, v in e.items() if k not in {"division_count", "round_count"}}, "divisions": dict(e["division_count"]), "rounds": dict(e["round_count"])} for e in sorted(events.values(), key=lambda e: (e["event_date"] or "", e["event_name"]))]
    events_by_key = {e["event_key"]: e for e in events}

    results_by_url = {r["scorecard_url"]: r for r in result_records if r["scorecard_url"]}
    cards = []
    ends = []
    exact_url_links = 0
    fallback_links = 0
    for index, source in enumerate(scorecard_rows, start=1):
        name = clean(source.get("Member name"))
        mnum = member_number(name)
        event_id = str(clean(source.get("Event ID")) or "")
        date = str(clean(source.get("Event date")) or "")
        title = str(clean(source.get("Event")) or "Unknown event")
        url_value = clean(source.get("Scorecard URLs"))
        urls = [part.strip() for part in str(url_value or "").split(";") if part.strip()]
        link = results_by_url.get(urls[0]) if urls else None
        if link:
            exact_url_links += 1
        if not link:
            ekey = event_lookup.get((mnum, event_id_norm(event_id))) or event_names.get((date, title))
            if ekey:
                fallback_links += 1
            else:
                ekey = key_hash(date, title, event_id_norm(event_id))
        else:
            ekey = link["event_key"]
        card_id = key_hash(mnum, ekey, urls[0] if urls else index)
        card_ends = parse_ends(source.get("Comma-delimited ends"))
        for end in card_ends:
            ends.append({
                "end_id": key_hash(card_id, end["round_name"], end["distance"], end["target"], end["end_number"], end["line_number"]),
                "card_id": card_id,
                "member_number": mnum,
                "round_name": end["round_name"],
                "distance": end["distance"],
                "target": end["target"],
                "end_number": end["end_number"],
                "arrow_1": end["arrows"][0], "arrow_2": end["arrows"][1], "arrow_3": end["arrows"][2],
                "arrow_4": end["arrows"][3], "arrow_5": end["arrows"][4], "arrow_6": end["arrows"][5],
                "end_score": end["end_score"], "cumulative_score": end["cumulative_score"],
                "average": end["average"], "verification": end["verification"], "line_number": end["line_number"],
            })
        card = {
            "card_id": card_id,
            "member_number": mnum,
            "member_name": name,
            "event_key": ekey,
            "event_date": date or None,
            "event_name": title,
            "event_id": event_id,
            "original_recorded_name": clean(source.get("Original recorded name")),
            "reported_end_count": number_or_none(source.get("Number of ends")) or 0,
            "scorecard_url": urls[0] if urls else None,
            "scorecard_urls": urls,
            "expanded_end_count": len(card_ends),
            "verified_end_count": sum(1 for end in card_ends if end["verification"] == "Verified"),
            "ends_needing_review": sum(1 for end in card_ends if end["verification"] not in {"Verified", "Captured"}),
            "link_method": "scorecard URL" if link else ("member + event" if ekey in events_by_key else "scorecard only"),
        }
        cards.append(card)

    def simpler(rows_in, fields):
        return [{key: clean(row.get(key)) for key in fields} for row in rows_in]

    milestones = []
    for i, row in enumerate(earned_rows):
        name = clean(row.get("Recorded name"))
        if not name: continue
        milestones.append({
            "evidence_id": key_hash(member_number(name), row.get("Milestone ID"), row.get("First / occurrence date"), i),
            "member_number": member_number(name), "member_name": name,
            "milestone_id": clean(row.get("Milestone ID")), "milestone_name": clean(row.get("Milestone")),
            "occurrence_date": str(clean(row.get("First / occurrence date")) or "") or None,
            "evidence": clean(row.get("Evidence")), "status": clean(row.get("Status")) or "Provisional",
        })
    catalogue = []
    for row in catalogue_rows:
        if not clean(row.get("ID")): continue
        catalogue.append({
            "milestone_id": clean(row.get("ID")), "category": clean(row.get("Category")), "milestone_name": clean(row.get("Milestone")),
            "award_type": clean(row.get("Award type")), "frequency": clean(row.get("Frequency")), "unlock_rule": clean(row.get("Unlock rule")),
            "threshold": number_or_none(row.get("Threshold")), "measure": clean(row.get("Measure")), "badge_family": clean(row.get("Badge family")),
            "required_data": clean(row.get("Required data")), "comparison_scope": clean(row.get("Comparison scope")),
            "evaluation": clean(row.get("Evaluation")), "notes": clean(row.get("Notes")),
        })
    coverage = [{"year": str(clean(r.get("Year"))), "captured_event_records": number_or_none(r.get("Captured event records")), "events_with_results": number_or_none(r.get("Events with result rows")), "result_rows": number_or_none(r.get("Result rows")), "positive_result_rows": number_or_none(r.get("Positive result rows")), "linked_scorecard_urls": number_or_none(r.get("Linked scorecard URLs")), "verified_scorecards": number_or_none(r.get("Scorecards with verified ends")), "verified_ends": number_or_none(r.get("Verified ends"))} for r in coverage_rows if clean(r.get("Year"))]
    growth_monthly = [{"month": str(clean(r.get("First attendance month"))), "new_members": number_or_none(r.get("New recorded people")), "cumulative_members": number_or_none(r.get("Cumulative recorded people"))} for r in monthly_rows if clean(r.get("First attendance month"))]
    growth_yearly = [{"year": str(clean(r.get("First attendance year"))), "new_members": number_or_none(r.get("New recorded people")), "cumulative_members": number_or_none(r.get("Cumulative recorded people"))} for r in yearly_rows if clean(r.get("First attendance year"))]
    source_urls = []
    for i, row in enumerate(source_rows):
        if not clean(row.get("Source URL")): continue
        scorecard_urls = []
        for key in ("Scorecard URLs", "Award URLs"):
            try:
                val = json.loads(row.get(key) or "[]")
                if isinstance(val, list): scorecard_urls.extend(v for v in val if v)
            except (json.JSONDecodeError, TypeError): pass
        source_urls.append({
            "source_id": key_hash(row.get("Date"), row.get("Event ID"), row.get("Type"), row.get("Source URL"), i),
            "event_date": str(clean(row.get("Date")) or "") or None, "event_name": clean(row.get("Event")),
            "event_id": clean(row.get("Event ID")), "source_type": clean(row.get("Type")),
            "source_url": clean(row.get("Source URL")), "final_url": clean(row.get("Final URL")),
            "capture_status": clean(row.get("Capture status")), "http_status": clean(row.get("HTTP status")),
            "sha256": clean(row.get("SHA-256")), "archive_path": clean(row.get("Archive path")), "related_urls": scorecard_urls,
        })
    data_quality = []
    for i, row in enumerate(quality_rows):
        if not clean(row.get("Issue")): continue
        name = clean(row.get("Member"))
        data_quality.append({
            "issue_id": key_hash(row.get("Issue"), row.get("Date"), name, row.get("Event ID"), row.get("Scorecard URL"), i),
            "issue": clean(row.get("Issue")), "event_date": str(clean(row.get("Date")) or "") or None,
            "member_number": member_number(name), "member_name": name, "event_id": clean(row.get("Event ID")),
            "scorecard_url": clean(row.get("Scorecard URL")), "review": clean(row.get("Review")),
        })

    snapshot = {
        "meta": {"source_file": book_path.name, "snapshot_through": "2026-11-22", "generated_on": "2026-11-26", "source_sha256": hashlib.sha256(book_path.read_bytes()).hexdigest(), "member_number_scheme": "stable six-digit generated identifiers; not official SWFA membership numbers", "attendance_rule": "score > 0 attended; score = 0 registered, did not attend; no result row means no recorded registration", "score_rule": "M counts as 0; X is a special 10. Incomplete or unverified arrows are not treated as misses.", "member_count": len(members), "result_count": len(result_records), "event_count": len(events), "scorecard_count": len(cards), "end_count": len(ends), "milestone_evidence_count": len(milestones), "source_url_count": len(source_urls), "data_quality_count": len(data_quality), "scorecard_exact_url_links": exact_url_links, "scorecard_event_fallback_links": fallback_links},
        "members": members, "events": events, "results": result_records, "scorecards": cards, "ends": ends,
        "milestones": milestones, "milestone_catalogue": catalogue, "coverage": coverage,
        "growth_monthly": growth_monthly, "growth_yearly": growth_yearly, "source_urls": source_urls,
        "data_quality": data_quality,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    json_path = OUT / "quiver-snapshot.json.gz"
    with gzip.open(json_path, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(snapshot, f, ensure_ascii=False, separators=(",", ":"))
    with register_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["Member number", "First name", "Last name", "Full name", "Original recorded name", "First attended", "Last attended", "Lifetime attended shoots"])
        for member in sorted(members, key=lambda x: norm(x["name"])):
            pieces = member["name"].split()
            writer.writerow([member["member_number"], pieces[0] if pieces else "", " ".join(pieces[1:]), member["name"], member["original_name"], member["first_attended"], member["last_attended"], member["lifetime_attended_events"]])
    print(json.dumps({"output": str(json_path), "register": str(register_path), **snapshot["meta"], "unmatched_scorecard_links": len(cards) - exact_url_links - fallback_links, "compressed_bytes": json_path.stat().st_size}, indent=2))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/prepare_snapshot.py <QUIVER_Formula_Dashboard.xlsx>")
    main(sys.argv[1])
