# Return contract: Frozen Lighthouse Watch

Written 2026-12-06 with the `return-visit-design` skill for Tool #3 (`/frozen-lighthouses-michigan/`, `[G-007]`). No traffic or revenue figures are recorded here; the repository is public.

| Field | Contract |
| --- | --- |
| Tool and URL | Frozen Lighthouse Watch, `/frozen-lighthouses-michigan/`, driven by `public/assets/frozen-lighthouse-watch.js`, `public/assets/frozen-lighthouse-desk.js`, `public/assets/ciz-memory.js`, `public/assets/ciz-delta.js`, and `public/assets/frozen-lighthouse-return.js` behind `/api/lighthouse-ice` |
| Visitor and decision | A winter shoreline visitor checking a saved Lake Michigan harbor light before driving: "did the 72-hour freezing-spray weather signal or active NWS marine alerts at my saved light change since I last checked?" |
| State that changes | Complete 72-hour hourly freezing-spray weather signal (`fcCheckedAt`, `sprayState`, `windowCount`, `sprayHours`, `peakScore`, valid for 90 minutes from `generatedAt` only when every hour has a numeric `score`) and complete NWS marine zone alerts (`alertCheckedAt`, `alertCount`, `alertLabel`, `alertSig` incorporating `name`, `endsAt`, `uri`, and `headline`, valid for 90 minutes from `alerts.updatedAt` only when `alerts.status === 'complete'`), kept strictly separate from historical lighthouse photos |
| Trigger worth an alert | None built here. 72-hour spray-window and NWS marine-alert deltas are surfaced on return, not pushed: no push notifications, email, or subscriber database |
| What the visitor saves | Up to five validated USCG Lake Michigan light IDs (`VALID_IDS`: `st-joseph-outer`, `st-joseph-inner`, `south-haven`, `holland`, `grand-haven`, `muskegon`, `ludington`, `manistee`, `frankfort`), stored only on the device under `ciz:frozen-lighthouses:lights:v1`, most recently saved/promoted first, with `lastCheckedAt` advancing only when fresher complete forecast or marine-alert evidence is obtained (`mergePierBaseline` preserves prior forecast and alert baselines independently until refreshed) |
| Upcoming window | Rolling 72-hour NWS hourly forecast horizon and active NWS marine zone warnings along Lake Michigan from St. Joseph to Frankfort |
| Changed answer on return | One delta line (`#myLightDelta`) inside `#myHarborLights` when the previous check was 30 minutes to 7 days ago: `"Changed since you last checked ..."` for spray-window openings/closures, spray-hour (`>= 2h`) or peak-signal (`>= 15` pt) shifts, or NWS marine alert updates (`alertSig`); `"No change in 72-hour spray-weather or marine-alert status..."` only when both 72-hour forecast hours and marine alerts are freshly verified; or fail-closed `"unverified"` notice when any forecast hour is `score: null` or marine alerts are incomplete; >7 days notes the gap |
| One action on return | Returning to bare `/frozen-lighthouses-michigan/` auto-selects the visitor's most recent saved light on `#forecast-desk` without mutating the URL, or the visitor taps any saved light pill in `#myHarborLights`, toggles `Save light on this device` in `.desk-footer`, or follows `#related-winter-shore` handoffs |
| Channels | On-page only, on the visitor's device. No push, no email, no account |
| Cost | Zero new Vercel functions, crons, databases, or npm dependencies. Static browser JS/CSS only with `no-store` cache headers on `ciz-memory.js`, `ciz-delta.js`, and `frozen-lighthouse-return.js` |
| Baseline | Returning share for this page: NOT MEASURED (no private figures committed to public repo) |
| Success test | Returning visitors as a share of `/frozen-lighthouses-michigan/` users rises across comparable winter cold-air outbreaks; Vercel Web Analytics custom events `Lighthouse Watch Return Line`, `Lighthouse Watch Switch`, and `Lighthouse Watch Save` confirm usage |
| Ethics check | 1. Every delta enforces 90-minute freshness plus complete-hour and complete-marine-zone gates and fails closed on partial/unavailable feeds: yes. 2. The owner would use it before driving to St. Joseph or Grand Haven: yes. 3. Stop in one step (`Forget light` or `Clear my lights`), no account, no tracking ID: yes. 4. Never claims observed tower ice or safe pier access: yes |

## Compared against

- **Holiday Travel Day Picker** (`docs/return-contracts/holiday-travel.md`): reuses the same `CizMemory` 5-item device-only store, `CizDelta` 30-minute to 7-day return delta window, independent baseline merging, and fail-closed partial-coverage guards.
- **Michigan Ski Hills** (`docs/return-contracts/michigan-ski-hills.md`): separates forecast weather signals from safety/access claims and refuses to infer conditions when readings are missing.
