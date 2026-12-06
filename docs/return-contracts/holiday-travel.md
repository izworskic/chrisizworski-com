# Return contract: Holiday Travel Day Picker

Written 2026-12-06 with the `return-visit-design` skill for Wave 1 Tool #1 (`/holiday-travel/`). No traffic or revenue figures are recorded here; the repository is public.

| Field | Contract |
| --- | --- |
| Tool and URL | Holiday Travel Day Picker, `/holiday-travel/`, driven by `public/assets/holiday-travel-engine.js`, `public/assets/ciz-memory.js`, `public/assets/ciz-delta.js`, and `public/assets/holiday-travel-return.js` behind `/api/holiday-airport-weather` |
| Visitor and decision | A holiday flyer checking a saved Thanksgiving or Christmas route before departure: "did live FAA notices at my airports or the 7-day NWS route forecast change since I last checked?" |
| State that changes | On-demand FAA airport events scoped to departure, connection, and destination airports (valid for 5 minutes from `checkedAt`) and 7-day NWS alerts/forecasts for route airports (valid for 30 minutes from `checkedAt`), kept strictly separate from historical six-season BTS odds |
| Trigger worth an alert | None built here. FAA notice and NWS forecast deltas are surfaced on return, not pushed: no push notifications, email, or subscriber database |
| What the visitor saves | Up to five validated flight plans (`PLAN_ID_RE`, `<= 60` chars: holiday, leg direction, origin, destination, nonstop or hub, layover, departure day/hour, deadline day/hour, travel year), stored only on the device under `ciz:holiday-travel:trips:v1`, most recently saved/promoted first, with `lastCheckedAt` advancing only when fresh live FAA or complete-route NWS evidence is obtained (`mergeBaseline` preserves prior FAA event signatures `faaSig` and NWS baselines until re-checked) |
| Upcoming window | Live NWS route checks open within seven days of departure; outside seven days, only historical BTS odds and on-demand FAA status apply |
| Changed answer on return | One delta line (`#myTripDelta`) inside `#mySavedTrips` when the previous check was 30 minutes to 7 days ago: `"Changed since you last checked ..."` for FAA airport/notice updates (`faaSig`) or NWS warning/hazard changes, `"No change in checked route conditions..."` only when applicable live sources are freshly verified, an explicit prompt when FAA or NWS is unchecked or expired, or an explicit fail-closed `"unverified"` note when feeds fail or have partial airport coverage; >7 days notes the gap |
| One action on return | Returning to bare `/holiday-travel/` auto-opens the visitor's most recent saved flight plan on `#departure-dashboard`, or the visitor taps any saved trip pill to switch plans, selects `Refresh airport reports`, or jumps to `/flight-tracker/` |
| Channels | On-page only, on the visitor's device. No push, no email, no account |
| Cost | Zero new Vercel functions, crons, databases, or npm dependencies. Static browser JS/CSS only with `no-store` cache headers on `ciz-memory.js`, `ciz-delta.js`, and `holiday-travel-return.js` |
| Baseline | Returning share for this page: NOT MEASURED (no private figures committed to public repo) |
| Success test | Returning visitors as a share of `/holiday-travel/` users rises across comparable holiday windows; Vercel Web Analytics custom events `Holiday Trips Return Line`, `Holiday Trips Switch`, and `Holiday Trips Save` confirm usage |
| Ethics check | 1. Every delta uses 5-minute FAA snapshots or 30-minute NWS checks and fails closed on missing/partial/expired feeds without altering BTS historical odds: yes. 2. The owner would use it for his own holiday flights: yes. 3. Stop in one step (`Forget trip` or `Clear my trips`), no account, no tracking ID: yes. 4. Never promises on-time arrival or seat availability: yes |

## Compared against

- **Michigan Ski Hills** (`docs/return-contracts/michigan-ski-hills.md`): reuses the same `CizMemory` 5-item device-only store and `CizDelta` 30-minute to 7-day return delta window, adapted for on-demand FAA + 7-day NWS route baselines.
- **Departure Dashboard** (`docs/GROWTH_SESSION_LOG.md`, 2026-11-24): keeps historical BTS odds, current FAA operational notices, and 7-day NWS forecasts independent and fail-closed.
