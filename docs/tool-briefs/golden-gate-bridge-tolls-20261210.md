# Golden Gate Bridge Toll Calculator, FasTrak & Bay Fog Status: build record (2026-12-10)

Owner-authorized growth expansion (`G-061`) toward the $300/day target. Play: **EXPAND** in evergreen national U.S. bridge toll & travel queries (complementing Mackinac Bridge Tolls, NYC Crossing, Sunshine Skyway, Chesapeake Bay Bridge-Tunnel, Maryland Bay Bridge, and Lake Pontchartrain Causeway).

## Why Golden Gate Bridge Tolls & Fog Status
- Massive year-round national & tourist search intent ("golden gate bridge toll", "how to pay golden gate bridge toll rental car", "golden gate bridge fastrak", "is golden gate bridge foggy right now").
- All-electronic Southbound-only tolling causes confusion (especially for rental-car visitors trying to avoid $11.25 Toll Invoices plus rental-company plate-pass daily admin fees).

## Visitor decision
"How much is my Golden Gate Bridge toll under the current July 2026 schedule, how do I pay cleanly in a personal or rental car without extra invoice/admin fees, and what are current NWS San Francisco Bay fog and wind conditions?"

## Concepts considered
1. **Chosen: Interactive 2026 Toll & Rental-Car Payment Calculator + Live NWS Bay Visibility/Wind Desk + Saved Commute (`CizMemory`).** Strictly separates NWS `KSFO`/`KOAK`/`PZZ530` visibility/wind context from official GGBHTD/511.org roadway operations.
2. **Static toll rate table only.** Rejected: fails to answer multi-axle, carpool, monthly FasTrak savings, and rental-car 48-hour payment questions.
3. **Webcam scraper.** Rejected: avoids fragile third-party scraping and keeps reliability deterministic.

## Data, cost, and truthfulness
- Official rates verified from Golden Gate Bridge Highway and Transportation District (`goldengate.org`) and `bayareafastrak.org` (effective July 1, 2026).
- Live weather from free NOAA/NWS APIs (`KSFO`, `KOAK`, `PZZ530` marine alerts) via edge-cached `api/golden-gate-status.js`.
- **Cost:** 1 serverless function (`api/golden-gate-status.js`, edge-cached `s-maxage=180, stale-while-revalidate=120`), 0 crons, 0 databases, 0 new dependencies.
- **90-day kill rule (`2027-03-10`):** Review Search Console impressions, clicks, and engagement; consolidate or retire if independent traction is absent.
