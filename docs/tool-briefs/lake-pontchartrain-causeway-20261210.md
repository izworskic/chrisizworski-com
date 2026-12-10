# Lake Pontchartrain Causeway Status, Fog/Wind & Toll Calculator: build record (2026-12-10)

Owner-authorized growth expansion (`G-059`) toward the $300/day target. Play: **EXPAND** in evergreen U.S. coastal bridge crossings (complementing Mackinac Bridge, Sunshine Skyway, Chesapeake Bay Bridge-Tunnel, and Maryland Bay Bridge).

## Why Lake Pontchartrain Causeway
- High-intent, year-round daily commuter and Gulf Coast travel queries ("lake pontchartrain causeway", "causeway toll", "causeway bridge status", "causeway fog convoy", "is the causeway open").
- Unlike a generic state DOT link, drivers specifically need: (1) exact one-way Southbound toll at Mandeville ($3.40 Toll Tag vs $6.00 Cash vs $6.18 Credit Card w/ 3% surcharge, plus axle/height >7 ft tiers and monthly commuter Tag savings); (2) live NWS visibility & wind on both ends of the 24-mile span (KASD North Shore Slidell vs KNEW South Shore New Orleans Lakefront + Lake Pontchartrain `GMZ531` fog/wind alerts) paired truthfully with official GNOEC convoy/police links; and (3) one-tap saved commute settings on device.

## Visitor decision
"How much is my Causeway toll today (and should I get a Toll Tag), and what are current visibility, wind, and fog-convoy conditions between Mandeville and Metairie?"

## Concepts considered
1. **Chosen: Live Dual-Shore Weather/Visibility Desk + Interactive Toll & Commuter Savings Calculator + Saved Commute (`CizMemory`).** Keeps official GNOEC authority strictly separate from NWS marine/airport weather signals.
2. **Static toll table only.** Rejected: misses live fog/wind crossing risk and commuter Toll Tag savings calculator.
3. **Interactive map only.** Rejected: the 24-mile straight causeway is a corridor decision (Northshore vs Southshore visibility + toll tier), not a spatial discovery puzzle.

## Data, cost, and truthfulness
- **Official toll & operational references:** Greater New Orleans Expressway Commission (`https://thecauseway.us/`), 1610 AM advisory radio, Causeway Police `(504) 835-3116` / `(985) 624-1166`, `*27`.
- **Live weather:** Free NOAA/NWS APIs (`KNEW`, `KASD`, `GMZ531` alerts) via edge-cached `api/causeway-status.js` (`s-maxage=180, stale-while-revalidate=120`).
- **Fail-closed boundary:** Weather visibility/wind NEVER declares the bridge "Open" or "No Convoy" — GNOEC/Causeway Police retain exclusive operational authority.
- **Cost:** 1 serverless function (`api/causeway-status.js`, edge-cached 3 min), 0 crons, 0 databases, 0 new dependencies.
- **90-day kill rule (`2027-03-10`):** Review Search Console impressions, clicks, and engagement; consolidate or retire if traction is absent.
