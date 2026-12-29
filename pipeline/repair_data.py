#!/usr/bin/env python3
"""
One-off repair for co_data.csv / cr_data.csv / journey_data.csv:
  * removes duplicate rows (same campaign / campaign-day / journey-day) using the same
    rules as the pipeline: one-time campaigns keep the most complete row, day-level
    rows keep the newest one;
  * writes every date column as YYYY-MM-DD.
No numbers are changed; rows are only removed when another row covers the same key.
The pipeline applies these rules on every run, so this is only needed for data that
was written before the fix.

Usage:  python3 pipeline/repair_data.py [--data-dir public] [--dry-run]
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from master_pipeline import REPO_ROOT, KEY_COLUMNS, dedupe_rows, read_master  # noqa: E402

FILES = {"co": "co_data.csv", "cr": "cr_data.csv", "journey": "journey_data.csv"}
SUMS = {"co": ["sent", "Delivered", "Clicks", "OrderSuccess"], "cr": ["sent", "Delivered", "Clicks", "OrderSuccess"],
        "journey": ["Total_Sent", "Total_Delivered", "Total_Clicks", "Orders"]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-dir", default=os.path.join(REPO_ROOT, "public"))
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    for key, fname in FILES.items():
        path = os.path.join(args.data_dir, fname)
        df = read_master(path)
        df = df.assign(_src=0, _pos=np.arange(len(df)))
        fixed, removed = dedupe_rows(df, key)
        fixed = fixed.drop(columns=["_src", "_pos"])
        before = {c: df[c].sum() for c in SUMS[key] if c in df.columns}
        after = {c: fixed[c].sum() for c in SUMS[key] if c in fixed.columns}
        print(f"{fname}: {len(df):,} rows -> {len(fixed):,} ({removed:,} duplicates of {' + '.join(KEY_COLUMNS[key])} removed)")
        for c in before:
            print(f"    {c:<14} {before[c]:>16,.0f} -> {after[c]:>16,.0f}")
        if not args.dry_run:
            tmp = path + ".tmp"
            fixed.to_csv(tmp, index=False)
            os.replace(tmp, path)
    if args.dry_run:
        print("Dry run: nothing written.")


if __name__ == "__main__":
    main()
