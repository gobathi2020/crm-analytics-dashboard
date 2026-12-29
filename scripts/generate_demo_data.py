#!/usr/bin/env python3
"""
Creates the demo data for the dashboard. The campaigns, people and volumes are
invented. Flipkart is used only as a familiar shop to write campaigns for; nothing here comes from it.

  1. Builds a raw engagement-platform export (one row per campaign per day).
  2. Runs it through pipeline/master_pipeline.py, which writes co_data.csv, cr_data.csv
     and journey_data.csv into public/.
  3. Saves a small 30-day export with a few deliberately wrong campaign names to
     sample-data/raw_export_sample.csv, to try on the Data Upload page.

Usage:  python scripts/generate_demo_data.py [--end 2026-12-28] [--days 365]
"""
import argparse
import csv
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COLS = ["Day", "Campaign Name", "Campaign ID", "Type of Campaign", "Journey Name", "Journey ID", "Channel",
        "Sent", "Delivered", "Unique Clicks", "Unique Click-Through Conversions", "Created By",
        "Layout Name", "Title/Subject Line", "Message", "Image", "Key-value Pairs"]

# mode -> (channel code, channel name, delivery rate, CTR, relative conversion)
MODES = {
    "PNS": ("P0", "PUSH", 0.62, 0.012, 0.8), "PS": ("P1", "PUSH", 0.66, 0.016, 0.9),
    "S": ("S0", "SMS", 0.93, 0.015, 1.0), "W": ("W1", "WHATSAPP", 0.95, 0.050, 1.4),
    "E": ("E0", "EMAIL", 0.97, 0.008, 0.7), "RCS": ("R0", "RCS", 0.75, 0.024, 1.1),
}
AUDIENCES = {"RU": 0.070, "NU": 0.022, "AZ": 0.050, "IL": 0.030, "OU": 0.028}
# Weighted: most campaigns are for the marketplace
PRODUCTS = ["SHP"] * 6 + ["GRO"] * 2 + ["MIN"] * 2 + ["TRP", "GFT", "SPC"]
SEGMENTS = {
    "SHP": ["MOB", "ELT", "LAP", "TVS", "HAP", "KIT", "FAS", "SHO", "BEU", "HLT", "SPT", "LGG", "P3D", "P3M", "C3M", "W1M", "GEN"],
    "GRO": ["GEN", "P3M", "C3D"], "MIN": ["GEN", "P3D"], "TRP": ["FLT", "HTL", "BUS"], "GFT": ["GEN", "P3M"], "SPC": ["GEN", "P3M"],
}
CREATORS = ["asha@example.com", "ravi@example.com"]
# product -> (banner, title, body). Links are added per channel.
COPY = {
    "SHP": [("cart", "Your cart misses you", "Pick up where you left off. Your items are still in stock."),
            ("phones", "New phone, new year", "5G phones under Rs 15,000. Compare and pick yours."),
            ("audio", "Upgrade your playlist", "Wireless earbuds under Rs 1,499 this week."),
            ("shoes", "Fresh pairs, fresh start", "Sneakers in new colours. Find your size."),
            ("kitchen", "One pan, less oil", "Air fryers and mixers for quicker dinners."),
            ("laptops", "Ready for the new term", "Thin and light laptops under Rs 50,000."),
            ("beauty", "Glow, slowly", "Build a simple skin care routine from Rs 199."),
            ("fitness", "Ten minutes is enough", "Yoga mats, bands and dumbbells for home."),
            ("tv", "Match day needs a bigger TV", "Smart TVs from 43 inches, delivered this week.")],
    "GRO": [("grocery", "Monthly grocery run", "Atta, rice and dal at your door."), ("snacks", "Tea time?", "Tea, biscuits and snacks on offer today."),
            ("grocery", "Pantry running low?", "Reorder your last basket in two taps.")],
    "MIN": [("minutes", "Out of milk?", "Delivered in minutes."), ("minutes", "Guests on the way?", "Drinks and snacks, before they ring the bell.")],
    "TRP": [("travel", "Long weekend ahead", "Flights to Goa are filling up."), ("hotels", "Stay a little longer", "Hotels with free cancellation.")],
    "GFT": [("gift", "Last-minute gift?", "A gift card arrives by email."), ("gift", "Pick a brand, send a smile", "Gift cards for every budget.")],
    "SPC": [("coins", "Your SuperCoins are waiting", "Use them before month end."), ("coins", "Coins add up", "See what you can get with yours.")],
}
LINKS = {"SHP": "/offers-list/top-deals", "GRO": "/grocery-supermart-store", "MIN": "/flipkart-minutes-store",
         "TRP": "/travel/flights", "GFT": "/the-gift-card-store", "SPC": "/supercoin"}
