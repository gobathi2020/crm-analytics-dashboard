# Data dictionary

## Files

| File | One row is | Rows |
| --- | --- | --- |
| `public/co_data.csv` | One one-time campaign | 6,988 |
| `public/cr_data.csv` | One recurring campaign on one day | 13,520 |
| `public/journey_data.csv` | One journey, channel and day | 8,760 |
| `sample-data/raw_export_sample.csv` | One campaign on one day, as exported | 30 days |
| `journey_list.csv` | One journey, with its product, audience and type | 12 |

## Campaign names

`20261203_COOUSHP_1590MIND_P3M-Y00-X00-W00_P0`

| Part | Meaning |
| --- | --- |
| `20261203` | Send date |
| `CO` | CO one-time, CR recurring, CS sale |
| `OU` | Audience: NU new, RU repeat, AZ, IL, OU other activity tiers |
| `SHP` | Product line: SHP Shopping, GRO Grocery, MIN Minutes, TRP Travel, GFT Gift cards, SPC SuperCoins |
| `1590MIND` | Ages 15 to 90, M / F / A (all), location |
| `P3M-Y00-X00-W00` | Up to four segment codes. `Y00`, `X00` and `W00` mean empty. `EXP` marks an experiment |
| `P0` | Channel: P push, S SMS, W WhatsApp, E email, R RCS |

## Columns

| Column | Meaning |
| --- | --- |
| `sent`, `Delivered`, `Clicks`, `OrderSuccess` | Counts at each step |
| `Mode` | PNS push, PS sticky push, S SMS, W WhatsApp, E email, RCS |
| `Cost/Comm` | Cost of one message in rupees |
| `Cost` | WhatsApp: delivered × rate. Others: sent × rate |
| `Layout Name`, `Title/Subject Line`, `Message`, `Image` | The creative, shown in Comms and Content Library |

## Formulas

| Metric | Formula |
| --- | --- |
| Delivery rate | Delivered ÷ Sent |
| CTR | Clicks ÷ Delivered |
| Conversion rate | Orders ÷ Clicks |
| CPC | Cost ÷ Clicks |
| CPO | Cost ÷ Orders |

Rates are always worked out from the totals. Averaging the rate of each campaign would let a 100-message test count as much as a 100,000-message send.
