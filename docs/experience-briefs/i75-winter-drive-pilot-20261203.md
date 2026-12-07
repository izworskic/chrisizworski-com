# I-75 Bay City to Mackinac Bridge winter drive pilot

Date: 2026-12-03. Canonical owner: `/michigan-winter-weekends/`; anchor `#i75-winter-drive`. No new canonical, title, description, author, ad changes, runtime function, API key, cost tier, or scheduled job. Review status: candidate, not production verified.

## Visitor task and market benchmark

A traveler on the existing winter guide wants to know what to verify on the northbound route before leaving. The prior page sends the visitor to generic Mi Drive in its final section, without sorting up-route weather coverage or separating bridge vehicle restrictions. Visits without JS retain official source links.

| Market reference reviewed | Strong at | Our distinct pilot |
| --- | --- | --- |
| [MDOT Mi Drive](https://www.michigan.gov/mdot/about/mi-drive-disclaimer) | Official cameras, incidents, closures, and active-plow map | Keep Mi Drive as road authority; show four route-ordered map handoffs and the distinct weather/bridge questions. Do not copy or infer road status. |
| [906 Travel Dashboard](https://906dashboard.com/) / [Up North Dashboard](https://upnorthdashboard.com/) | Broad regional starting point and camera/weather discovery | One short existing guide task from origin to crossing rather than a regional dashboard to sift. |
| [Drive Weather](https://driveweatherapp.com/) | Flexible route/time forecasting | Fixed route only, with county/zone-matched issued government alerts, explicit unknowns, and the authority's vehicle-specific report as a separate decision. No general route/weather tool clone. |

## Evidence and limits

- [NWS API](https://www.weather.gov/documentation/services-web-API): one user-initiated active-area request (`area=MI`). Read official forecast-zone and county UGC from the records; this is area coverage, not exact road geometry. Confirmed zone names with [NWS zone catalogue](https://api.weather.gov/zones?area=MI&type=forecast) and county assignments through the NWS points endpoint near Bay City, Standish, West Branch, Roscommon, Grayling, Gaylord, Indian River and Mackinaw City. Some alert classes, route geometry and adverse conditions will not be represented. Issue time is the NWS bulletin's time; the local check time is distinct. No inferred pavement state, departure recommendation or safe-route verdict.
- [MDOT Mi Drive](https://mdotjboss.state.mi.us/MiDrive/map) remains an explicit road-evidence handoff rather than a false “clear roads” result. Map links use four reference windows; availability, viewing angle and completeness are MDOT's, not certified here.
- [Mackinac Bridge Authority](https://www.mackinacbridge.org/fares-traffic/conditions/) remains authoritative. Reuse the existing first-party read-only Mackinac API's official status and source issue wording only; ignore winds and forecasts when evaluating bridge restrictions. Reject a missing, stale or unknown result; official link remains. The sampled production response returned its official status unavailable, so a live positive bridge result is not certified. No polling; the visitor initiates the two independent reads. The panel expires at the earliest shown NWS bulletin cutoff, the bridge snapshot’s original five-minute deadline, or the local five-minute check cap, whichever comes first.
- Accessibility: direct text headings and links, no map prerequisite, keyboard focus, live status, no scripted focus transfer, single-column reading order on narrow screens. User's location, inputs and exact travel details are not collected.

## Experience and Commercial Intelligence benchmark

| Scenario | Previous behavior | Candidate acceptance target |
| --- | --- | --- |
| Find a route check starting at the intro | No top shortcut; generic road link near footer | One in-page activation to four ordered sections and one distinct bridge block at phone and desktop widths |
| Winter bulletin specific to one segment | Leave guide and reconcile several source views | Match only verified county/forecast-zone codes; show official issue and bulletin wrap time in ET, not a road diagnosis |
| Mixed failures, unrelated/synthetic test alerts or stale bridge report | External sources only | Verified source can succeed independently; never call an unknown/stale source clear; official links always available |
| Keyboard and disabled JavaScript | Generic road map link | Four focused MDOT links plus direct NWS and Authority handoffs remain in HTML |
| Evidence beyond this pilot | General winter tips | No statewide rollout, predicted drive time, estimated road state or new indexed doorway pages |

Measure post-release manual checks, full/partial reports and the existing bridge tool handoff at the fixed pilot placement. Only fixed event tags are sent; do not infer visitors, trips, or revenue from activations. Compare the canonical guide’s mobile organic impressions, clicks and CTR over matched finalized seasonal periods, account for storms and ranking mix, and evaluate incremental engagement without rewriting the title or canonical. The portfolio revenue objective stays in the Growth OS evaluation, but earnings and RPM impact are NOT MEASURED for the pilot. Do not expand from one corridor until operational reliability and actual visitor use are demonstrated.

Release via Product/Production Engineering OS: exact-head tests and independent review, browser replay on 390 px and desktop, authoritative link/runtime checks, owner merge approval, and public replay. Preserve all 12 existing itineraries, existing ads, published creator identity, existing search indexing, and the route's seasonal content.

### Candidate replay receipt

Six focused Node tests pass. Chromium at 390 px and 1280 px passed keyboard entry from the hero, source-specific corridor/bridge states, one request per provider per manual check, and stale bridge/API outage failure states, using synthetic response fixtures. Cached bridge and short-lived NWS deadline scenarios also remove both displayed reports on time without a refresh request. Horizontal fit and expected responsive columns passed; screenshots at both widths were inspected. No-JavaScript replay retained all four official map links and separate bridge handoff. Public NWS source returned a CORS-enabled response and parsed all four scopes; this is a source-read receipt, not a claim of forecast accuracy or safe travel. The existing bridge page returned HTTP 200 but the production endpoint returned the official report unavailable. Automated direct probes of the agency map and bridge links returned HTTP 403 from this environment, so their interactive navigation is not certified. Do not weaken gates or work around provider restrictions. Full repository CI, deployment, independent review, and commercial measurement remain separate.

Reproduce from checkout with Playwright Chromium available: `node --test tests/michigan-i75-winter-drive.test.js` and `node scripts/verify-i75-winter-drive-browser.cjs`. An already installed local Chromium may be selected with `PILOT_CHROMIUM`. No package was added to this repo for the benchmark.
