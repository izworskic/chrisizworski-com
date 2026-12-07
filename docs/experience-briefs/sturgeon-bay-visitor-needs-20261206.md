# Sturgeon Bay Ship & Bridge Watch: visitor needs review (2026-12-06)

Mode: IMPLEMENT (owner asked for the harbor cameras in a carousel, then "run it through OS systems... a thorough review and solve for what folks need"). Lead skill: experience-investment, existing-tool improvement. Intake: zero open PRs; builds on #2153 (pilot) and #2156 (search and Auto ads graduation).

## Visitor jobs

1. Winter fleet watcher (December to March, the season's demand): are the freighters in yet, which ones, when do they usually come, and where can I see them? Next action: drive to the west waterfront or open a camera.
2. Driver or boater: what do the bridges do today? Next action: plan a crossing or a passage.
3. Ship spotter right now: is anything moving? Next action: open a camera or the map.

## Baseline and diagnosis (source and emitted HTML; screenshots NOT CAPTURED in the agent sandbox, CI browser run captures them)

- First screen answered only job 3, with one AIS line and a generic "choose the downtown waterfront" heading. Today's bridge rule sat three sections down behind a date picker. Winter fleet status sat five sections down, and when this winter's ledger is empty it said only "No local events recorded", which reads like an empty harbor in December even though the fleet normally arrives in January.
- Past arrivals were hidden in a collapsed "Explore past winter records" list keyed by record as-of dates. The curated history's own policy says as-of dates are not arrival dates; the dated arrival events are separate (Barker Jan 5, Speer Jan 18, Manitoulin reported Jan 18, Tregurtha reported Jan 21). The #2156 winter fleet answer used the as-of dates; corrected here.
- Cameras were outbound links only, so the most common "is anything happening" check sent visitors off the site.

## Candidates

- **A. Harbor status desk (selected).** First phone screen: three labeled lines, Ships now (existing AIS line), Winter fleet (this winter's dated reports, or "none yet" plus the recorded arrival range), Bridges today (the standing rule for today's Central date). Cameras play on the page directly after the map. Failure: each line keeps a truthful static default; ledger failure says unavailable, never "none yet".
- **B. Season timeline first.** Lead with a December to March strip of recorded arrivals, the Soo Locks closing and today, with bridges and AIS below. Rejected as the lead: it answers only the winter job and is sparse (four records), so it would read as a schedule. Kept as a supporting figure inside the winter fleet section, labeled "recorded arrivals, not a schedule".

Distinctiveness: Mackinac Bridge Ship Watch leads with a center-span answer and timestamped still cameras; Marquette Ore Dock leads with a berth-proximity answer. This page leads with a three-job status desk (ships, winter fleet, bridge rule by date) and a recorded-arrival season strip; its cameras are live City video, not stills.

## Technology Fit Review

- HTML and CSS: keep. The status lines and timeline are static markup with CSS positioning.
- Browser JavaScript: keep, small additions to the existing `evidence.js` and `watch.js`, plus `harbor-cameras.js`. All inputs already ship (`freighter-layup-history.json`, `freighter-layup-live-season.json`, the standing rule).
- Existing backend: not needed; no new route or function. The AIS call is unchanged.
- Python, Rust, Java: rejected. Four records and a date rule need no analytical engine or compiled module.
- Rollback: revert the PR; no data or route migration.

## Scope and protected contracts

Touched: the page HTML, CSS and scripts, its tests, this record and the release record. Preserved: canonical, Person and FAQ parity, title and H1, Auto ads (all new interactive regions are `data-no-ads`), no-JS answers, AIS freshness and authorization, map and bridge rule engine. Cameras: the two City of Sturgeon Bay YouTube streams the Door County Maritime Museum embeds, in YouTube's privacy-enhanced player, loaded only when the viewer is reached, one at a time; WFRV's camera stays a source link because its embed rights were not established.

## Proof

Unit tests cover the bridge line at each rule boundary, arrival extraction from dated events, the winter fleet line for empty, populated, failed and out-of-season states, and FAQ dates. The browser test covers the three answer lines and the arrival strip at five widths, the populated and failed ledger states, camera loading only on reaching the viewer, one player at a time, wrap, selector and keyboard, and no-JS source links. Visitor outcomes, engagement and revenue: NOT MEASURED.
