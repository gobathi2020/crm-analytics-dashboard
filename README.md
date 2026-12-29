# CRM Analytics Dashboard

**Find out which push copy, banner and layout really works, from the raw file your engagement platform gives you.**

![Best and worst messages with their creative and results](docs/images/best-worst.png)

> **Unofficial demo.** Campaigns are written for a Flipkart-style shop. This project is not affiliated with or endorsed by Flipkart. All campaigns, people, volumes and results are synthetic. Costs use rounded typical per-message rates.

## The problem

A team can send hundreds of messages a month and still not know which ones worked. The copy sits in one place, the banner in another and the results in a raw export that needs cleaning first. The weekly report took about 4 hours by hand.

This project puts the message next to its result, and does the cleaning for you.

## What you can answer

| Question | Where |
| --- | --- |
| Which layout works best, by audience, product and channel? | Comms |
| Which push copy got the best and worst click-through? | Comms: overall, by segment, by layout |
| Which banner performed best? | Content Library: campaigns that share a banner are merged into one card |
| Are we over-messaging a segment? | Segment Sent |
| Why did cost per order rise? | CPO Trends |
| Is this week normal? | Same day, week by week and month on month |

![Layout performance compared with last month](docs/images/layouts.png)

![Banners ranked by click-through](docs/images/banners.png)

## Upload the raw file, and it does the rest

1. **Upload** the CSV you downloaded from your engagement platform.
2. **Clean.** The pipeline checks every campaign name, fixes known typos, removes duplicates and test campaigns, reads dates day first, and works out costs.
3. **Sort.** Rows become one-time, recurring and journey data.
4. **Review.** You see which names are wrong and how many rows will change. Nothing is live yet.
5. **Apply.** New days are added and recent days are refreshed, while older history is kept. A backup is made first, and one click restores it.

![The review step before new data goes live](docs/images/upload.png)

Recent days are refreshed as well as added because late clicks and orders keep arriving. The default window is 25 days.

The column names follow a WebEngage-style export. For another platform, rename the columns to match `sample-data/raw_export_sample.csv`.

## What is inside

| Part | What it does |
| --- | --- |
| `src/` | 11 analysis pages: master view, segments, recurring, journeys, cost per order, visual performance, day / week / month comparisons, creatives and content library |
| `pipeline/` | Cleans a raw export: checks campaign names, fixes known typos, removes duplicates and updates only recent days |
| `server/` | The Data Upload page: run, review what will change, apply, restore a backup |
| `scripts/` | Demo data generator |

## Run it

```bash
npm install
npm run dev
```

A year of demo data is included: 29,268 rows from 29 Dec 2025 to 28 Dec 2026. **There is a story to find:** WhatsApp click-through falls in the last 28 days. Start on Master and work out where.

### Try the pipeline

```bash
pip install pandas numpy
npm run dev
```

Open **Data Upload** and upload `sample-data/raw_export_sample.csv`. It has three bad campaign names: one is fixed automatically and two are flagged. Apply it, then restore the backup.

If Python is not on your PATH, set the `PYTHON` environment variable to its full path.

### Fresh data

Some pages open on recent dates. This rebuilds the data up to yesterday:

```bash
npm run demo-data
```

## Documentation

- [docs/DATA_DICTIONARY.md](docs/DATA_DICTIONARY.md): files, columns, codes and formulas
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the parts fit, and why
- [HOSTING.md](HOSTING.md): share it on a local network with a login
- **Documentation** in the app's sidebar: page-by-page manual

## Limits

- Orders are attributed by click. There is no revenue in the demo data.
- Data Upload needs the Node server. On a static host, the dashboard works but uploads don't.

## Stack

React, Vite, Recharts, Node.js, Python (pandas). I designed the logic and checked the numbers, and used AI coding tools to write much of the code. See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

## Related projects

- [Campaign Ops Hub](https://github.com/gobathi2020/campaign-ops-hub): plan and launch campaigns
- [WhyDelta](https://github.com/gobathi2020/whydelta): find out why a number changed
