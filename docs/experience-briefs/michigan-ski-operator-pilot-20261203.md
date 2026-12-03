# Michigan Ski Hills: operator report pilot
Date: 2026-12-03. Existing canonical only. Product Engineering OS → Experience OS, Commercial Intelligence, Search Strategy.

## Visitor task and market
“Which Michigan mountain has lift-served terrain I can actually ski, and what would it take to get there?” [OnTheSnow's Michigan reports](https://www.onthesnow.com/michigan/skireport) and [OpenSnow](https://opensnow.com/explore/regions/US-MI/snow-report) cover broad resort aggregation and snow. Do not claim a first-in-market operating report. Make the differentiator the pre-drive evidence: timestamped operator counts and reports first, alongside estimated drive and published ticket context, with weather ranking and the booking decision kept separate.

## Bounded source research
- [Caberfae Peaks](https://caberfaepeaks.com/snow-report/): operator's dated December 1 report showed 0/5 lifts and 0/27 slopes, with snowmaking in progress. This is historical by this check, not today's closure. Production adapter did not recognize the report in the baseline snapshot. Source markup replay covers common CMS entity forms, not a live recovery claim. Direct cloud HTTP returned 403; no alternative path attempted.
- [Nub’s Nob](https://www.nubsnob.com/conditions-tables/): production adapter read a December 2 report and classified it stale at the December 3 check under the conservative 36-hour policy. Do not display its counts as current. Direct cloud HTTP returned 403; no bypass.
- [Ski Brule](https://skibrule.com/brule-mountain/snow-conditions/): production adapter read November 29, 0/11 lifts and 0/17 trails, stale. Direct cloud HTTP returned 403; no bypass.
- Same live baseline also had an undated Crystal Mountain count; it is not a fourth pilot or a verified closure. All three pilot sources already exist in the API allowlist. No new provider calls, service, fetch cadence, polling or third-party credentials. Report date and check time remain separate.

## Before and after
| Scenario | Before | Pilot acceptance |
| --- | --- | --- |
| Plan a departure | Scan statewide operations, open individual resort evidence or the weather shortlist for drive/ticket | Three source-first comparisons appear before the shortlist; selected origin updates drive estimates, ticket cites published reference, official links stay one tap away |
| Dated open, zero or missing runs | Counts exposed in statewide rows when available; drill-down needed to unify decision | Explicit count or unavailable for each metric; verified zero is not missing; source date is visible; no future operating prediction |
| Stale, undated, denied or failed | Board already fails closed; count/freshness rows can take longer to locate | No current counts in pilot, report date retained where present, operator links remain visible with no JavaScript or feed |
| SEO and creator identity | Existing canonicals/title gate, visible author and entity graph | Preserve routes, titles, H1 and creator identity; stamp only materially changed hub; no additional indexable surface, ads or request growth |

## Measurement and gate
Bench receipt: exact production baseline API and first-party published evidence sampled December 3; exact-head synthetic open/closed/stale/unknown cases are intended to validate presentation, not certify current ski operations. Check mobile/desktop, stale transitions and no overflow at preview or production; don't represent simulated status as a source. After rollout and enough activity, privately compare matched GSC URL/query/device windows and site engagement; track operator-link use if available, rather than treat pageviews as successful departures. Account for weather, openings, and ranking changes. Keep the $300/day portfolio decision tied to qualified demand and ad-measured outcomes, not best-case traffic estimates. Private revenue and metrics stay out of public GitHub. No uplift asserted. Exact-head CI, independent review, owner merge approval and post-deploy source/visual checks required.
