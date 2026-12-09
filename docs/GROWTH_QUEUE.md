# Growth queue

Ranked work toward $300 a day. The rules live in [Part A of the Product Engineering OS](PRODUCT_ENGINEERING_OS.md#part-a-growth-os-getting-to-300-a-day).

- **No figures here.** This repository is public. Write page paths, plays, evidence types and directions (rising, falling, flat, top earner, CTR gap, NOT MEASURED), never clicks, impressions, CTR, position, earnings, RPM or pageviews. `tests/growth-os.test.js` checks this file.
- **Claim** an item by opening a draft PR titled `[G-###] short description`. Update the row in that PR.
- **Plays:** PROTECT, SEASON, CTR, RANK, DEPTH, RETURN, YIELD, EXPAND, plus SETUP for owner setup steps.
- **Status:** `open`, `claimed`, `blocked`, `shipped`, `won`, `no-effect`, `hurt`.
- **Review on** is merge date + 28 days. On that date, read the private summary for the pages and set the result.

## Open

Highest priority first. Re-ranked 2026-12-07 from the November AdSense and GA4 reports and Search Console alerts; the November Search Console performance email had not arrived, so search evidence is from alerts and milestones only.

| ID | Play | Pages | Why (evidence, no figures) | Who | Status | PR | Review on |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-034 | PROTECT | all; check first `/soo-locks/`, `/great-lakes-freighter-tracking/`, `/welland-canal/`, `/michigan-snow-totals/`, `/heirloom-tomatoes-michigan/` | December review of the November AdSense snapshot: earnings, ad impressions, ad requests and request RPM all fell against October while AdSense page views were nearly flat, so ads served per page view fell sharply; coverage also fell. Nothing in `lib/adsense-eligibility.js` or `scripts/inject-ga4.mjs` changed in November. Leading suspect is page mix: `/fall-color/` (October's top earner) left its season and November's landing pages are shorter visits. Confirm in a live browser that each listed page runs one Auto ads loader and shows ads, ask the owner for the AdSense by-page report, then decide between a layout fix and a season note. | agent | open | | |
| G-002 | SEASON | `/national-tools/white-christmas/` and its city pages | December is the only month this demand exists and it peaks before Dec 25. Check titles, descriptions and first answers for this year's phrasing and "will it snow on Christmas" question stems; confirm the newest city pages are indexed. December review: the `/national-tools/` Search Console property passed two 28-day click milestones in November (rising). Unclaimed with under three weeks of demand left. Owning repo `izworskic/national-white-christmas`. | agent | open | | |
| G-038 | SEASON | `/holiday-travel/` | Christmas travel opens Dec 18 and peaks before Dec 25. The route check showed NWS warnings and forecast text only, so a storm days out gave no signal until a warning was issued. Add NOAA WPC probabilistic Winter Storm Severity Index odds for the visitor's route airports and travel date, beside (never inside) the BTS flight odds. Owner-requested Dec 9. Demand and commercial outcomes NOT MEASURED. | agent | claimed | | |
| G-008 | PROTECT | `/`, `/about/`, `/national-tools/`, `/national-tools/planting/`, `/niagara-border-crossing/`, `/lake-superior-circle-tour/` | Search Console emailed new indexing problems in November: a redirect error on the homepage property, plus new reasons on the other pages (the circle tour one is an alternate canonical, usually harmless). Read each alert's reason, fix the redirect error first, confirm the rest. Reasons from the alerts: homepage property redirect error; `/about/` and `/niagara-border-crossing/` page with redirect; `/national-tools/` blocked due to other 4xx; planting and circle tour alternate canonical. Still unclaimed at the December review. | agent | open | | |
| G-035 | PROTECT | sitemaps listed in `public/sitemap-index.xml` and `robots.txt` | Search Console emailed two sitemap alerts in November on both the domain and URL-prefix properties: sitemap URLs excluded by a noindex tag, and sitemap URLs returning Not found (404). The build already runs `scripts/audit-sitemap-canonicals.mjs --built --check` on local files, so the bad entries are likely proxied, rewritten or retired routes it cannot see. Pull the affected URLs from the indexing report, drop retired and noindex URLs from the sitemaps, and extend the guard to cover them. | agent | open | | |
| G-036 | PROTECT | `/michigan-snow-totals/`, `/national-tools/aurora/`, `/national-tools/frost/`, `/national-tools/rivers/`, `/national-tools/fall-color/` | New "Alternate page with proper canonical tag" alerts from mid-November to Dec 7; the Snow Totals one arrived Dec 7, inside its December season. Usually harmless (query-string or alternate-host copies pointing at the canonical), but confirm with URL Inspection that each canonical URL itself is indexed and only variants are excluded. Change nothing unless a main URL is affected. | agent | open | | |
| G-007 | SEASON | `/michigan-ice/`, `/michigan-ice-caves/`, `/frozen-lighthouses-michigan/`, `/snowmobile/` | Demand peaks January to February; land refreshes by mid-December. `/michigan-ice/` is generated: edit `scripts/ice/`, not `public/`. | agent | open | | |
| G-019 | RETURN | `/michigan-ski-hills/` | Second half of G-016: saved hills that open straight to their conditions, following the Snow Totals pattern. | agent | claimed | | |
| G-017 | RETURN | `/soo-locks/` | Search Console's October report lists "soo locks schedule today" among the site's top queries: daily-return intent with no return feature (no saved ships, no watch list). Build it before the locks reopen in late March. | agent | open | | |
| G-018 | RETURN | `/great-lakes-freighter-tracking/`, `/welland-canal/` | Same daily ship-watcher audience as Soo Locks. Reuse the G-017 pattern once it proves out. | agent | open | | |
| G-001 | SETUP | all | Partly met. Monthly Search Console, AdSense and GA4 reports are read from the owner's Gmail by Claude sessions. Still missing: per-page daily data for Codex and Claude through `GROWTH_AGENT_TOKEN`. The Vercel connector lacks permission to add production settings, so this needs a Vercel owner-level session. | agent | blocked | | |
| G-009 | YIELD | all | Apply to a premium ad network as soon as eligible: Mediavine Journey first if sooner, Raptive at its published pageview minimum. Agree placement rules up front: no ads splitting tool cards, no ad-intent links. | Chris | blocked | | |
| G-037 | EXPAND | `/two-harbors-ore-dock/` | Owner-requested graduation of the last Ship Watch page still released as a noindex pilot with no ad code; Mackinac, Marquette, Saginaw River and Sturgeon Bay already went into search with Auto ads. Shipping at Two Harbors runs into mid-January, and indexing now gives search engines the winter to crawl it before the spring opening. Graduate it to search and standard Auto ads and add self-contained schedule, viewing, ore dock, webcam and winter season answers. Demand and commercial outcomes NOT MEASURED; consolidate or retire at 90 days if differentiated use and demand are absent. | agent | claimed | #2208 | |
| G-039 | DEPTH | `/heirloom-tomatoes-michigan/`, `/heirloom-peppers-michigan/`, `/seed-finder/` | November Search Console report: the tomato guide was the top growing page and among the top pages by clicks (rising). Ten garden pages did not link to it. Owner-requested Dec 9: contextual links from Seed Finder, Seed Catalogs, Heirloom Matchmaker results, Seed Starting, Frost Dates, Planting Calendar, Seed Saving guide and lab, Soil Temperature and the `/tools/` Seed Finder card into the tomato and pepper guides, plus the Seed Finder handoffs from the Dec 2 linking brief (catalogs, matchmaker, seed starting). Measured with `tool_open` placements. | agent | claimed | #2212 | |
| G-040 | EXPAND | `/heirloom-melons-michigan/` | Owner-requested Dec 9 as the next sibling of `/heirloom-tomatoes-michigan/` (top growing page in the November Search Console report, rising). Demand for melon queries NOT MEASURED: no GSC data and no autocomplete reachable from the agent session; the only signal is that the Freighter View Farms Sugar Baby post keeps drawing visits off-season. Michigan-only because the family's evidence is Michigan-specific. 90-day rule: if the page has no impressions by early March 2027, fold it into the tomato guide or retire it. | agent | claimed | #2213 | |
| G-041 | EXPAND | `/herbs-michigan/` | Owner-requested Dec 9 as the next sibling of the heirloom guide family (tomato guide was the top growing page in the November Search Console report, rising). Written for all of Michigan, not one hardiness zone, at the owner's direction. Demand for herb queries NOT MEASURED: no GSC data and no autocomplete reachable from the agent session; supporting signals are the Seed Finder's herb coverage (basil is its largest herb, 149 varieties) and several Freighter View Farms herb posts. 90-day rule: if the page has no impressions by early March 2027, fold it into the seed starting guide or retire it. | agent | claimed | #2226 | |
| G-010 | RANK | top impression pages at average position 5 to 20 | Filled from `topImpressions` once G-001 lands. | agent | blocked | | |

## Shipped, waiting for review

No review date has passed as of 2026-12-07. Rows whose PRs had merged while still marked claimed were moved here with merge + 28 days.

| ID | Play | Pages | What shipped | Who | Status | PR | Review on |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G-011 | DEPTH | `/frozen-michigan/` | Every card hands off to its own place page | agent | shipped | #2049 | 2026-12-27 |
| G-012 | DEPTH | `/michigan-winter-weekends/` | Owned tools lead every stop; Grayling stop rewritten | agent | shipped | #2054 | 2026-12-27 |
| G-013 | DEPTH | `/michigan-winter-activities/` | Each card hands off to the tool for its own place | agent | shipped | #2063 | 2026-12-28 |
| G-014 | DEPTH | `/michigan-first-snow-adventures/`, `/michigan-late-fall-adventures/` | Place-specific handoffs; links to retired tools removed | agent | shipped | #2064 | 2026-12-28 |
| G-015 | DEPTH | `/michigan-border-wait-times/`, `/niagara-border-crossing/` | Corridor links in both directions carry direction and vehicle | agent | shipped | #2070, #2072 | 2026-12-28 |
| G-016 | RETURN | `/michigan-snow-totals/` | My towns (up to five, on the device) and a "new since you last checked" line from dated NWS reports | agent | shipped | #2075 | 2026-12-28 |
| G-020 | CTR | `/duluth-canal-park/` | Ship schedule answer clarified for arrival and departure intent; related-tool handoffs measured | agent | shipped | #2078 | 2026-12-28 |
| G-021 | DEPTH | `/great-lakes-freighter-tracking/` | Search answer for name searches; corridor cards hand off to local viewing decisions | agent | shipped | #2082 | 2026-12-28 |
| G-005 | PROTECT | `/michigan-white-christmas-escapes/` | Source-verified winter access, seasonal interpretation and snowmaking copy | agent | shipped | #2084 | 2026-12-28 |
| G-022 | PROTECT | `/great-lakes-winter-freighter-guide/` | Lock schedules separated from dated layup evidence; museum access and filter counts corrected | agent | shipped | #2085 | 2026-12-28 |
| G-023 | PROTECT | `/frozen-michigan/` | Formation, access, forecasts and actual viewing separated by source | agent | shipped | #2086 | 2026-12-28 |
| G-024 | PROTECT | `/michigan-winter-weekends/` | Activity-specific itineraries with access caveats and owned condition handoffs | agent | shipped | #2087 | 2026-12-28 |
| G-025 | PROTECT | `/michigan-winter-activities/` | Exact activity and calendar filters; source and safety guidance corrected | agent | shipped | #2088 | 2026-12-28 |
| G-026 | PROTECT | `/michigan-winter-trails/` | Named routes, lengths, permitted activities and access evidence audited; shared-use filters aligned | agent | shipped | #2089 | 2026-12-29 |
| G-027 | PROTECT | `/michigan-winter-trails/` | Vasa trailhead geographic evidence pilot | agent | shipped | #2090 | 2026-12-31 |
| G-003 | SEASON | `/holiday-travel/` | Christmas-season default by date and an evergreen search answer covering both holidays | agent | shipped | #2096 | 2026-12-30 |
| G-006 | RANK | `/northern-lights-michigan/` | First answer separates tonight's signal from viewing conditions | agent | shipped | #2097 | 2026-12-30 |
| G-004 | SEASON | `/michigan-snow-totals/` | Observed season answer for whether Michigan has measurable snow yet (ski hills left for a follow-on) | agent | shipped | #2103 | 2026-12-30 |
| G-028 | DEPTH | `/heirloom-tomatoes-michigan/` | Variety-specific handoffs into the Seed Finder | agent | shipped | #2104 | 2026-12-30 |
| G-029 | DEPTH | `/soo-locks/` | Measurement of the existing Winter Freighter Guide handoff | agent | shipped | #2106 | 2026-12-30 |
| G-030 | DEPTH | `/great-lakes-winter-freighter-guide/` | Harbor selection first; map fits filtered results | agent | shipped | #2107 | 2026-12-30 |
| G-031 | DEPTH | `/michigan-winter-weekends/` | Seasonal snow and activity choices consolidated into one winter trip guide | agent | shipped | #2108 | 2026-12-31 |
| G-032 | SEASON | `/sturgeon-bay-ship-watch/` | Owner-requested revenue review of a page released as a noindex pilot with no ad code. Winter fleet arrivals at Sturgeon Bay come in January, inside the SEASON window. Graduate it to search and standard Auto ads, add self-contained bridge, viewing, webcam and winter fleet answers, and link it from the Winter Freighter Guide Sturgeon Bay stop. Demand and commercial outcomes NOT MEASURED. | agent | shipped | #2156 | 2027-01-03 |
| G-033 | EXPAND | `/rogers-city-freighter-watch/` | Rogers City Freighter and Calcite Watch commercial release | agent | shipped | #2157 | 2027-01-04 |

## Done

Move rows here when their review sets `won`, `no-effect` or `hurt`, with one line on what to repeat or avoid.

| ID | Play | Pages | Result and lesson | PR |
| --- | --- | --- | --- | --- |
