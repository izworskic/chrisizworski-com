# Soo Locks to Winter Freighter Guide: measurement pilot

Growth item G-029 (DEPTH). Owner-directed IMPLEMENT; lead skill tool-handoffs. Scope: existing Soo Locks source-page link to the existing Winter Freighter Guide; no visual or navigation change. Existing guide audit PR #2092 remains documentation only. G-027 shares growth bookkeeping; reconcile sequentially, never overwrite another row.

## Baseline and decision

The private archive has a complete current 28-day page-level baseline. Registered field-guide acquisition is weak, and the Winter Freighter Guide is the strongest in-season candidate. The prior complete window and page-attributed commercial results remain NOT MEASURED. The November 9 release already placed the relevant link after the schedule answer. Keep it as the control; don't add a duplicate.

The existing GA4 tool_open event contains tool_id and placement, but the private archive only collects eventName/pagePath. Availability of custom event-scoped dimensions is NOT VERIFIED; a new registered custom dimension cannot recover historical values. Use the existing GA4 tag and bounded event names, with no new analytics service or collection query. No identifiers, query strings, location, input content or storage. Do not change existing tool_open.

## Source-page contract

- soo_winter_guide_exposure: once per document, when at least half of the actual guide link is intersecting the viewport in a visible document, or on an actual link activation before any visibility observation. No timer, scrolling requirement, impression claim about ads, or forced event for a hidden link.
- soo_winter_guide_open: at most once per document on non-cancelled primary click or keyboard activation of that exact link. Exclude other destination links. Modifier-assisted primary clicks can open a new tab; auxiliary mouse actions are out of scope. No navigation delay, cancellation, destination changes or fabricated events.
- The denominator and numerator are instrumented document-level counts, not sessions, unique users, destination arrivals or completed plans. GA4 blocking and consent may affect coverage; no-JS navigation remains unchanged. A document restored from the back-forward cache retains its original counters.
- Use the current GA4 event/page report to verify actual receipt privately. Compare source event counts on identical finalized date windows; if exposure is absent, limited, or the open count exceeds exposure, report NOT MEASURED rather than invent a rate.
- This source-only release establishes a baseline, not an A/B test or an uplift claim. A separate authorized receiving-guide release must define a meaningful harbor-selection or owned-tool action and distinguish guide arrivals from demonstrated task completion. No cross-domain stitching, UTMs, session IDs or personal tracking.

## Acceptance

Source static and behavioral tests: unchanged ordinary anchor and placement, exposure only on qualifying visibility or activation, duplicate suppression, keyboard-compatible click, cancelled event exclusion, other destinations excluded, no JS fallback intact, missing analytics/IntersectionObserver safe, unchanged canonical, Person, primary answers and ads. Validate on actual mobile and desktop rendered preview and production with network event evidence, including analytics unavailable and navigation. Review exact head independently, full CI, owner merge approval. Record verified exposure start and schedule review at merge + 28 days and at 30/60 days of verified exposure. The first meaningful decision is whether a sufficient source sample exists to test a copy or placement treatment; preserve the primary task and pre-register sample requirements privately before testing.

No route, dependency, API, schedule, database, new external request provider, ad setting or credentials. The added bounded GA4 events use the existing reporting path; no new collection calls. Actual marginal metered usage NOT VERIFIED.
