#!/usr/bin/env python3
"""
Master WebEngage pipeline: cleans a raw WebEngage export (e.g. today_data.csv) and
builds co_data.csv, cr_data.csv and journey_data.csv for the dashboard.

Script version of Master_Pipeline_Cleaning.ipynb. Differences from the notebook:
  * Never touches the live dashboard files. It reads the current files from
    --data-dir and writes the *new* versions to --out-dir; the dashboard server
    backs up the live files and copies these in only when someone clicks Apply.
  * Campaign-name fixes, exclusions, team emails and journey maps live in
    pipeline/config.json instead of being edited in code.
  * Validates required columns before doing any work.
  * Reports progress as machine-readable "@@EVENT {json}" lines on stdout,
    alongside the same human-readable log the notebook printed.
  * Week numbers use the ISO week-year (29 Dec 2025 is 202601, not 202501).

Usage:
  python3 pipeline/master_pipeline.py --input today_data.csv --data-dir public \
      --out-dir /tmp/run --config pipeline/config.json [--refs-dir pipeline/refs]
"""
import argparse
import json
import os
import re
import sys
import traceback
import warnings

import numpy as np
import pandas as pd


COMMS_COLS = ["Layout Name", "Title/Subject Line", "Message", "Image", "Key-value Pairs"]

OUT_FILES = {"co": "co_data.csv", "cr": "cr_data.csv", "journey": "journey_data.csv"}

# Cost per message (INR), rounded typical rates. Change them here if yours differ.
CHANNEL_COST = {"PNS": 0.02, "PS": 0.02, "S": 0.15, "W": 0.50, "E": 0.03, "RCS": 0.25, "INAPP": 0.0}

STEPS = [
    ("load", "Load & validate raw file"),
    ("audit", "Audit campaign names"),
    ("comms", "Build comms reference"),
    ("co", "One-time campaigns (co_data)"),
    ("cr", "Recurring campaigns (cr_data)"),
    ("journey", "Journey campaigns (journey_data)"),
    ("report", "Databricks QC check"),
]


# --------------------------------------------------------------------------
# Event / log helpers
# --------------------------------------------------------------------------
def emit(event_type, **payload):
    """Machine-readable event for the dashboard (one JSON object per line)."""
    payload["type"] = event_type
    sys.stdout.write("@@EVENT " + json.dumps(payload, default=_json_default) + "\n")
    sys.stdout.flush()


def log(msg=""):
    print(msg, flush=True)


def _json_default(o):
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return None if np.isnan(o) else float(o)
    if isinstance(o, (pd.Timestamp,)):
        return o.strftime("%Y-%m-%d")
    if isinstance(o, set):
        return sorted(o)
    return str(o)


class PipelineError(Exception):
    pass


def step(step_id, status, **extra):
    emit("step", id=step_id, status=status, **extra)


# --------------------------------------------------------------------------
# Name & channel helpers (unchanged from the notebook)
# --------------------------------------------------------------------------
def extract_mode(channel_str):
    ch = str(channel_str).strip().upper()
    if not ch or ch == "NAN":
        return np.nan
    letter = ch[0]
    num_str = ch[1:]
    num = int(num_str) if num_str.isdigit() else 0
    if letter == "P":
        return "PS" if num % 2 != 0 else "PNS"
    elif letter == "S":
        return "S"
    elif letter == "W":
        return "W"
    elif letter == "E":
        return "E"
    elif letter == "R":
        return "RCS"
    elif letter == "I":
        return "INAPP"
    return np.nan


def normalize_name(name):
    if not name or pd.isna(name):
        return ""
    return " ".join(str(name).replace("\xa0", " ").split())


def iso_week_key(dt_series):
    """YYYYWW using the ISO week-year, so year-boundary weeks are correct."""
    iso = dt_series.dt.isocalendar()
    return (iso.year.astype(int) * 100 + iso.week.astype(int)).astype(int)


def first_non_null(s):
    s = s.dropna()
    return s.iloc[0] if len(s) > 0 else np.nan


class NameRules:
    def __init__(self, cfg):
        self.update = dict(cfg.get("campaign_name_fixes", {}))
        self.remove = set(cfg.get("campaigns_to_remove", []))
        # Exclusions match regardless of case/spaces (names are upper-cased while cleaning,
        # so a case-sensitive check silently missed entries like "SDK_Test")
        self.remove_keys = {self.key(n) for n in self.remove}
        self.team = {e.strip().lower() for e in cfg.get("team_emails", []) if str(e).strip()}
        self.only_team = bool(cfg.get("only_team_campaigns", False))

    @staticmethod
    def key(name):
        return " ".join(str(name or "").split()).upper()

    def is_removed(self, raw_name, fixed_name=None):
        return self.key(raw_name) in self.remove_keys or (fixed_name is not None and self.key(fixed_name) in self.remove_keys)

    def is_team_member(self, email_str):
        if not email_str or pd.isna(email_str):
            return False
        return str(email_str).strip().lower() in self.team

    def lookup_fix(self, name):
        return self.update.get(name, self.update.get(name.upper(), name))

    def auto_fix(self, cname):
        if not cname or pd.isna(cname):
            return ""
        raw = str(cname).strip()
        cname = raw.upper()
        cname = self.update.get(raw, self.update.get(cname, cname))
        m = re.match(r'^(\d{4})0(\d{2})0?(\d{2})_(.*)', cname)
        if m:
            cname = f"{m.group(1)}{m.group(2)}{m.group(3)}_{m.group(4)}"
        cname = re.sub(r'-EXP-W00_', '-EXP-X00-W00_', cname)
        cname = re.sub(r'_1590_AIND_', '_1590AIND_', cname)
        return cname

    def audit(self, raw_name):
        if not raw_name or pd.isna(raw_name):
            return False, "Missing / Empty Campaign Name", "Provide non-empty campaign name"
        clean_name = str(raw_name).strip()
        if self.is_removed(clean_name):
            return True, "Excluded (In campaigns_to_remove)", "None (Excluded)"

        fixed_name = self.lookup_fix(clean_name)
        m = re.match(r'^(\d{4})0(\d{2})0?(\d{2})_(.*)', fixed_name)
        if m:
            fixed_name = f"{m.group(1)}{m.group(2)}{m.group(3)}_{m.group(4)}"
        fixed_name = re.sub(r'^(\d{6})0(\d{2})_', r'\1\2_', fixed_name)
        fixed_name = re.sub(r'^(\d{6})1(\d{2})_', r'\1\2_', fixed_name)
        fixed_name = re.sub(r'-EXP-W00_', '-EXP-X00-W00_', fixed_name)
        fixed_name = re.sub(r'_1590_AIND_', '_1590AIND_', fixed_name)
        fixed_name = re.sub(r'_C0RUSHP_', '_CORUSHP_', fixed_name)
        fixed_name = re.sub(r'_CEOUSHP_', '_COOUSHP_', fixed_name)
        fixed_name = re.sub(r'1590FIND-FAS-', '1590FIND_FAS-', fixed_name)

        parts = fixed_name.split("_")
        if len(parts) < 5:
            return False, f"Invalid Structure: {len(parts)} parts (expected >= 5 separated by '_')", "Format as <YYYYMMDD>_<TypeAudienceSegment>_<Cohort>_<Segments>_<Channel>"
        if not re.match(r'^\d{8}$', parts[0]):
            return False, f"Invalid Date prefix: '{parts[0]}' (expected 8-digit YYYYMMDD)", "Fix date prefix to YYYYMMDD"
        if not re.match(r'^(CO|CR|CS|CT|CP|CM)[A-Z0-9]{5}$', parts[1]):
            return False, f"Invalid Type/Audience/Segment: '{parts[1]}' (expected 7 chars like CORUSHP)", "Fix segment prefix (e.g. CORUSHP)"
        if not re.match(r'^\d{4}[A-Z0-9]{4}$', parts[2]):
            return False, f"Invalid Cohort/Demographics: '{parts[2]}' (expected 8 chars like 1590AIND)", "Fix cohort string to 1590AIND format"
        if pd.isna(extract_mode(parts[-1])):
            return False, f"Invalid Channel/Mode ending: '{parts[-1]}' (cannot extract Mode: P, S, W, E, R, I)", "Ensure channel suffix ends with P0, W0, S0, etc."

        status = "Auto-Fixed / Mapped" if fixed_name != clean_name else "Valid Standard"
        return True, status, fixed_name




