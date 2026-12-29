#!/usr/bin/env python3
"""
Applies the journey list (default: journey_list.csv) to an existing
journey_data.csv: fills Product_Segment, Audience_Type and Journey_Type for every
journey found in the list (matched by Journey_ID, then by Journey_Name).

Only those three columns are changed. Every other value is written back exactly
as it was read (the file is processed as text, so numbers keep their format).
The pipeline (master_pipeline.py) applies the same list on every run; this script
is for updating data that is already live.

Usage:
  python3 pipeline/apply_journey_list.py [--data public/journey_data.csv]
                                          [--list "journey_list.csv"] [--dry-run]
"""
import argparse
import csv
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from master_pipeline import JOURNEY_TYPE_ALIASES, REPO_ROOT, load_journey_list, normalize_name  # noqa: E402

COLUMNS = {"product": "Product_Segment", "audience": "Audience_Type", "journey_type": "Journey_Type"}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", default=os.path.join(REPO_ROOT, "public", "journey_data.csv"))
    ap.add_argument("--list", default=os.path.join(REPO_ROOT, "journey_list.csv"))
    ap.add_argument("--dry-run", action="store_true", help="Only report what would change")
    args = ap.parse_args()

    jlist = load_journey_list(args.list)
    if jlist is None:
        sys.exit(f"Journey list not found: {args.list}")

    with open(args.data, newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = list(reader)

    idx = {c: header.index(c) for c in ["Journey_ID", "Journey_Name", *COLUMNS.values()] if c in header}
    missing = [c for c in COLUMNS.values() if c not in idx]
    if missing:
        sys.exit(f"{args.data} has no column(s): {', '.join(missing)}")

    changed_cells = matched = 0
    unmatched = {}
    for r in rows:
        jid = normalize_name(r[idx["Journey_ID"]]) if "Journey_ID" in idx else ""
        jname = normalize_name(r[idx["Journey_Name"]]).upper() if "Journey_Name" in idx else ""
        info = jlist["by_id"].get(jid) or jlist["by_name"].get(jname)
        if not info:
            # not in the list: only align old spellings (Lifecyle -> Lifecycle, Other -> Others)
            jt = r[idx["Journey_Type"]]
            if jt in JOURNEY_TYPE_ALIASES:
                r[idx["Journey_Type"]] = JOURNEY_TYPE_ALIASES[jt]
                changed_cells += 1
            key = (jid, r[idx["Journey_Name"]] if "Journey_Name" in idx else "")
            unmatched[key] = unmatched.get(key, 0) + 1
            continue
        matched += 1
        for key, col in COLUMNS.items():
            if key in info and r[idx[col]] != info[key]:
                r[idx[col]] = info[key]
                changed_cells += 1

    print(f"{matched:,} of {len(rows):,} rows matched the journey list; {changed_cells:,} cells updated.")
    if unmatched:
        print(f"{len(unmatched)} journey(s) not in the list (left unchanged):")
        for (jid, name), n in list(unmatched.items())[:20]:
            print(f"  - {name} ({jid}): {n} row(s)")
    if args.dry_run:
        print("Dry run: nothing written.")
        return

    tmp = args.data + ".tmp"
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        w.writerows(rows)
    os.replace(tmp, args.data)
    print(f"Wrote {args.data}")


if __name__ == "__main__":
    main()
