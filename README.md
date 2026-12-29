# CRM Analytics Dashboard

A React dashboard and Python data pipeline for push, SMS, WhatsApp, email and RCS campaigns, plus the Databricks notebooks that write the weekly stakeholder report.

> **Unofficial demo.** Campaigns are written for a Flipkart-style shop. This project is not affiliated with or endorsed by Flipkart. All campaigns, people, volumes and results are synthetic. Costs use rounded typical per-message rates.

## The problem

Campaign numbers arrived as a raw export, were pasted into an old Excel file, and turned into a weekly report by hand. That took about 4 hours a week, and "why did cost per order go up?" meant starting again.

This project splits the job into parts that run themselves: clean the data once, explore it in a dashboard, and generate the report from a notebook.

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