# --------------------------------------------------------------------------
# Dates: never let pandas guess the format
# --------------------------------------------------------------------------
# Older files store dates as DD/MM/YY (e.g. 01/11/26 = 1 Nov 2026), newer ones as
# YYYY-MM-DD. Letting pandas guess read 01/11/26 as 11 Jan 2026, which kept stale rows
# (duplicating campaigns) and dropped others. Slash dates are always day-first here,
# the same rule the dashboard uses.
DATE_COLUMNS = ("Campaign_Start_Date", "Campaign_End_Date", "Day")


def parse_dates(values):
    s = pd.Series(values).astype("string").str.strip()
    out = pd.Series(pd.NaT, index=s.index, dtype="datetime64[ns]")
    rules = [
        (r"^\d{4}-\d{1,2}-\d{1,2}", lambda x: pd.to_datetime(x.str[:10], format="%Y-%m-%d", errors="coerce")),
        (r"^\d{1,2}/\d{1,2}/\d{2}$", lambda x: pd.to_datetime(x, format="%d/%m/%y", errors="coerce")),
        (r"^\d{1,2}/\d{1,2}/\d{4}$", lambda x: pd.to_datetime(x, format="%d/%m/%Y", errors="coerce")),
        (r"^\d{1,2}-\d{1,2}-\d{4}$", lambda x: pd.to_datetime(x, format="%d-%m-%Y", errors="coerce")),
        (r"^\d{1,2}-\d{1,2}-\d{2}$", lambda x: pd.to_datetime(x, format="%d-%m-%y", errors="coerce")),
    ]
    done = pd.Series(False, index=s.index)
    for pattern, conv in rules:
        m = s.str.match(pattern).fillna(False).astype(bool) & ~done
        if m.any():
            out[m] = conv(s[m])
            done |= m
    rest = ~done & s.notna() & (s != "")
    if rest.any():
        out[rest] = pd.to_datetime(s[rest], dayfirst=True, errors="coerce", format="mixed")
    return out


def iso_dates(values):
    """Same dates as YYYY-MM-DD strings (blank when missing)."""
    d = parse_dates(values)
    return d.dt.strftime("%Y-%m-%d").where(d.notna(), None)


# Rows that describe the same thing; a file may contain each key only once
KEY_COLUMNS = {
    "co": ["campaign_id"],
    "cr": ["campaign_id", "Campaign_Start_Date"],
    "journey": ["Day", "Journey_ID", "Channel"],
}


CO_SUM_COLS = ["sent", "Delivered", "Clicks", "OrderSuccess", "Cost"]


def _merge_campaign_rows(rows):
    """rows: one campaign's rows (DataFrame). Overlapping date ranges = the same data
    counted twice -> keep the most complete row (most sent, then latest end, then newest).
    Non-overlapping ranges = separate pieces of the campaign (e.g. the send day and later
    conversions) -> add them up into one row."""
    rows = rows.sort_values(["Campaign_Start_Date", "Campaign_End_Date"], na_position="last")
    pieces = []  # list of DataFrames, each a set of mutually overlapping rows
    cur, cur_end = [], None
    for _, r in rows.iterrows():
        start, end = r["Campaign_Start_Date"], r["Campaign_End_Date"] or r["Campaign_Start_Date"]
        if cur and start is not None and cur_end is not None and start > cur_end:
            pieces.append(cur)
            cur, cur_end = [], None
        cur.append(r)
        cur_end = max(cur_end, end) if (cur_end is not None and end is not None) else (end or cur_end)
    if cur:
        pieces.append(cur)
    best = []
    for group in pieces:
        g = pd.DataFrame(group)
        g = g.assign(_sent=pd.to_numeric(g.get("sent"), errors="coerce").fillna(0))
        g = g.sort_values(["_sent", "Campaign_End_Date", "_src", "_pos"], ascending=False, na_position="last")
        best.append(g.drop(columns="_sent").iloc[0])
    if len(best) == 1:
        return best[0]
    merged = best[0].copy()
    for c in CO_SUM_COLS:
        if c in merged.index:
            merged[c] = sum(pd.to_numeric(b[c], errors="coerce") or 0 for b in best)
    merged["Campaign_Start_Date"] = min(b["Campaign_Start_Date"] for b in best if b["Campaign_Start_Date"])
    merged["Campaign_End_Date"] = max((b["Campaign_End_Date"] or b["Campaign_Start_Date"]) for b in best)
    sent, deliv, clicks, orders, cost = (float(merged.get(c) or 0) for c in ["sent", "Delivered", "Clicks", "OrderSuccess", "Cost"])
    ratios = {"Cost/sent": cost / sent if sent else 0.0, "Delivered/Sent": deliv / sent if sent else 0.0,
              "Clicks/Delivered(CTR)": clicks / deliv if deliv else 0.0, "OrderSuccess/Clicks(CR)": orders / clicks if clicks else 0.0,
              "Cost/Order": cost / orders if orders else 0.0, "Order/Sent": orders / sent if sent else 0.0}
    for c, v in ratios.items():
        if c in merged.index:
            merged[c] = v
    merged["_src"], merged["_pos"] = max(b["_src"] for b in best), max(b["_pos"] for b in best)
    return merged


def dedupe_rows(df, key):
    """Keeps one row per key. `_src` 1 = from this upload, 0 = from the current file;
    `_pos` = position in the file (later = newer). Returns (df, rows_removed).
    Day-level files (cr, journey): the newest row wins.
    One-time campaigns (co, one row per campaign): see _merge_campaign_rows."""
    keys = KEY_COLUMNS.get(key)
    if not keys or df.empty or not all(k in df.columns for k in keys):
        return df, 0
    df = df.copy()
    for k in keys:
        if k not in DATE_COLUMNS:  # ids compare as trimmed text ("1234" == 1234)
            df[k] = df[k].astype("string").str.strip()
    dup = df.duplicated(keys, keep=False)
    if not dup.any():
        return df, 0
    if key == "co":
        merged = [_merge_campaign_rows(g) for _, g in df[dup].groupby(keys, sort=False)]
        out = pd.concat([df[~dup], pd.DataFrame(merged)], ignore_index=True)
    else:
        out = df.sort_values(["_src", "_pos"]).drop_duplicates(keys, keep="last")
    out = out.sort_values(["_src", "_pos"])
    return out, len(df) - len(out)


