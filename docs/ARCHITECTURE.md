# Architecture

```
raw export ──> pipeline/master_pipeline.py ──> review ──> apply ──> public/*.csv ──> React pages
                      │                                    │
              name audit, typo fixes,               backup, restore
              duplicates, rolling window

```

## Pipeline

1. **Check names.** Reporting depends on the campaign name, so each one is checked. Known typos are fixed, the rest are listed with a reason.
2. **Filter.** Test campaigns and campaigns made outside the team are left out (`pipeline/config.json`).
3. **Aggregate.** One-time campaigns become one row each. Recurring campaigns and journeys keep one row per day.
4. **Merge.** A short export replaces only recent days and keeps the older history. A long export replaces everything.
5. **Review, then apply.** Nothing goes live until **Apply**, and every apply makes a backup first.

## Dashboard

- CSV files are read in a web worker, so the page doesn't freeze while loading.
- `usePageFilters` holds the filters for every page. Heavy pages redraw in the background after a filter changes.
- `LazyResponsiveContainer` draws only the charts near the screen. Redrawing every chart on each filter change was the main cause of lag.

## Decisions

**Dates are never guessed.** Slash dates are always day first. Letting pandas guess once read 1 November as 11 January, which duplicated some campaigns and dropped others.

**No built-in password.** The login server won't start until you have set one.

**Static files, not a database.** About 30,000 rows load quickly from CSV and are easy to back up and inspect. A database would make sense with many more rows or several people editing.
