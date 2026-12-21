# Platform intelligence and regression protection

PE-004 v1.0 · Product Engineering OS · Central repository · 2026-12-19

[Current work, release evidence and restart steps](PLATFORM_INTELLIGENCE_PROGRESS.md)

**Start with the decision.** When building a tool, improving an answer or changing an input, find the existing evidence owner and all affected consumers. Preserve today's working path. Run two implementations against the same recorded inputs before anyone receives a new answer. Use this procedure in the existing [engineering loop](PRODUCT_ENGINEERING_OS.md), [design workflow](TOOL_DESIGN_WORKFLOW.md) and [decision value review](DECISION_VALUE.md).

The executable part is offline. It adds no dependency to a request, provider, build artifact, cache, cron or page. It does not switch traffic. Copy, style or guide work with no changed decision or data path only needs a short explanation of that boundary and the usual relevant checks.

## Start here

Run from the repository root with the project's Node version. All fixtures are synthetic.

```sh
node tests/platform/replay.cjs --impact lib/fieldstate/alerts-and-age.js
node tests/platform/replay.cjs
node tests/platform/replay.cjs --strict flow@1
node --test tests/platform-regression.test.js
```

- **Impact** takes repository-relative paths. It lists direct contracts, downstream consumers, page slugs and the replay scope including upstream dependencies. Unmapped means investigate. Search the owner source, generator, imports, scripts, API clients, saved-state readers and downstream repositories before concluding coverage. The graph is deliberately explicit and incomplete.
- **Regression** runs through the existing `npm test` glob on every normal verification. New differences, broken declared script bindings, missing fixtures, unsupported dependencies, cycles and local inputs crossing into public contracts fail. An exact existing discrepancy prints HOLD. A candidate must match the independent expectation even if the current answer is on hold.
- **Migration** uses `--strict` with the changed contracts or with no arguments for the entire suite. The selection includes their consumers and those consumers’ prerequisites. Exit 0 means the selected offline expectations passed, 1 means failure or unknown scope, 2 means unresolved known differences. A hold stops reuse of the affected decision. Unrelated work keeps its ordinary gates. Exit 0 alone never enables traffic or authorizes a release.

## What to share

Keep three records separate. The [network registry](../benchmarks/tool-network-registry.json) connects related destinations for readers. The [contract map](../tests/platform/contracts.cjs) traces implementation dependencies. Each domain owner records which evidence can support a specific claim. A link between two tools proves neither a shared engine nor permission to reuse a fact.

1. **Source adapter.** Reuse the authoritative fetch and cache where licensing, location, cadence and meaning agree. Normalize stable entity ID, exact reach or direction, coordinates and datum when relevant, units, provider reference, observed time, retrieval time, timezone, valid interval, expiry and quality. Preserve true zero. Keep absent, malformed, delayed, stale, future, unavailable and explicitly negative observations distinct. Bound retries and timeouts. Prefer an immutable versioned export where practical.
2. **Reusable calculations.** Test identity and geography, time series, overlapping windows, eligibility rules, authority and closure overrides, route and travel time, itemized costs, seasonal context and changes since the last observation. Establish the second real use before extracting a common module. Keep unlike evidence separate. A ferry timetable, a measured position and an operator cancellation support different claims.
3. **Decision policy.** The owning tool decides what the visitor can do, why, what changes it and what to check next. Record thresholds, source precedence, freshness by claim, uncertainty and fallback. An official closure overrides a model of physical clearance. Weather cannot establish a wildlife sighting. A still-current ship position may be too old to infer movement. Never infer safety from missing information.
4. **Presentation and operations.** Each tool owns its rendering, interaction and recovery. Keep personal inputs, saved routes, location history and private estimates local. Keep analytics and revenue data in the existing private systems. No shared cache of personal answers and no new live telemetry by default.

Version the consumer contract independently of provider and code versions. The `@1` keys here are replay identities. For incompatible meaning, units, schema or fallback, add a new major alongside the old one. Keep the previous reader, cache namespace and saved state usable until all known consumers are migrated and rollback has been exercised. Never route the portfolio through one required online service.

## Apply it in a change

