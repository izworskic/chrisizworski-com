# Return contract: Michigan Snow Totals

Written 2026-11-30 with the `return-visit-design` skill for growth queue item G-016. No traffic or revenue figures are recorded here; the repository is public.

| Field | Contract |
| --- | --- |
| Tool and URL | Michigan Snow Totals, `/michigan-snow-totals/`, engine `public/assets/snow-totals-core.js` behind `/api/michigan-snow-totals` |
| Visitor and decision | Someone in or headed to a Michigan town deciding whether to drive up, ski, sled or shovel: "how much fell where I care about?" They usually care about more than one place: home, a cabin, a ski hill town |
| State that changes | NWS Local Storm Report snowfall observations (Iowa Environmental Mesonet archive), each with its report time; the API keeps the last 7 days and is refreshed every 2 hours at most |
| Trigger worth an alert | None built here. A new report near a saved town is the trigger, but it is surfaced on return, not pushed: no push notifications (owner decision 2026-11-24), and calendar or RSS adds nothing a visitor cannot see by opening the page |
| What the visitor saves | Up to five towns, stored only on the device under `ciz:michigan-snow-totals:towns:v1`, newest first. The existing single saved town (`michigan-snow-totals:town`) keeps working and seeds the list |
| Upcoming window | None. Snowfall reports are observations, not forecasts; the tool does not predict |
| Changed answer on return | One line at the top of the town answer: "New since you last checked Tue 9:40 pm: 3 reports near Gaylord, the largest 6.5 in. at Gaylord 2 NE." or "No new snow reports near Gaylord since you last checked Tue 9:40 pm." Shown only when the last check was 30 minutes to 7 days ago; older than the archive says so instead of guessing |
| One action on return | Tap a saved town to open its answer; the existing town answer links on to the snow-depth estimate and the original NWS reports |
| Channels | On-page only, on the visitor's device. No push, no email, no account |
| Cost | No Vercel function, build step, storage service or dependency added. Browser code only |
| Baseline | Returning share for this page: NOT MEASURED (the [private archive](../../AGENTS.md#private-growth-data-for-agents) has page views, which cannot establish returning share) |
| Success test | Returning visitors as a share of this page's users rises across comparable 28-day winter windows after release, read from GA4 by the owner or the monthly review; Vercel Web Analytics custom events `Snow Towns Return Line` and `Snow Towns Switch` show the features are used |
| Ethics check | 1. The line comes from dated NWS observations, with the last-check time shown: yes. 2. The owner would want this for his own trips north: yes. 3. Stop in one step ("Forget" or "Clear my towns"), no account, no tracking ID: yes. 4. Not a safety call; the line reports observed snowfall only and never says roads or trails are passable: yes |

## Compared against

- **Northern Lights Michigan** (`public/assets/aurora-return.js`): same "since your last check" pattern, one saved region, 30-minute to 21-day window. Snow Totals keeps a shorter 7-day window because its archive holds 7 days.
- **Snowmobile watchlist** (`tests/snowmobile-watchlist.test.js`): saved trail systems on the device. Snow Totals follows the same device-only rule.

## Next skills

`my-spots-offline` for the saved towns (shipped in G-016, PR #2075), then `return-metrics` once per-page GA4 is readable. Offline last-known readings are out of scope for this release.
