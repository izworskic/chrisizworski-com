# Growth queue

Ranked work toward $300 a day. The rules live in [Part A of the Product Engineering OS](PRODUCT_ENGINEERING_OS.md#part-a-growth-os-getting-to-300-a-day).

- **No figures here.** This repository is public. Write page paths, plays, evidence types and directions (rising, falling, flat, top earner, CTR gap, NOT MEASURED), never clicks, impressions, CTR, position, earnings, RPM or pageviews. `tests/growth-os.test.js` checks this file.
- **Claim** an item by opening a draft PR titled `[G-###] short description`. Update the row in that PR.
- **Plays:** PROTECT, SEASON, CTR, RANK, DEPTH, RETURN, YIELD, EXPAND, plus SETUP for owner setup steps.
- **Status:** `open`, `claimed`, `blocked`, `shipped`, `won`, `no-effect`, `hurt`.
- **Review on** is merge date + 28 days. On that date, read the private summary for the pages and set the result.

## Open

Highest priority first.

| ID | Play | Pages | Why (evidence, no figures) | Who | Status | PR | Review on |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-001 | SETUP | all | Partly met. Monthly Search Console, AdSense and GA4 reports are read from the owner's Gmail by Claude sessions. Still missing: per-page daily data for Codex and Claude through `GROWTH_AGENT_TOKEN`. The Vercel connector lacks permission to add production settings, so this needs a Vercel owner-level session. | agent | blocked | | |
| G-008 | PROTECT | `/`, `/about/`, `/national-tools/`, `/national-tools/planting/`, `/niagara-border-crossing/`, `/lake-superior-circle-tour/` | Search Console emailed new indexing problems in November: a redirect error on the homepage property, plus new reasons on the other pages (the circle tour one is an alternate canonical, usually harmless). Read each alert's reason, fix the redirect error first, confirm the rest. | agent | open | | |
| G-020 | CTR | `/duluth-canal-park/` | Rising search exposure and persistent schedule-query CTR gap; clarify arrival and departure intent and measure existing related-tool handoffs. Latest post-release effect NOT MEASURED. | agent | claimed | #2078 | |
| G-031 | DEPTH | `/michigan-winter-weekends/` | Consolidate seasonal snow and activity choices into the existing winter trip guide; retire redundant routes only after replacement certification. Outcomes NOT MEASURED. | agent | claimed | #2108 | |
| G-030 | DEPTH | `/great-lakes-winter-freighter-guide/` | Bring the harbor choice ahead of editorial lessons, expose direct harbor notes and fit map to filtered results. Commercial outcomes NOT MEASURED. | agent | claimed | #2107 | |
| G-029 | DEPTH | `/soo-locks/` | Measure existing Winter Freighter Guide handoff visibility and exact activation before changing its placement. Downstream task completion NOT MEASURED. | agent | claimed | #2106 | |
| G-028 | DEPTH | `/heirloom-tomatoes-michigan/` | Existing high-performing variety guide can carry the selected tomato into the Seed Finder for price comparison and shopping-list decisions. Preserve search treatment and field notes. | agent | claimed | #2104 | |
| G-032 | SEASON | `/sturgeon-bay-ship-watch/` | Owner-requested revenue review of a page released as a noindex pilot with no ad code. Winter fleet arrivals at Sturgeon Bay come in January, inside the SEASON window. Graduate it to search and standard Auto ads, add self-contained bridge, viewing, webcam and winter fleet answers, and link it from the Winter Freighter Guide Sturgeon Bay stop. Demand and commercial outcomes NOT MEASURED. | agent | shipped | #2156 | 2027-01-03 |
| G-033 | EXPAND | `/rogers-city-freighter-watch/` | Owner-requested distinct Calcite port and quarry viewing decision. Source, coverage, visual and search eligibility gates pending; demand NOT MEASURED. | agent | claimed | #2157 | |
| G-002 | SEASON | `/national-tools/white-christmas/` and its city pages | December is the only month this demand exists and it peaks before Dec 25. Check titles, descriptions and first answers for this year's phrasing and "will it snow on Christmas" question stems; confirm the newest city pages are indexed. Owning repo `izworskic/national-white-christmas`. | agent | open | | |
| G-003 | SEASON | `/holiday-travel/` | Christmas travel season: select the relevant holiday by date and make the search description cover both holidays. Commercial outcomes NOT MEASURED. | agent | claimed | #2096 | |
| G-004 | SEASON | `/michigan-ski-hills/`, `/michigan-snow-totals/` | Seasonal search intent includes whether Michigan has received measurable snow yet. Claim Snow Totals only; ski-hills remains a separate follow-on. | agent | claimed | #2103 | |
| G-019 | RETURN | `/michigan-ski-hills/` | Second half of G-016: saved hills that open straight to their conditions, following the Snow Totals pattern. | agent | claimed | | |
| G-005 | PROTECT | `/michigan-white-christmas-escapes/` | Existing cards already contain owned links; protect visitor trust first by correcting source-verified winter access, seasonal interpretation and snowmaking copy. Place-context handoffs and commercial impact NOT MEASURED. | agent | claimed | #2084 | |
| G-022 | PROTECT | `/great-lakes-winter-freighter-guide/` | Owner-directed winter guide audit: distinguish lock schedules and dated layup evidence; correct museum access and filter counts. Commercial impact NOT MEASURED. | agent | claimed | #2085 | |
| G-023 | PROTECT | `/frozen-michigan/` | Owner-directed seasonal source and readiness audit; protect visitor trust by separating formation, access, forecasts and actual viewing. Preserve existing place handoffs. Commercial outcomes NOT MEASURED. | agent | claimed | #2086 | |
| G-024 | PROTECT | `/michigan-winter-weekends/` | Owner-directed primary winter planner: activity-specific itineraries, seven experience choices, current access caveats and existing owned condition handoffs. Commercial outcomes NOT MEASURED. | agent | claimed | #2087 | |
| G-025 | PROTECT | `/michigan-winter-activities/` | Owner-directed statewide activity discovery; exact activity and calendar filters, independent of weekend itineraries; correct source and safety guidance. Commercial outcomes NOT MEASURED. | agent | claimed | #2088 | |
| G-026 | PROTECT | `/michigan-winter-trails/` | Owner-directed trail authority audit: correct named routes, published lengths, permitted activities, seasonal restrictions and access evidence; align shared-use filters and regional map. Commercial outcomes NOT MEASURED. | agent | claimed | #2089 | |
| G-027 | PROTECT | `/michigan-winter-trails/` | Owner-directed trail geographic intelligence pilot; separate authority-mapped trailheads, named loop geometry and dated grooming from regional weather points. Commercial outcomes NOT MEASURED. | agent | claimed | #2090 | |
| G-006 | RANK | `/northern-lights-michigan/` | High search exposure and CTR gap; improve the regional first answer with honest cloud-limited guidance and consistent planning thresholds. Commercial outcomes NOT MEASURED. | agent | claimed | #2097 | |
| G-007 | SEASON | `/michigan-ice/`, `/michigan-ice-caves/`, `/frozen-lighthouses-michigan/`, `/snowmobile/` | Demand peaks January to February; land refreshes by mid-December. `/michigan-ice/` is generated: edit `scripts/ice/`, not `public/`. | agent | open | | |
| G-017 | RETURN | `/soo-locks/` | Search Console's October report lists "soo locks schedule today" among the site's top queries: daily-return intent with no return feature (no saved ships, no watch list). Build it before the locks reopen in late March. | agent | open | | |
| G-021 | DEPTH | `/great-lakes-freighter-tracking/` | Rising search exposure and CTR gap; clarify name search and connect existing corridor cards to their owned local viewing decisions. Engagement and post-release results NOT MEASURED. | agent | claimed | #2082 | |
| G-018 | RETURN | `/great-lakes-freighter-tracking/`, `/welland-canal/` | Same daily ship-watcher audience as Soo Locks. Reuse the G-017 pattern once it proves out. | agent | open | | |
| G-009 | YIELD | all | Apply to a premium ad network as soon as eligible: Mediavine Journey first if sooner, Raptive at its published pageview minimum. Agree placement rules up front: no ads splitting tool cards, no ad-intent links. | Chris | blocked | | |
| G-010 | RANK | top impression pages at average position 5 to 20 | Filled from `topImpressions` once G-001 lands. | agent | blocked | | |

## Shipped, waiting for review

| ID | Play | Pages | What shipped | Who | Status | PR | Review on |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-011 | DEPTH | `/frozen-michigan/` | Every card hands off to its own place page | agent | shipped | #2049 | 2026-12-27 |
| G-012 | DEPTH | `/michigan-winter-weekends/` | Owned tools lead every stop; Grayling stop rewritten | agent | shipped | #2054 | 2026-12-27 |
| G-013 | DEPTH | `/michigan-winter-activities/` | Each card hands off to the tool for its own place | agent | shipped | #2063 | 2026-12-28 |
| G-014 | DEPTH | `/michigan-first-snow-adventures/`, `/michigan-late-fall-adventures/` | Place-specific handoffs; links to retired tools removed | agent | shipped | #2064 | 2026-12-28 |
| G-015 | DEPTH | `/michigan-border-wait-times/`, `/niagara-border-crossing/` | Corridor links in both directions carry direction and vehicle | agent | shipped | #2070, #2072 | 2026-12-28 |
| G-016 | RETURN | `/michigan-snow-totals/` | My towns (up to five, on the device) and a "new since you last checked" line from dated NWS reports | agent | shipped | #2075 | 2026-12-28 |

## Done

Move rows here when their review sets `won`, `no-effect` or `hurt`, with one line on what to repeat or avoid.

| ID | Play | Pages | Result and lesson | PR |
| --- | --- | --- | --- | --- |
