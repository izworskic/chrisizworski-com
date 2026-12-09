# Commercial recovery sprint (G-034 and G-001)

Intake: IMPLEMENT / measurement-first, bounded five-page cohort; moderate visitor risk (no public layout change), high private measurement contract risk. Lead: change-intake; Product Engineering OS (PROTECT / YIELD); Experience OS 2.1.0 resolved on main, proportional repair (no changed visitor interaction or copy). No design score is claimed.

## Production baseline, 2026-12-09

The five public routes returned content and each remote DOM inspection at phone width found one standard Auto ads loader and the expected GA4 tag; none of those samples exposed an ad frame or slot. A scraper is not a real-user ad auction, and this is not proof of zero delivery. The existing AdSense network audit reported a missing loader on a different subdomain, outside this cohort. Do not change that owner's implementation here.

| Route | Decision |
| --- | --- |
| /soo-locks/ | Preserve lock-watch answer and platform planner; collect page-level yield. |
| /great-lakes-freighter-tracking/ | Preserve map, search, and live evidence; collect page-level yield. |
| /welland-canal/ | Preserve official queue and viewing-area comparison; collect page-level yield. |
| /michigan-snow-totals/ | Preserve report window and town lookup; collect page-level yield. |
| /heirloom-tomatoes-michigan/ | Preserve variety answer, table and growing advice; collect page-level yield. |

G-034's November direction is falling yield with nearly flat pageviews. The page-mix hypothesis is unproven. Do not manufacture a layout change, add manual ads, increase density, or move any answer below ads merely to ship a PR. Existing Auto ads and canonical/Person contracts remain intact.

## Implementation and measurement

Use the existing private daily collector and authenticated agent view. One additional optional PAGE_URL report for the current finalized 28-day window requests earnings, pageviews, ad requests, matched requests and impressions, restricted to the existing owned-site filter. The window is checked to fit inside the documented last-30-days Page URL breakdown. Aggregate only the five exact paths; never retain query strings in the new cohort. A warned/truncated report, missing page, unsupported report, invalid row or stale snapshot remains not measured. Calculate coverage from matched requests / requests and request RPM from earnings / requests, never average row ratios. Zero denominator is not measured. Existing site totals and baseline page attribution are queried independently and remain available if the new report fails. One additional bounded Google report request per daily collection; no new paid infrastructure. Rollback by reverting this PR; existing page breakdown off switch also disables the added optional request.

Google's Page URL breakdown is for popular pages in the last 30 days, requires a minimum number of impressions and has no "All" row. A page absent from the breakdown is not a zero. This sprint intentionally does not request a prior 28-day PAGE_URL report or claim a page-level trend. Use authorized historical exports or retain future daily snapshots before comparing page-level changes. The API metric names are documented by Google; account-side availability and the actual response remain unverified until authenticated collection succeeds.

Read the private agent summary's commercialRecovery rows for current attributed yield. Verify owner report access and source status, account serving restrictions and exclusions. Compare current page RPM, requests per pageview, impressions per thousand pageviews, coverage and request RPM alongside matched traffic, geography, device mix and seasonality. Only make a page-specific layout change when real rendered evidence or an attributable page-level yield gap supports it. This is a diagnostic, not proven revenue recovery.

G-001 remains owner-side until a configured authorized agent runtime returns a fresh private summary; do not expose any token, account identifiers or publisher figures in Git. See ops/growth-command-center/AUTO_INGESTION.md. Actual authenticated yield and account delivery are NOT MEASURED in this session. The public pages are deliberately unchanged.

Sources:
- https://developers.google.com/adsense/management/metrics-dimensions
- https://support.google.com/adsense/answer/11988478

Release gates: exact-head full CI, three-hat review, rendered acceptance at required widths. Authenticated source verification is a post-merge operational dependency for G-001, not a code-test substitute. Do not mark G-034 or G-001 closed until evidenced.