JOURNEYS = [
    ("jrny001", "New user onboarding", "SHP", "NU", "Lifecycle"), ("jrny002", "Cart abandonment", "SHP", "RU", "Funnel Recovery"),
    ("jrny003", "Browse abandonment", "SHP", "AZ", "Funnel Recovery"), ("jrny004", "Wishlist price drop", "SHP", "RU", "Funnel Recovery"),
    ("jrny005", "Grocery reorder reminder", "GRO", "RU", "Lifecycle"), ("jrny006", "First Minutes order", "MIN", "NU", "Lifecycle"),
    ("jrny007", "Dormant win-back", "SHP", "IL", "Lifecycle"), ("jrny008", "Gift card balance reminder", "GFT", "AZ", "Funnel Recovery"),
    ("jrny009", "SuperCoins expiring", "SPC", "RU", "Lifecycle"), ("jrny010", "Flight search drop-off", "TRP", "OU", "Funnel Recovery"),
    ("jrny011", "Post-purchase accessories", "SHP", "RU", "Lifecycle"), ("jrny012", "Back in stock", "SHP", "AZ", "Funnel Recovery"),
]
COLOURS = [("#1d4ed8", "#38bdf8"), ("#7c3aed", "#f472b6"), ("#0f766e", "#84cc16"), ("#b45309", "#facc15"), ("#be123c", "#fb923c"), ("#334155", "#60a5fa")]


def write_banners():
    """One picture per banner name used in COPY."""
    folder = os.path.join(ROOT, "public", "banners")
    os.makedirs(folder, exist_ok=True)
    titles = {}
    for creatives in COPY.values():
        for name, title, _ in creatives:
            titles.setdefault(name, title)
    for i, (name, title) in enumerate(titles.items()):
        c1, c2 = COLOURS[i % len(COLOURS)]
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="{c1}"/>'
               f'<stop offset="1" stop-color="{c2}"/></linearGradient></defs><rect width="600" height="300" fill="url(#g)"/><circle cx="520" cy="60" r="110" fill="#fff" opacity=".12"/>'
               f'<text x="36" y="150" font-family="Arial" font-size="36" font-weight="700" fill="#fff">{title}</text>'
               f'<text x="36" y="190" font-family="Arial" font-size="18" fill="#fff">Sample banner, unofficial demo</text></svg>\n')
        with open(os.path.join(folder, f"{name}.svg"), "w", encoding="utf-8", newline="\n") as f:
            f.write(svg)


def message(prod, mode, rng):
    banner, title, body = rng.choice(COPY[prod])
    banner = f"/banners/{banner}.svg"
    link = "https://www.flipkart.com" + LINKS[prod]
    if mode in ("PNS", "PS"):
        if rng.random() < 0.45:
            return "Banner", title, body, banner, ""
        return "Text", title, body, "", ""
    if mode == "W":
        return "Image Template", "", f"Hi {{{{1}}}},\n{title}. {body}\n\nReply STOP to opt out.", banner, "{1=Asha}"
    if mode == "E":
        return "HTML", title, body, "", ""
    return ("Rich Card" if mode == "RCS" else "Text"), title if mode == "RCS" else "", f"{body} {link}", "", ""


def funnel(day, end, mode, aud, volume, rng):
    """Volumes with a gentle upward trend, weekend and sale-week effects, plus one story
    to find in the dashboard: WhatsApp CTR drops during the last 28 days."""
    _, _, dr, ctr, conv = MODES[mode]
    age = (end - day).days
    season = 1 + 0.12 * math.sin(2 * math.pi * day.timetuple().tm_yday / 90)
    trend = 1.25 - 0.0012 * age
    if day.weekday() >= 5:
        ctr *= 1.12
    if day.day <= 4:
        ctr *= 1.18
    if mode == "W" and age < 28:
        ctr *= 0.70
    sent = int(volume * season * trend * rng.uniform(0.65, 1.35))
    delivered = int(sent * min(0.99, dr * rng.uniform(0.94, 1.05)))
    clicks = int(delivered * ctr * rng.uniform(0.7, 1.35))
    orders = min(clicks, int(clicks * AUDIENCES[aud] * conv * rng.uniform(0.6, 1.5) + rng.random()))
    return sent, delivered, clicks, orders


def people(rng):
    """Age range, gender and location part of a campaign name."""
    return rng.choice(["1590", "1590", "1590", "1825", "2535", "3550"]) + rng.choice("AAAMF") + rng.choice(["IND"] * 6 + ["KAR", "MAH", "DEL", "TAM"])


