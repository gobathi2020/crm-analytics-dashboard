# Development log

I built the first version from May to November 2026 for my own reporting work. This is how it grew, in summary. The code history in this repository starts with the December rebuild.

| When | What I needed | What changed |
| --- | --- | --- |
| Early May | Compare today with the same day last month | First dashboard with same-day comparison |
| Mid May | Weekly questions and faster filters | Week-by-week page. Slow matrix code rewritten so 100,000+ rows stay usable |
| Late May | "Which copy worked?" | Comms page linking each message to its results |
| Late May | Recurring and journey campaigns were invisible | Recurring and Journey dashboards |
| Late May | "Why did cost per order rise?" | CPO Trends by product, audience and channel |
| June | Order changes by product line | Contribution charts and experiment comparisons |
| July | Copying data by hand each morning | Python pipeline with a rolling update window |
| August | Nobody wanted to run a notebook to refresh data | Automatic daily refresh |
| September | Colleagues needed access | Local hosting with a login |
| Late September | The weekly report took about 4 hours | A script that writes the full report (office tool, not in this repository) |
| October | Finding old creatives | Content Library |
| November | Bad campaign names broke the numbers | Data Upload page with a name audit, review step and backups |
| November | Duplicate rows from mixed date formats | Strict date reading and duplicate rules |

## December 2026: rebuild for this demo

- Replaced all data with a synthetic year for a Flipkart-style shop, plus a generator that can recreate it
- Fixed a crash when opening "Best & Worst Comms By Segment"
- Fixed Layout × Audience, Product and Channel on Comms, where last month was filed under "Unknown" and every change showed as 100%
- Fixed segment ordering on Master, which compared the current period with the previous one
- Removed about 1,500 lines of unused code. ESLint went from 273 problems to none
- Removed the default login password
- Fixed duplicate React keys and pandas deprecation warnings
- Brought the manual in line with the pages that exist, and added a data dictionary
