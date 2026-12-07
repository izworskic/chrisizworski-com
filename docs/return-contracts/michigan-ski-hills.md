# Return contract: Michigan Ski Hills

Written 2026-12-04 with the `return-visit-design` skill for growth queue item G-019. No traffic or revenue figures are recorded here; the repository is public.

| Field | Contract |
| --- | --- |
| Tool and URL | Michigan Ski Hills, `/michigan-ski-hills/` and its 18 resort detail pages, driven by `public/assets/michigan-ski.js`, `public/assets/ciz-memory.js`, and `public/assets/ciz-delta.js` behind `/api/michigan-ski` |
| Visitor and decision | A skier in Michigan or nearby states tracking specific hills across the week: "did my hills open or add lifts/runs, or get new nearby NWS snow since I last checked?" |
| State that changes | Dated official operator lift and run counts (confirmed only when `OPEN_PER_OPERATOR` or `CLOSED_PER_OPERATOR` with a report timestamp within 36 hours), plus nearby NWS Local Storm Reports within 35 miles |
| Trigger worth an alert | None built here. Lift/run changes and new nearby NWS snowfall reports are surfaced on return, not pushed: no push notifications, email, or subscriber database |
| What the visitor saves | Up to five Michigan ski hills (allowlisted to the 18 resort slugs), stored only on the device under `ciz:michigan-ski-hills:hills:v1`, most recently saved/promoted first, with the last-checked timestamp and sanitized baseline |
| Upcoming window | Saturday and Sunday NWS 4 PM-to-4 PM forecast windows remain clearly labeled as point forecasts, separate from dated operator lift evidence |
| Changed answer on return | One delta line above the saved hill card when the previous check was 30 minutes to 7 days ago: e.g. `"Changed since you last checked ..."` for lift/run/status/NWS snow changes, `"New dated operator report..."`, `"No change in dated operator lift counts..."`, or an explicit fail-closed note when no dated operator report confirms status; >7 days notes the gap; stale/unavailable feeds suppress live deltas and offer direct official report links |
| One action on return | Tap a saved hill pill (or open `/michigan-ski-hills/?hill=<slug>`) to inspect its dated operator report, weekend NWS forecast, and drive estimate, or jump directly to `/michigan-snow-totals/?town=<town>` or `/michigan-winter-weekends/#weekend-desk` |
| Channels | On-page only, on the visitor's device. No push, no email, no account |
| Cost | Zero new Vercel functions, crons, databases, or npm dependencies. Static browser JS/CSS only with `no-store` cache headers on `ciz-memory.js` and `ciz-delta.js` |
| Baseline | Returning share for this page: NOT MEASURED (no private figures committed to public repo) |
| Success test | Returning visitors as a share of `/michigan-ski-hills/` users rises across comparable 28-day winter windows; Vercel Web Analytics custom events `Ski Hills Return Line`, `Ski Hills Switch`, and `Ski Hills Save` confirm usage |
| Ethics check | 1. Every delta comes from dated operator reports within 36 hours or timestamped NWS storm reports, never guessing open lifts during outages or undated scrapes: yes. 2. The owner would use it for his own trips north: yes. 3. Stop in one step (`Forget hill` or `Clear my hills`), no account, no tracking ID: yes. 4. Never uses safety or powder guarantees (`safe`, `guaranteed`, `passable`, `powder day`): yes |

## Compared against

- **Michigan Snow Totals** (`docs/return-contracts/michigan-snow-totals.md`, G-016): same device-only 5-item saved list and 30-minute to 7-day return delta line, extracted here into reusable `ciz-memory.js` and `ciz-delta.js` micro-modules.
- **Soo Locks** (`public/assets/soo-visit-memory.js`): same `ciz:<tool>:<noun>:v1` key convention and defensive `localStorage` sanitization.