# --------------------------------------------------------------------------
# Journey list mapping (product line, audience type, journey type per journey)
# --------------------------------------------------------------------------
REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JOURNEY_LIST_COLUMNS = {
    "id": ["journey_id", "journey id", "id"],
    "name": ["journey_name", "journey name", "name"],
    "product": ["product line", "product_line", "product_segment", "product segment", "product"],
    "audience": ["audience", "audience type", "audience_type"],
    "journey_type": ["journey type", "journey_type", "type"],
}


def read_csv_any_encoding(path, **kw):
    """Excel-saved CSVs are often Windows-1252, not UTF-8."""
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return pd.read_csv(path, encoding=enc, **kw)
        except UnicodeDecodeError:
            continue
    return pd.read_csv(path, encoding="latin-1", encoding_errors="replace", **kw)


def load_journey_list(path):
    """Returns {"by_id": {id: info}, "by_name": {NAME: info}, "file": name} or None.
    info = {"product": .., "audience": .., "journey_type": ..} (missing values omitted)."""
    if not path or not os.path.exists(path):
        return None
    df = read_csv_any_encoding(path, dtype=str)
    cols = {str(c).strip().lower(): c for c in df.columns}
    found = {}
    for key, names in JOURNEY_LIST_COLUMNS.items():
        found[key] = next((cols[n] for n in names if n in cols), None)
    if not found["id"] and not found["name"]:
        raise PipelineError(f"Journey list {os.path.basename(path)} needs a journey_id or journey_name column. Columns found: {', '.join(map(str, df.columns))}")
    clean = lambda v: normalize_name(v) if isinstance(v, str) else ""
    by_id, name_infos = {}, {}
    for _, r in df.iterrows():
        info = {}
        for k in ("product", "audience", "journey_type"):
            if found[k]:
                v = clean(r[found[k]])
                if v:
                    info[k] = v
        if not info:
            continue
        jid = clean(r[found["id"]]) if found["id"] else ""
        jname = clean(r[found["name"]]).upper() if found["name"] else ""
        if jid:
            by_id[jid] = info
        if jname:
            name_infos.setdefault(jname, []).append(info)
    # A name shared by several journeys is only used for matching if they all agree
    by_name, ambiguous = {}, []
    for n, infos in name_infos.items():
        if all(i == infos[0] for i in infos):
            by_name[n] = infos[0]
        else:
            ambiguous.append(n)
    return {"by_id": by_id, "by_name": by_name, "file": os.path.basename(path), "ambiguous_names": sorted(ambiguous)}


# Spellings used by the old name-based maps -> the journey list's spelling
JOURNEY_TYPE_ALIASES = {"Lifecyle": "Lifecycle", "Other": "Others"}


def normalize_journey_types(df):
    if "Journey_Type" in df.columns:
        df["Journey_Type"] = df["Journey_Type"].replace(JOURNEY_TYPE_ALIASES)
    return df


def apply_journey_list(df, jlist, id_col="Journey_ID", name_col="Journey_Name"):
    """Fills Product_Segment / Audience_Type / Journey_Type from the journey list.
    Matches on journey ID first, then on journey name. Metrics are never touched.
    Returns (df, matched_mask)."""
    if jlist is None or df.empty:
        return df, pd.Series(False, index=df.index)
    ids = df[id_col].map(lambda v: normalize_name(v) if isinstance(v, str) else "") if id_col in df.columns else pd.Series("", index=df.index)
    names = df[name_col].map(lambda v: normalize_name(v).upper() if isinstance(v, str) else "") if name_col in df.columns else pd.Series("", index=df.index)
    infos = [jlist["by_id"].get(i) or jlist["by_name"].get(n) for i, n in zip(ids, names)]
    matched = pd.Series([i is not None for i in infos], index=df.index)
    for key, col in (("product", "Product_Segment"), ("audience", "Audience_Type"), ("journey_type", "Journey_Type")):
        vals = pd.Series([(i or {}).get(key) for i in infos], index=df.index)
        if col not in df.columns:
            df[col] = np.nan
        df[col] = vals.where(vals.notna(), df[col])
    return df, matched

# --------------------------------------------------------------------------
# Master rolling update (writes to out_dir, never to the live data dir)
# --------------------------------------------------------------------------
RENAME_MAP = {
    'Sent': 'sent', 'clicks': 'Clicks', 'cost_per_comm': 'Cost/Comm',
    'delivery_rate': 'Delivered/Sent', 'click_through_rate': 'Clicks/Delivered(CTR)',
    'conversion_rate': 'OrderSuccess/Clicks(CR)', 'cost_per_order': 'Cost/Order',
    'order_per_sent': 'Order/Sent', 'cost_per_sent': 'Cost/sent'
}


def read_master(path):
    """Current file with ids as text and every date column as YYYY-MM-DD."""
    df = pd.read_csv(path, low_memory=False, dtype={"campaign_id": str, "Journey_ID": str}).rename(columns=RENAME_MAP)
    for c in DATE_COLUMNS:
        if c in df.columns:
            df[c] = iso_dates(df[c])
    return df