| Stage | Evidence in the existing PR or operating record |
| --- | --- |
| Trace | Visitor question, current answer, owning repository, provider, contract version, impacted paths and unverified consumers. Consult the [source catalog](outdoor-sources/README.md) and the relevant domain OS. Pin the source revision. |
| Baseline | Add the producer, versioned dependencies, local scope where needed, direct page loads and synthetic cases in [fixtures](../tests/platform/fixtures.cjs). Exercise the real adapter, relevant API response and rendered answer. Preserve raw units, time and place. Hold independent expectations fixed during comparison. |
| Shadow | Compare the same input and clock in isolation. Test healthy, zero, absent, stale, future, conflicting, out-of-order, duplicate, wrong-entity, outage and recovery cases as applicable. Check the action, reason, time, cost, authority and fallback. Explain intentional differences with source evidence. Never duplicate production fetches just to run an experiment. |
| Prove | Run affected strict replay and owner tests. Compare the useful decision with the strongest existing alternative. In the browser verify 390 px and desktop, keyboard, saved state, errors and recovery. Compare page weight, request count, latency and existing performance budgets. Preserve URLs, canonicals, indexed facts, attribution, navigation, ads and tracking. |
| Opt in | Only after normal review, checks and explicit owner release approval, enable one consumer with a default-off switch or reversible pinned import. Name the exact reversal and who owns it. Test disabled, failed, enabled and reverted states before widening. Keep a failed candidate outside the live response. If the old evidence is also invalid, withhold the claim and show the official check. |
| Observe | Check the actual production route and data meaning, freshness and recovery using existing Portfolio Sentinel coverage where applicable. Link the matching release and probe evidence. If coverage is missing, record the gap and use the owning repository's process. No new probe or schedule is installed here. Revert the affected consumer on unexplained changes, errors or latency regression and add the failing case before retrying. |

Keep the receipt short. Include owner and revision, decision, producer and consumers, cases run and holds, expected improvement, browser and cost evidence, switch or revert, and deployed evidence or pending status. Resume from the first missing item. At the regular OS review, check the first relevant PR for actual use, new unregistered consumers, stale holds and operational escapes. Retire obsolete contracts only after tracing remaining readers.

## Operating hours · December 20, 2026