def build(end, days, rng):
    start = end - timedelta(days=days - 1)
    rows, n = [], 0

    def add(day, name, cid, kind, jname, jid, mode, aud, prod, vol, creative=None):
        s, d, c, o = funnel(day, end, mode, aud, vol, rng)
        rows.append([day.isoformat(), name, cid, kind, jname, jid, MODES[mode][1], s, d, c, o, rng.choice(CREATORS),
                     *(creative or message(prod, mode, rng))])

    recurring = []
    for i in range(40):
        mode = rng.choices(["PNS", "S", "W", "E"], [7, 3, 3, 1])[0]
        prod, aud = rng.choice(PRODUCTS), rng.choice(list(AUDIENCES))
        begin = start + timedelta(days=rng.choice([0, 0, 0, 30, 60, 120]) % max(days, 1))
        mid = "EXP" if i % 6 == 0 else "Y00"
        name = f"{begin:%Y%m%d}_CR{aud}{prod}_{people(rng)}_{rng.choice(SEGMENTS[prod])}-{mid}-X00-W00_{MODES[mode][0]}"
        recurring.append((begin, name, f"rec{i:04d}", mode, aud, prod, message(prod, mode, rng)))
    steps = []
    for jid, jname, prod, aud, _ in JOURNEYS:
        for mode in rng.sample(["PNS", "S", "W", "E"], 2):
            steps.append((jid, jname, prod, aud, mode, message(prod, mode, rng)))

    for k in range(days):
        day = start + timedelta(days=k)
        for _ in range(rng.randint(14, 24)):
            n += 1
            mode = rng.choices(["PNS", "PS", "S", "W", "E", "RCS"], [9, 2, 3, 3, 1, 1])[0]
            prod, aud = rng.choice(PRODUCTS), rng.choice(list(AUDIENCES))
            ctype = "CS" if day.day <= 4 and rng.random() < 0.5 else "CO"
            mid = "EXP" if rng.random() < 0.10 else "Y00"
            name = f"{day:%Y%m%d}_{ctype}{aud}{prod}_{people(rng)}_{rng.choice(SEGMENTS[prod])}-{mid}-X00-W00_{MODES[mode][0]}"
            add(day, name, f"one{n:05d}", "One-time", "", "", mode, aud, prod, 60000 if mode in ("PNS", "PS") else 9000)
        for begin, name, cid, mode, aud, prod, creative in recurring:
            if day >= begin:
                add(day, name, cid, "Recurring", "", "", mode, aud, prod, 15000 if mode == "PNS" else 2500, creative)
        for i, (jid, jname, prod, aud, mode, creative) in enumerate(steps):
            add(day, f"{jname} - {MODES[mode][1].title()}", f"jny{i:04d}", "Journey", jname, jid, mode, aud, prod, 8000 if mode == "PNS" else 1500, creative)
    return rows


def write(path, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(COLS)
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--end", type=date.fromisoformat, default=date.today() - timedelta(days=1), help="last day of data (default: yesterday)")
    ap.add_argument("--days", type=int, default=365)
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    write_banners()
    rows = build(a.end, a.days, random.Random(a.seed))
    with open(os.path.join(ROOT, "journey_list.csv"), "w", newline="", encoding="utf-8") as f:
        csv.writer(f, lineterminator="\n").writerows([("journey_id", "journey_name", "Product Line", "Audience", "Journey Type"), *JOURNEYS])

    sample = [list(r) for r in rows if date.fromisoformat(r[0]) > a.end - timedelta(days=30)]
    one_time = [r for r in sample if r[3] == "One-time"]
    parts = one_time[0][1].split("_")
    parts[2] = parts[2][:4] + "_" + parts[2][4:]
    one_time[0][1] = "_".join(parts)                                        # fixed automatically
    one_time[5][1] = "Weekend push test"                                    # flagged: wrong structure
    one_time[9][1] = one_time[9][1][:-2] + "Z9"                             # flagged: unknown channel
    write(os.path.join(ROOT, "sample-data", "raw_export_sample.csv"), sample)

    with tempfile.TemporaryDirectory() as tmp:
        raw, out, empty = (os.path.join(tmp, x) for x in ("raw.csv", "out", "empty"))
        os.makedirs(empty)
        write(raw, rows)
        subprocess.run([sys.executable, "-X", "utf8", os.path.join(ROOT, "pipeline", "master_pipeline.py"), "--input", raw, "--data-dir", empty,
                        "--out-dir", out, "--config", os.path.join(ROOT, "pipeline", "config.json")], check=True)
        for f in ("co_data.csv", "cr_data.csv", "journey_data.csv"):
            shutil.copy(os.path.join(out, f), os.path.join(ROOT, "public", f))


if __name__ == "__main__":
    main()