def update_master_file(fresh_df, key, master_path, out_path, date_col, cfg, historical_fallback=None, excluder=None, remap=None):
    """
    Same rules as the notebook:
      - Full dump (span > full_dump_threshold_days): keep history older than the
        fresh file's first date, replace everything after it.
      - Daily/incremental: keep master rows older than (max_date - rolling_window_days),
        replace the rest with the fresh rows.
    Returns (final_df, stats).
    """
    window = int(cfg.get("rolling_window_days", 25))
    full_threshold = int(cfg.get("full_dump_threshold_days", 60))
    name = os.path.basename(out_path)
    stats = {"file": name, "fresh_rows": int(len(fresh_df))}

    master = None
    if os.path.exists(master_path):
        try:
            master = read_master(master_path)
        except Exception as e:
            log(f"  ⚠️ Could not read current {name}: {e}")
    stats["existing_rows"] = int(len(master)) if master is not None else 0

    if fresh_df.empty:
        log(f"⚠️ No fresh data for {name}. The current file will be kept unchanged.")
        stats.update(mode="unchanged", final_rows=stats["existing_rows"], kept_rows=stats["existing_rows"], replaced_rows=0)
        return None, stats

    dt_series = parse_dates(fresh_df[date_col])
    fresh_min, fresh_max = dt_series.min(), dt_series.max()
    span = (fresh_max - fresh_min).days if pd.notna(fresh_min) and pd.notna(fresh_max) else 0
    stats.update(fresh_from=fresh_min, fresh_to=fresh_max, span_days=int(span))
    log(f"  🔍 Fresh span for {name}: {fresh_min:%Y-%m-%d} to {fresh_max:%Y-%m-%d} ({span} days)")

    kept = pd.DataFrame()
    if span > full_threshold:
        stats["mode"] = "full_dump"
        fallback = historical_fallback if historical_fallback and os.path.exists(historical_fallback) else master_path
        stats["history_source"] = os.path.basename(os.path.dirname(fallback)) + "/" + os.path.basename(fallback) if os.path.exists(fallback) else None
        if os.path.exists(fallback):
            try:
                hist = read_master(fallback)
                if not hist.empty and date_col in hist.columns:
                    kept = hist[parse_dates(hist[date_col]) < fresh_min].copy()
                    if not kept.empty:
                        log(f"  📜 Retained {len(kept):,} historical rows (< {fresh_min:%Y-%m-%d}) from {stats['history_source']}")
            except Exception as e:
                log(f"  ⚠️ Historical fallback note: {e}")
        final = fresh_df
        stats["cutoff"] = fresh_min
    else:
        stats["mode"] = "rolling"
        cutoff = fresh_max - pd.Timedelta(days=window)
        stats["cutoff"] = cutoff
        log(f"  📅 Enforcing {window}-Day Rolling Cutoff: {cutoff:%Y-%m-%d} (last {window} days up to {fresh_max:%Y-%m-%d})")
        final = fresh_df[dt_series >= cutoff].copy()
        log(f"  ✂️ Sliced fresh data to {window} days: {len(final):,} rows (discarded {len(fresh_df) - len(final):,} older rows)")
        stats["fresh_rows_used"] = int(len(final))
        if master is not None and not master.empty and date_col in master.columns:
            master_dt = parse_dates(master[date_col])
            # Keep history before the window AND anything newer than the upload's last day
            # (uploading an older file must not wipe newer data)
            newer = master_dt > fresh_max
            if newer.any():
                stats["newer_rows_kept"] = int(newer.sum())
                log(f"  ⏭️ Keeping {int(newer.sum()):,} existing row(s) dated after this upload's last day ({fresh_max:%d %b %Y}).")
            kept = master[(master_dt < cutoff) | newer].copy()
            # Days inside the window that the upload does not cover get deleted with nothing
            # to replace them (same behaviour as the notebook), so flag it loudly.
            gap = master[(master_dt >= cutoff) & (master_dt < fresh_min)]
            if len(gap):
                stats["gap_rows"] = int(len(gap))
                stats["gap_from"], stats["gap_to"] = cutoff, fresh_min - pd.Timedelta(days=1)
                stats["warning"] = (f"The upload starts on {fresh_min:%d %b %Y} but the {window}-day window starts on {cutoff:%d %b %Y}: "
                                    f"{len(gap):,} existing rows from {cutoff:%d %b} to {stats['gap_to']:%d %b} would be removed and not replaced. "
                                    f"Upload a file covering at least the last {window} days, or apply only if that is intended.")

    # Campaigns on the exclusion list are also dropped from the rows kept from the current file
    if not kept.empty and excluder is not None:
        name_cols = [c for c in ("raw_campaign_name", "campaign_name", "Journey_Name") if c in kept.columns]
        if name_cols:
            drop = kept[name_cols].apply(lambda r: any(excluder(v) for v in r if pd.notna(v)), axis=1)
            if drop.any():
                log(f"  🧹 Removed {int(drop.sum()):,} existing row(s) of excluded campaigns from {name}.")
                stats["cleaned_rows"] = int(drop.sum())
                kept = kept[~drop]

    # Re-apply mappings (e.g. the journey list) to the rows kept from the current file
    if not kept.empty and remap is not None:
        kept = remap(kept.copy())

    if not kept.empty:
        common = [c for c in final.columns if c in kept.columns]
        final = pd.concat([kept[common].assign(_src=0), final[common].assign(_src=1)], ignore_index=True)
    else:
        final = final.assign(_src=1)
    final["_pos"] = np.arange(len(final))
    # One row per campaign / campaign-day / journey-day: an upload replaces older copies
    # (the notebook never checked this, so overlapping uploads were added twice)
    final, dups = dedupe_rows(final, key)
    n_kept_left = int((final["_src"] == 0).sum())
    final = final.drop(columns=["_src", "_pos"])
    if dups:
        stats["duplicates_removed"] = int(dups)
        log(f"  🧬 Removed {dups:,} duplicate row(s) (same {' + '.join(KEY_COLUMNS[key])}); the newest upload's numbers are kept.")
    if not kept.empty:
        log(f"  🔄 Retained {n_kept_left:,} existing rows + {len(final) - n_kept_left:,} fresh rows = {len(final):,} total rows.")
        kept = kept.iloc[:n_kept_left]

    stats["kept_rows"] = int(len(kept))
    stats["replaced_rows"] = max(stats["existing_rows"] - stats["kept_rows"], 0)
    stats["final_rows"] = int(len(final))
    stats["delta_rows"] = stats["final_rows"] - stats["existing_rows"]
    if stats["existing_rows"] and stats["final_rows"] < 0.7 * stats["existing_rows"] and not stats.get("warning"):
        stats["warning"] = f"New file has {stats['final_rows']:,} rows vs {stats['existing_rows']:,} today (-{100 - 100 * stats['final_rows'] / stats['existing_rows']:.0f}%). Check the upload before applying."
    if stats.get("warning"):
        log(f"  ⚠️ {stats['warning']}")

    final.to_csv(out_path, index=False)
    log(f"  💾 Prepared {len(final):,} rows and {len(final.columns)} columns for '{name}' (not live until Apply).")
    return final, stats