[Offline comparison](../tests/platform/operating-windows.mjs) · [Regression cases](../tests/platform-operating-windows.test.js) · [Related tidepool repair #2458](https://github.com/izworskic/chrisizworski-com/pull/2458)

[Core #58](https://github.com/izworskic/national-outdoor-core/pull/58) and [site #2455](https://github.com/izworskic/chrisizworski-com/pull/2455) are merged. This comparison uses the same pinned windows/v1. It runs as a separate test in the existing repository gate, independent of the tidepool PR. It does not change the strict replay count. No public reader, ad, provider call, monitoring job or Trout work changes. Revert the four comparison files together to remove this pilot.

Run `node --test tests/platform-operating-windows.test.js` after changes to the park monitor, conditions, trail registry, public projection, chooser, map point, Michigan ski reports, resort locations, shared time or daylight code. The assertions compare existing results and independent time boundaries. The tests use synthetic data. To replay the December 20 evidence from external local copies, run `node scripts/verify-operating-windows.mjs DIRECTORY`. Put the three dated HTML responses listed below in that folder. Never commit raw pages. Newer reports need a new dated check.

- **Pukaskwa.** [Parks Canada conditions](https://parks.canada.ca/pn-np/on/pukaskwa/activ/experience/randonnees-hiking/etat-sentiers-trail-conditions) as `pukaskwa.html`. The monitor's seven-day positive reporting rule and 18-hour collection limit still apply. On the checked page the parking and shoreline rows were dated October 12. The bridge row was November 3. None supports a December 20 recommendation. [Park hours](https://parks.canada.ca/pn-np/on/pukaskwa/visit/heures-hours) describe a weather-dependent season and self-registration. Neither kiosk nor visitor-centre hours prove road access. The day-use lot supplies a solar reference only.
- With **simulated** road, lot and individual trail evidence, the existing moderate coastal choice stays Southern Headland with 120 minutes of daylight, changes to Manito Miikana at 85 minutes, then Beach Trail if Manito is closed. Each includes 20 minutes back within daylight and a 120-minute budget. Keep unverified itineraries browseable and never sum separate openings. No actual park entry schedule was established.
- **Skiing.** [Nub’s Nob conditions](https://www.nubsnob.com/conditions-tables/) as `nubs-nob.html` and [Caberfae report](https://caberfaepeaks.com/snow-report/) as `caberfae-peaks.html`. Use the actual dated lift counts plus explicit named chairs, their status and the matching hours. The December 20 Green and Purple schedule allowed a simulated two-hour block at 2:30 pm Eastern, one minute short at 2:31. The resort had delayed night skiing. A future holiday announcement at Caberfae cannot override zero lifts on the report date. No last-chair guarantee, inventory or night estimate.
- The simulated trip clock and retrieval times are separate from the actual dates and published operations. The one-hour retrieval limit for lift and simulated road evidence is a pilot assumption. Ski return driving must fit the personal deadline. The on-snow activity must also fit daylight and posted hours. The park margin stays inside every constraint. No source can replace a missing required input. The catalog's open-ski-data is terrain inventory only.
- **Resume.** Confirm the exact PR and main checks. Next, collect an additional dated lift bulletin with changed hours or a hold and compare it before considering any public ski change. Require independent evidence for actual park road access before offering park drive-in times. Keep an incomplete source unknown, verify rendered recovery and add impact-map bindings before changing either visitor path. Keep Michigan Trout Report separate.

## Baseline and known gaps

The table below records the original findings. At central revision `e08e65af54f70ede9e6c711487565e8ef55a3232`, 16 replay contracts cover selected functions and 35 declared page bindings. The inventory that motivated this work combined 289 destinations from the registry, tools directory, national listings and guides. It included 259 inspected HTML sources across 22 repositories. These figures describe the December 19 design survey, not automated coverage. This repository runs only its own fixtures. Operator status, live accuracy, performance and adoption remain unverified by the replay.

On December 19, offline Chromium at 390 and 1280 px reproduced the Huron 120% result and the Powell five-of-five launch headline with simulated inputs. Both clients hid the result on an injected HTTP 502 and restored it on a successful retry. The river retry used 15-minute data and showed 38%. The browser check was a baseline exercise. The automated test covers the river API success, outage and recovery sequence.

| Decision | Synthetic observation | Required before reuse |
| --- | --- | --- |
| Alert availability | Failed request and malformed success both resemble verified empty results. | Carry unavailable through the caller and client, distinguish confirmed empty and verify recovery with a warning. |
| Observation age | A timestamp 30 minutes in the future reads as zero minutes old. | Reject unverified time and preserve valid offsets. |
| River identity and trend | Unknown ID selected another river in the engine. At 15, 30 and 60 minute cadence, the same rise returned 38%, 120% and 120%. A short history also reported a six-hour change. | Verify the exact station. Compare by elapsed time. The test-only reference yields 38% at each cadence and withholds a missing anchor. Test the full response and UI before enabling. |
| Lake Powell launch | A five-hour-old level produces overall caution with five OPEN rows. | Carry stale status into each affected claim. Join an official notice only to the right ramp and vessel class. |
| Driving costs | Equivalent round trips differ by one cent on one input and agree on another. | Agree on leg vs trip inputs, rounding stage and displayed total before sharing arithmetic. |

### Resolution of the original nine cases · 2026-12-19

All 34 original comparisons pass locally with their original expected answers. The nine former exceptions are removed. The mock USGS response now carries the selected station ID. A regression in any of these cases fails routine verification. Keep the cases and run `node tests/platform/replay.cjs --strict` before reuse. See [adversarial tests](../tests/fieldstate-evidence.test.js) for the failure and recovery cases.

- River, beach driving and wildfire report `alertStatus` as `none`, `active` or `unavailable`. The legacy `alerts` array alone cannot prove that a check succeeded. None means no matching NWS event at that point on that check. Failed checks remove favorable recommendations while retaining stronger restrictions. Tidepool and shellfish use the same gateway without an alert lookup.
- River and reservoir observations must match the requested station and parameter. Age requires a valid offset and cannot be negative. A river percentage requires a positive reading exactly six elapsed hours before the latest valid observation. A missing or conflicting anchor yields no percentage. An invalid river ID cannot substitute another site.
- An unverified or over-four-hour-old level withholds all launch estimates in the verdict column. Numeric depths are historical context. The model never establishes an operator opening.
- Round the fuel bill once, after applying fuel price to total mileage and efficiency. Rounded gallons are display only. Compare tolls for the same number of legs.

Offline Chromium at 390 and 1280 px covered the six FieldState clients and both calculators, including simulated alert loss and recovery and the stale Powell table. This describes controlled tests. Live provider coverage remains a separate release check.

**Pilot order.** Verify Powell model versus operator status and Huron versus the separately owned national river adapter before either is reused. Check blank discharge versus zero and future timestamps in that owning repository. A later park itinerary can intersect a predicted event, a current road restriction and a return deadline. These are separate candidate changes. No cross-repository rollout is implied.