# --------------------------------------------------------------------------
# Pipeline
# --------------------------------------------------------------------------
def run(args):
    with open(args.config, encoding="utf-8") as f:
        cfg = json.load(f)
    rules = NameRules(cfg)
    refs = args.refs_dir
    os.makedirs(args.out_dir, exist_ok=True)
    summary = {"input_file": os.path.basename(args.original_name or args.input), "files": {}, "warnings": []}

    emit("steps", steps=[{"id": i, "label": l} for i, l in STEPS])

    # ── Step 1: load ──────────────────────────────────────────────────────
    step("load", "running")
    log(f"🚀 Target Input Raw File: {summary['input_file']}")
    df_raw = pd.read_csv(args.input, low_memory=False)
    df_raw.columns = [str(c).strip() for c in df_raw.columns]
    log(f"✅ Loaded {len(df_raw):,} raw rows.")

    date_col = "Day" if "Day" in df_raw.columns else ("Start Date" if "Start Date" in df_raw.columns else "Campaign Start Date")
    clicks_col = "Unique Clicks" if "Unique Clicks" in df_raw.columns else ("Total Clicks" if "Total Clicks" in df_raw.columns else "Clicks")
    conv_col = "Unique Click-Through Conversions" if "Unique Click-Through Conversions" in df_raw.columns else ("Total Click-Through Conversions" if "Total Click-Through Conversions" in df_raw.columns else "Conversions")

    required = ["Campaign Name", "Campaign ID", "Type of Campaign", "Sent", "Delivered", date_col, clicks_col, conv_col]
    missing = [c for c in required if c not in df_raw.columns]
    if missing:
        raise PipelineError(
            f"The uploaded file is missing required column(s): {', '.join(missing)}. "
            f"Columns found: {', '.join(df_raw.columns[:40])}{' …' if len(df_raw.columns) > 40 else ''}"
        )
    if len(df_raw) == 0:
        raise PipelineError("The uploaded file has no data rows.")

    raw_dates = parse_dates(df_raw[date_col])
    bad_dates = int((raw_dates.isna() & df_raw[date_col].notna()).sum())
    if bad_dates:
        log(f"⚠️ {bad_dates:,} row(s) have a date that could not be read in '{date_col}'; they are skipped.")
    # Store as YYYY-MM-DD so min/max and comparisons are chronological
    df_raw[date_col] = raw_dates.dt.strftime("%Y-%m-%d").where(raw_dates.notna(), None)
    if raw_dates.notna().sum() == 0:
        raise PipelineError(f"Could not read any dates from the '{date_col}' column.")
    summary.update(raw_rows=int(len(df_raw)), date_col=date_col, raw_from=raw_dates.min(), raw_to=raw_dates.max(),
                   type_counts={str(k): int(v) for k, v in df_raw["Type of Campaign"].astype(str).str.strip().value_counts().items()})
    raw_has_comms = any(c in df_raw.columns for c in COMMS_COLS)
    log(f"📅 Date range in upload: {raw_dates.min():%Y-%m-%d} to {raw_dates.max():%Y-%m-%d}")
    log(f"📡 Raw file contains native comms columns: {raw_has_comms}")
    step("load", "done", detail=f"{len(df_raw):,} rows · {raw_dates.min():%d %b} – {raw_dates.max():%d %b %Y}")

    # ── Step 2: audit ─────────────────────────────────────────────────────
    step("audit", "running")
    log("=" * 72)
    log("🔍 AUDITING TEAM-CREATED CAMPAIGN NAMES (BEFORE CLEANING)...")
    log("=" * 72)
    created_by_col = next((c for c in df_raw.columns if c.strip().lower() in ['created by', 'created_by', 'createdby']), None)
    type_lower = df_raw['Type of Campaign'].astype(str).str.strip().str.lower()
    c_mask = type_lower.isin(['one-time', 'recurring'])
    if created_by_col:
        c_mask = c_mask & df_raw[created_by_col].apply(rules.is_team_member)
    else:
        log("ℹ️ No 'Created By' column found: auditing all one-time and recurring campaigns.")

    audit_rows = []
    if c_mask.any():
        sent_num = pd.to_numeric(df_raw['Sent'], errors='coerce').fillna(0)
        grp = df_raw[c_mask].assign(_sent=sent_num[c_mask]).groupby('Campaign ID')
        raw_campaigns = grp.agg(Campaign_Name=('Campaign Name', 'first'), Type=('Type of Campaign', 'first'), Sent=('_sent', 'sum')).reset_index()
        if created_by_col:
            raw_campaigns['Created_By'] = grp[created_by_col].first().values
        for _, row in raw_campaigns.iterrows():
            ok, status, action = rules.audit(row['Campaign_Name'])
            audit_rows.append({
                "campaign_id": str(row['Campaign ID']), "campaign_name": str(row['Campaign_Name']),
                "type": str(row['Type']).strip().title(), "created_by": str(row.get('Created_By', '') or ''),
                "sent": int(row['Sent']), "valid": bool(ok), "status": status, "action": action,
            })
    total_oc = df_raw.loc[type_lower.isin(['one-time', 'recurring']), 'Campaign ID'].nunique()
    active_invalid = [a for a in audit_rows if not a["valid"] and a["sent"] > 0]
    inactive_invalid = [a for a in audit_rows if not a["valid"] and a["sent"] == 0]
    auto_fixed = [a for a in audit_rows if a["valid"] and a["status"].startswith("Auto-Fixed")]
    log(f"👥 Inspected {len(audit_rows):,} team campaigns ({max(total_oc - len(audit_rows), 0):,} non-team campaigns skipped).")
    log(f"  • Valid / handled:            {len(audit_rows) - len(active_invalid) - len(inactive_invalid):,}")
    log(f"  • Auto-fixed / mapped:        {len(auto_fixed):,}")
    log(f"  • ⚠️ Active (Sent > 0) issues: {len(active_invalid):,}")
    log(f"  • ℹ️ Inactive (Sent = 0) issues: {len(inactive_invalid):,}")
    if active_invalid:
        log(f"⚠️ {len(active_invalid):,} active campaign names need attention. Add a fix or exclusion on the Data Upload page, then run again.")
    else:
        log("🎉 All active team campaign names are valid.")
    pd.DataFrame(audit_rows).to_csv(os.path.join(args.out_dir, "campaign_name_audit.csv"), index=False)
    emit("audit", inspected=len(audit_rows), active_invalid=active_invalid[:500], inactive_invalid_count=len(inactive_invalid),
         auto_fixed=auto_fixed[:500], active_invalid_count=len(active_invalid), auto_fixed_count=len(auto_fixed))
    summary["audit"] = {"inspected": len(audit_rows), "active_invalid": len(active_invalid), "inactive_invalid": len(inactive_invalid), "auto_fixed": len(auto_fixed)}
    step("audit", "warning" if active_invalid else "done",
         detail=f"{len(active_invalid)} active issue(s)" if active_invalid else f"{len(audit_rows):,} campaigns valid")

    # ── Step 3: comms reference ───────────────────────────────────────────
    step("comms", "running")
    comms_sources = []
    for fname in ["comms.csv", "last 120 days with comms.csv"]:
        p = os.path.join(refs, fname) if refs else fname
        if refs and os.path.exists(p):
            try:
                head = pd.read_csv(p, nrows=1).columns
                cols = ["Campaign ID"] + [c for c in COMMS_COLS if c in head]
                cdf = pd.read_csv(p, usecols=cols, low_memory=False)
                comms_sources.append(cdf)
                log(f"  📥 Loaded {len(cdf):,} rows from '{fname}'")
            except Exception as e:
                log(f"  ⚠️ Note loading {fname}: {e}")
    comms_lookup = None
    if comms_sources:
        allc = pd.concat(comms_sources, ignore_index=True)
        for c in COMMS_COLS:
            if c not in allc.columns:
                allc[c] = np.nan
        allc["Campaign ID"] = allc["Campaign ID"].astype(str).str.strip()
        allc["non_null_count"] = allc[COMMS_COLS].notna().sum(axis=1)
        allc["is_dummy"] = allc["Message"].astype(str).str.match(r'^\.{2,}$')
        allc = allc.sort_values(by=["is_dummy", "non_null_count"], ascending=[True, False])
        comms_lookup = allc.groupby("Campaign ID", as_index=False).agg({c: first_non_null for c in COMMS_COLS})
        log(f"✅ Comms reference ready: {len(comms_lookup):,} unique campaigns mapped.")
        step("comms", "done", detail=f"{len(comms_lookup):,} campaigns")
    else:
        log("ℹ️ No comms reference files (comms.csv / last 120 days with comms.csv) in pipeline/refs. Using the comms columns in the upload.")
        step("comms", "skipped", detail="no reference files")

    def enrich_with_comms(df, id_col='campaign_id'):
        if comms_lookup is None or df.empty:
            for c in COMMS_COLS:
                if c not in df.columns:
                    df[c] = np.nan
            return df
        df = df.copy()
        df['__cid_key'] = df[id_col].astype(str).str.strip()
        merged = df.merge(comms_lookup, left_on='__cid_key', right_on='Campaign ID', how='left', suffixes=('', '_ref'))
        for c in COMMS_COLS:
            ref_c = f"{c}_ref"
            if c in merged.columns and ref_c in merged.columns:
                merged[c] = merged[c].combine_first(merged[ref_c])
                merged.drop(columns=[ref_c], inplace=True)
            elif ref_c in merged.columns:
                merged[c] = merged[ref_c]
                merged.drop(columns=[ref_c], inplace=True)
            elif c not in merged.columns:
                merged[c] = np.nan
        if 'Campaign ID' in merged.columns and id_col != 'Campaign ID':
            merged.drop(columns=['Campaign ID'], inplace=True)
        merged.drop(columns=['__cid_key'], inplace=True, errors='ignore')
        return merged

    def ref_path(*parts):
        return os.path.join(refs, *parts) if refs else None

    def pick_fallback(first, second):
        for p in (first, second):
            if p and os.path.exists(p):
                return p
        return None

    df_raw["raw_campaign_name"] = df_raw["Campaign Name"].astype(str).str.strip()
    out_frames = {}

    def campaign_level_common(agg, cost_map, w1_override):
        start_dt = parse_dates(agg["Campaign_Start_Date"])
        agg = agg[start_dt.notna()].copy()
        start_dt = start_dt[start_dt.notna()]
        agg["Month"] = start_dt.dt.strftime("%Y%m").astype(int)
        agg["Year"] = start_dt.dt.year.astype(int)
        agg["Week"] = iso_week_key(start_dt)
        agg["Campaign_Type"] = agg["campaign_name"].str[9:11]
        agg["Audience_Type"] = agg["campaign_name"].str[11:13]
        agg["Product_Segment"] = agg["campaign_name"].str[13:16]
        agg["Gender"] = agg["campaign_name"].str[21:22]
        agg["Channel"] = agg["campaign_name"].str.split("_").str[-1].astype(str)
        agg["Mode"] = agg["Channel"].apply(extract_mode)
        agg["Cost/Comm"] = agg["Mode"].map(cost_map)
        if w1_override is not None:
            agg.loc[agg["Channel"] == "W1", "Cost/Comm"] = w1_override
        agg["Cost"] = np.where(agg["Mode"] == "W", agg["Delivered"] * agg["Cost/Comm"], agg["sent"] * agg["Cost/Comm"])
        agg["Age_Group"] = pd.to_numeric(agg["campaign_name"].str.split("_").str[2].str[:4], errors="coerce")
        agg["Location"] = agg["campaign_name"].str[22:25]
        segs = agg["campaign_name"].str.split("_").str[3].str.split("-", expand=True)
        for i in range(4):
            agg[f"Segment_{i + 1}"] = segs[i] if i in segs.columns else ""
        agg["Variant"] = agg["Channel"].str[-1]
        agg["Cost/sent"] = np.where(agg["sent"] > 0, agg["Cost"] / agg["sent"], 0.0)
        agg["Delivered/Sent"] = np.where(agg["sent"] > 0, agg["Delivered"] / agg["sent"], 0.0)
        agg["Clicks/Delivered(CTR)"] = np.where(agg["Delivered"] > 0, agg["Clicks"] / agg["Delivered"], 0.0)
        agg["OrderSuccess/Clicks(CR)"] = np.where(agg["Clicks"] > 0, agg["OrderSuccess"] / agg["Clicks"], 0.0)
        agg["Cost/Order"] = np.where(agg["OrderSuccess"] > 0, agg["Cost"] / agg["OrderSuccess"], 0.0)
        agg["Order/Sent"] = np.where(agg["sent"] > 0, agg["OrderSuccess"] / agg["sent"], 0.0)
        return agg

    CAMPAIGN_COLUMNS = [
        "raw_campaign_name", "campaign_name", "campaign_id",
        "sent", "Delivered", "Clicks", "OrderSuccess",
        "Campaign_Start_Date", "Campaign_End_Date", "Month", "Year", "Week",
        "Campaign_Type", "Audience_Type", "Product_Segment", "Mode", "Gender", "Channel",
        "Cost/Comm", "Cost", "Age_Group", "Location",
        "Segment_1", "Segment_2", "Segment_3", "Segment_4",
        "Variant", "Cost/sent", "Delivered/Sent",
        "Clicks/Delivered(CTR)", "OrderSuccess/Clicks(CR)", "Cost/Order", "Order/Sent",
    ] + COMMS_COLS

    journey_list = None  # loaded in the journey step

    def finish_file(key, fresh, date_field, fallback):
        final, stats = update_master_file(
            fresh, key, os.path.join(args.data_dir, OUT_FILES[key]), os.path.join(args.out_dir, OUT_FILES[key]),
            date_field, cfg, historical_fallback=fallback, excluder=(None if key == "journey" else rules.is_removed),
            remap=(lambda kept: normalize_journey_types(apply_journey_list(kept, journey_list)[0])) if key == "journey" else None)
        summary["files"][key] = stats
        if stats.get("warning"):
            summary["warnings"].append(f"{OUT_FILES[key]}: {stats['warning']}")
        emit("file", key=key, **stats)
        out_frames[key] = final
        step(key, "warning" if stats.get("warning") else ("skipped" if final is None else "done"),
             detail=f"{stats['final_rows']:,} rows ({stats.get('delta_rows', 0):+,})" if final is not None else "no fresh rows")

    name_col = df_raw["raw_campaign_name"]
    type_col = df_raw["Type of Campaign"].astype(str).str.strip().str.lower()
    is_co_name = name_col.str.match(r"^\d{6,9}_CO[A-Z0-9]", case=False)
    is_cs_name = name_col.str.match(r"^\d{6,9}_CS[A-Z0-9]", case=False)
    is_cr_name = name_col.str.match(r"^\d{6,9}_CR[A-Z0-9]", case=False)
    for col in ["Sent", "Delivered", clicks_col, conv_col]:
        df_raw[col] = pd.to_numeric(df_raw[col], errors="coerce").fillna(0)

    created_by_col = next((c for c in df_raw.columns if c.strip().lower() in ['created by', 'created_by', 'createdby']), None)
    if rules.only_team and not created_by_col:
        log("⚠️ 'Only campaigns created by team members' is on, but the upload has no 'Created By' column, so all creators are kept.")
        summary["warnings"].append("The upload has no 'Created By' column, so campaigns by other people could not be filtered out.")

    def filter_campaigns(frame, label):
        before_ids = frame["Campaign ID"].nunique()
        excluded = frame.apply(lambda r: rules.is_removed(r["raw_campaign_name"], r["campaign_name"]), axis=1) if len(frame) else pd.Series([], dtype=bool)
        frame = frame[~excluded]
        n_excluded = before_ids - frame["Campaign ID"].nunique()
        n_other = 0
        if rules.only_team and created_by_col and len(frame):
            team_mask = frame[created_by_col].apply(rules.is_team_member)
            other = frame[~team_mask]
            n_other = other["Campaign ID"].nunique()
            if n_other:
                creators = other[created_by_col].fillna("(blank)").astype(str).str.strip().value_counts()
                summary.setdefault("other_creators", {})
                for who, cnt in creators.items():
                    summary["other_creators"][who] = summary["other_creators"].get(who, 0) + int(cnt)
            frame = frame[team_mask]
        log(f"  🚫 {label}: removed {n_excluded:,} excluded campaign(s)" + (f" and {n_other:,} created by people outside the team list" if rules.only_team and created_by_col else "") + ".")
        return frame.copy()

    # ── Step 4: one-time ──────────────────────────────────────────────────
    step("co", "running")
    log("📦 Processing One-Time Campaigns (Campaign ID level with integrated comms)...")
    ot = df_raw[(is_co_name | is_cs_name | (type_col == "one-time")) & ~is_cr_name].copy()
    ot["campaign_name"] = ot["raw_campaign_name"].apply(rules.auto_fix)
    ot = filter_campaigns(ot, "one-time")
    ot["campaign_id"] = ot["Campaign ID"].astype(str).str.strip()
    co_rules = {
        "raw_campaign_name": ("raw_campaign_name", "first"), "campaign_name": ("campaign_name", "first"),
        "sent": ("Sent", "sum"), "Delivered": ("Delivered", "sum"), "Clicks": (clicks_col, "sum"),
        "OrderSuccess": (conv_col, "sum"), "Campaign_Start_Date": (date_col, "min"), "Campaign_End_Date": (date_col, "max"),
    }
    for c in COMMS_COLS:
        if c in ot.columns:
            co_rules[c] = (c, first_non_null)
    if ot.empty:
        agg_co = pd.DataFrame(columns=CAMPAIGN_COLUMNS)
    else:
        agg_co = ot.groupby("campaign_id", as_index=False, dropna=False).agg(**co_rules)
        agg_co = agg_co[agg_co["sent"] > 0].copy()
        agg_co = enrich_with_comms(agg_co, id_col='campaign_id')
        agg_co = campaign_level_common(agg_co, CHANNEL_COST, None)
    log(f"  {len(agg_co):,} one-time campaigns with sends in the upload.")
    # Names whose date is after the campaign's last activity are typos (e.g. 20261126_ for a
    # campaign that ran in January); the dashboard falls back to the real dates for these.
    if len(agg_co):
        name_dt = pd.to_datetime(agg_co["campaign_name"].str.extract(r"^(\d{8})_")[0], format="%Y%m%d", errors="coerce")
        last_dt = parse_dates(agg_co["Campaign_End_Date"])
        bad = agg_co[name_dt > last_dt + pd.Timedelta(days=1)]
        if len(bad):
            items = [f"{r.campaign_name} (ran {r.Campaign_Start_Date} to {r.Campaign_End_Date})" for r in bad.itertuples()]
            summary["name_date_mismatch"] = items
            log(f"  ⚠️ {len(bad)} campaign name(s) carry a date after the campaign's last activity (likely a typo): {'; '.join(items[:5])}{' …' if len(items) > 5 else ''}")
    finish_file("co", agg_co[CAMPAIGN_COLUMNS], "Campaign_Start_Date",
                pick_fallback(ref_path("Databricks", "co_data.csv"), ref_path("Old_data", "co_data.csv")))

    # ── Step 5: recurring ─────────────────────────────────────────────────
    step("cr", "running")
    log("🔁 Processing Recurring Campaigns (day-wise granularity with integrated comms)...")
    crd = df_raw[(is_cr_name | (type_col == "recurring")) & ~is_co_name].copy()
    crd["campaign_name"] = crd["raw_campaign_name"].apply(rules.auto_fix)
    crd = filter_campaigns(crd, "recurring")
    cr_rules = {
        "raw_campaign_name": ("raw_campaign_name", "first"), "campaign_name": ("campaign_name", "first"),
        "sent": ("Sent", "sum"), "Delivered": ("Delivered", "sum"), "Clicks": (clicks_col, "sum"), "OrderSuccess": (conv_col, "sum"),
    }
    for c in COMMS_COLS:
        if c in crd.columns:
            cr_rules[c] = (c, first_non_null)
    if crd.empty:
        agg_cr = pd.DataFrame(columns=CAMPAIGN_COLUMNS)
    else:
        agg_cr = crd.groupby(["Campaign ID", date_col], as_index=False, dropna=False).agg(**cr_rules)
        agg_cr = agg_cr[(agg_cr["sent"] > 0) | (agg_cr["Clicks"] > 0) | (agg_cr["OrderSuccess"] > 0)].copy()
        agg_cr = agg_cr.rename(columns={"Campaign ID": "campaign_id"})
        agg_cr["Campaign_Start_Date"] = agg_cr[date_col]
        agg_cr["Campaign_End_Date"] = agg_cr[date_col]
        agg_cr = enrich_with_comms(agg_cr, id_col='campaign_id')
        agg_cr = campaign_level_common(agg_cr, CHANNEL_COST, None)
    log(f"  {len(agg_cr):,} recurring campaign-days in the upload.")
    finish_file("cr", agg_cr[CAMPAIGN_COLUMNS], "Campaign_Start_Date",
                pick_fallback(ref_path("Databricks", "cr_data.csv"), ref_path("Old_data", "cr_data.csv")))

    # ── Step 6: journey ───────────────────────────────────────────────────
    jl_path = cfg.get("journey_list_file")
    if jl_path and not os.path.isabs(jl_path):
        jl_path = os.path.join(REPO_ROOT, jl_path)
    journey_list = load_journey_list(jl_path)
    if journey_list is None:
        log(f"ℹ️ No journey list found ({cfg.get('journey_list_file') or 'not configured'}); using the name-based journey maps.")
    else:
        log(f"🗺️ Using journey list '{journey_list['file']}' ({len(journey_list['by_id']):,} journeys).")
    step("journey", "running")
    log("🛤️ Processing Journey Campaigns (with integrated comms)...")
    j_columns = [
        "Day", "Journey_Name", "Journey_ID", "Channel", "Month", "Week", "Year",
        "Total_Campaigns", "Total_Sent", "Total_Delivered", "Total_Clicks",
        "Total_Click_Through_Conversions", "Delivery_Rate", "CTR", "Conversion_Rate",
        "Orders", "GTV", "Revenue", "Cost", "Cost_Per_Sent", "Cost_Per_Order", "ROI",
        "Journey_Type", "Audience_Type", "Product_Segment", "Campaign_Type",
    ] + COMMS_COLS
    jd = df_raw[type_col == "journey"].copy()
    j_missing = [c for c in ["Journey Name", "Journey ID", "Channel"] if c not in df_raw.columns]
    if jd.empty or j_missing:
        if j_missing and not jd.empty:
            log(f"⚠️ Journey rows found but column(s) missing: {', '.join(j_missing)}. journey_data.csv will be kept unchanged.")
        agg_j = pd.DataFrame(columns=j_columns)
    else:
        def combine_vals(series):
            vals = [str(v).strip() for v in series.dropna().unique() if str(v).strip() and not str(v).strip().startswith('....')]
            return ' | '.join(vals) if vals else np.nan
        j_rules = {
            "Total_Campaigns": ("Campaign ID", "nunique"), "Total_Sent": ("Sent", "sum"), "Total_Delivered": ("Delivered", "sum"),
            "Total_Clicks": (clicks_col, "sum"), "Total_Click_Through_Conversions": (conv_col, "sum"),
        }
        for c in COMMS_COLS:
            if c in jd.columns:
                j_rules[c] = (c, combine_vals)
        agg_j = jd.groupby([date_col, "Journey Name", "Journey ID", "Channel"], as_index=False, dropna=False).agg(**j_rules)
        agg_j = agg_j.rename(columns={date_col: "Day", "Journey Name": "Journey_Name", "Journey ID": "Journey_ID"})
        dts = parse_dates(agg_j["Day"])
        agg_j = agg_j[dts.notna()].copy()
        dts = dts[dts.notna()]
        agg_j["Month"] = dts.dt.strftime("%b-%y")
        agg_j["Week"] = dts.dt.isocalendar().week.astype(int)
        agg_j["Year"] = dts.dt.isocalendar().year.astype(int)
        agg_j["Delivery_Rate"] = np.where(agg_j["Total_Sent"] > 0, agg_j["Total_Delivered"] / agg_j["Total_Sent"], 0.0)
        agg_j["CTR"] = np.where(agg_j["Total_Delivered"] > 0, agg_j["Total_Clicks"] / agg_j["Total_Delivered"], 0.0)
        agg_j["Conversion_Rate"] = np.where(agg_j["Total_Clicks"] > 0, agg_j["Total_Click_Through_Conversions"] / agg_j["Total_Clicks"], 0.0)
        agg_j["Orders"] = agg_j["Total_Click_Through_Conversions"]
        agg_j["GTV"] = np.nan
        agg_j["Revenue"] = np.nan
        ch = agg_j["Channel"].astype(str).str.strip().str.upper()
        agg_j["Cost"] = (np.where(ch == "EMAIL", agg_j["Total_Sent"] * CHANNEL_COST["E"], 0.0)
                         + np.where(ch == "PUSH", agg_j["Total_Sent"] * CHANNEL_COST["PNS"], 0.0)
                         + np.where(ch == "SMS", agg_j["Total_Sent"] * CHANNEL_COST["S"], 0.0)
                         + np.where(ch == "WHATSAPP", agg_j["Total_Delivered"] * CHANNEL_COST["W"], 0.0)
                         + np.where(ch == "RCS", agg_j["Total_Sent"] * CHANNEL_COST["RCS"], 0.0))
        agg_j["Cost_Per_Sent"] = np.where(agg_j["Total_Sent"] > 0, agg_j["Cost"] / agg_j["Total_Sent"], 0.0)
        agg_j["Cost_Per_Order"] = np.where(agg_j["Orders"] > 0, agg_j["Cost"] / agg_j["Orders"], 0.0)
        agg_j["ROI"] = np.where(agg_j["Cost"] > 0, -1.0, 0.0)
        clean_j = agg_j["Journey_Name"].apply(normalize_name)
        agg_j["Journey_Type"] = clean_j.map(cfg.get("journey_type_map", {})).astype("object").fillna("Other")
        agg_j["Audience_Type"] = np.nan
        agg_j["Product_Segment"] = clean_j.map(cfg.get("journey_product_segment_map", {}))
        agg_j["Campaign_Type"] = np.nan
        # The journey list (product line / audience / journey type) wins over the name-based maps
        agg_j, j_matched = apply_journey_list(agg_j, journey_list)
        agg_j = normalize_journey_types(agg_j)
        for c in COMMS_COLS:
            if c not in agg_j.columns:
                agg_j[c] = np.nan
        if journey_list is not None:
            unmapped_df = agg_j[~j_matched].groupby(["Journey_ID", "Journey_Name"], dropna=False)["Total_Sent"].sum().sort_values(ascending=False)
            unmapped = [f"{n} ({i})" for (i, n), _ in unmapped_df.items()]
            log(f"🗺️ Journey list: {int(j_matched.sum()):,} of {len(agg_j):,} journey rows mapped to product line / audience / journey type.")
        else:
            unmapped = sorted(set(clean_j[agg_j["Journey_Type"] == "Other"]))
        if unmapped:
            log(f"ℹ️ {len(unmapped)} journey(s) are not in the journey list: {', '.join(unmapped[:10])}{' …' if len(unmapped) > 10 else ''}")
            summary["unmapped_journeys"] = unmapped
    log(f"  {len(agg_j):,} journey day/channel rows in the upload.")
    finish_file("journey", agg_j[j_columns], "Day",
                pick_fallback(ref_path("Old_data", "journey_data.csv"), ref_path("Databricks", "journey_data.csv")))

    # ── Step 7: QC check (optional, needs Databricks files in pipeline/refs) ──
    step("report", "running")

    def load_final(key):
        if out_frames.get(key) is not None:
            return out_frames[key]
        live = os.path.join(args.data_dir, OUT_FILES[key])
        return pd.read_csv(live, low_memory=False).rename(columns=RENAME_MAP) if os.path.exists(live) else pd.DataFrame()

    db_co_p, db_cr_p = ref_path("Databricks", "co_data.csv"), ref_path("Databricks", "cr_data.csv")
    if db_co_p and db_cr_p and os.path.exists(db_co_p) and os.path.exists(db_cr_p):
        db_co = pd.read_csv(db_co_p, low_memory=False)
        db_cr = pd.read_csv(db_cr_p, low_memory=False)
        df_co, df_cr = load_final("co"), load_final("cr")
        qc = {
            "co_databricks": int(db_co["OrderSuccess"].sum()), "co_cleaned": int(df_co["OrderSuccess"].sum()),
            "cr_databricks": int(db_cr["OrderSuccess"].sum()), "cr_cleaned": int(df_cr["OrderSuccess"].sum()),
        }
        qc["total_databricks"] = qc["co_databricks"] + qc["cr_databricks"]
        qc["total_cleaned"] = qc["co_cleaned"] + qc["cr_cleaned"]
        qc["delta"] = qc["total_databricks"] - qc["total_cleaned"]
        qc["delta_pct"] = (qc["delta"] / qc["total_cleaned"] * 100) if qc["total_cleaned"] else 0.0
        summary["qc"] = qc
        log("🔍 DATABRICKS QC BENCHMARK CHECK")
        log(f"  One-Time Orders:  Databricks = {qc['co_databricks']:,}  |  Cleaned = {qc['co_cleaned']:,}")
        log(f"  Recurring Orders: Databricks = {qc['cr_databricks']:,}  |  Cleaned = {qc['cr_cleaned']:,}")
        log(f"  Total: Databricks = {qc['total_databricks']:,}  |  Cleaned = {qc['total_cleaned']:,} (Delta {qc['delta']:+,} / {qc['delta_pct']:.2f}%)")
    else:
        log("ℹ️ Databricks QC skipped: put Databricks/co_data.csv and Databricks/cr_data.csv in pipeline/refs to enable it.")
    step("report", "done" if summary.get("qc") else "skipped", detail="Databricks QC done" if summary.get("qc") else "no Databricks files")

    summary["changed_files"] = [OUT_FILES[k] for k, v in out_frames.items() if v is not None]
    with open(os.path.join(args.out_dir, "summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2, default=_json_default)
    emit("summary", **summary)
    log("✅ Pipeline finished. Review the results, then click Apply to publish the new data.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--input", required=True, help="Raw WebEngage export (CSV)")
    ap.add_argument("--original-name", default=None, help="Original upload file name (for logs)")
    ap.add_argument("--data-dir", required=True, help="Folder with the current co/cr/journey CSVs (read only)")
    ap.add_argument("--out-dir", required=True, help="Folder to write the new CSVs and reports to")
    ap.add_argument("--config", required=True, help="pipeline/config.json")
    ap.add_argument("--refs-dir", default=None, help="Optional folder with comms.csv, 'last 120 days with comms.csv', Databricks/, Old_data/")
    args = ap.parse_args()
    try:
        run(args)
    except PipelineError as e:
        log(f"❌ {e}")
        emit("error", message=str(e))
        sys.exit(2)
    except Exception as e:  # noqa: BLE001
        tb = traceback.format_exc()
        log(f"❌ Pipeline failed: {e}")
        log(tb)
        emit("error", message=f"{type(e).__name__}: {e}", traceback=tb)
        sys.exit(1)


if __name__ == "__main__":
    main()
