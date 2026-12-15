# M-02 — Thunder Bay expansion evidence, 2026-12-14

Decision: **promising candidate, not yet qualified for a new live tool.** Highest-ranked expansion candidate. No new API, display, polling or production route.

## A distinct visitor task
Which commercial ship is reported in or approaching Thunder Bay, and which public shore area should I visit? This is a port-specific grain-terminal and approach question rather than a general Lake Superior position map or a ship named Thunder Bay. The existing registry contains no Thunder Bay-specific tool string match; the broad tracker and winter layup tool already cover adjacent intent. Preserve their canonicals and link rather than duplicate. Candidate URL for future intake: /thunder-bay-freighter-watch/ (not published).

## Evidence ledger
- [Port Authority annual cargo statistics](https://www.portofthunderbay.ca/administration/cargo-statistics/): 2025 reported 488 vessels and 10,755,979 tonnes, of which 8,971,918 tonnes were grain (83.4%). Navigation opened March 21 and closed January 15, 2026. This establishes real traffic and a historical seasonal pattern, not demand or a guarantee of future operation.
- [Port directory](https://www.portofthunderbay.ca/facilities/port-directory/): multiple grain terminals, including Richardson Current River and G3 at Mission River; do not infer a vessel's berth or cargo from its destination. Directory includes a closed elevator, so distinguish working and historic facilities.
- [City parks](https://www.thunderbay.ca/recreation/parks-campgrounds-and-conservation-areas/city-parks/): Prince Arthur's Landing and Lorne Allard Fisherman's Park are public recreation locations. [Great Lakes Now, May 21 2025](https://www.greatlakesnow.org/2025/05/21/thunder-bay-bringing-its-great-lake-shoreline-back/) documents an observation platform by a grain elevator at Fisherman's Park. Offer the park as a candidate public viewing reference, not unrestricted access or a guaranteed view of every berth. Confirm exact platform location, winter access and lines of sight before publishing a berth-specific recommendation.
- [Port Authority vessels page](https://www.portofthunderbay.ca/vessels/) offers marine traffic information. Link out only; no rights to extract, rehost or embed the underlying feed established.
- [Existing site tracker](https://chrisizworski.com/great-lakes-freighter-tracking/), retrieved Dec 14: one attributed AISstream position at approximately 48.39 N / 89.21 W reporting Thunder Bay as destination at 15:06 UTC, plus multiple distinct destination-coded reports (including CATHU and CA THU) at 15:24–15:29 UTC. This is one indexed snapshot of the already published tracker, not a new authenticated provider request or a contemporaneous coverage claim. No raw rows archived; no confirmed berth, loading, cargo, arrival or reliability. The report at the harbor is positive local reception evidence for that snapshot only, stronger than a destination string alone.

## Qualification state
| Field | Result |
|---|---|
| Season | Historical annual port record |
| Intent | Distinct local decision; registry check |
| Viewpoint | Public park evidence, exact berth visibility still conditional |
| Demand | Unknown; competing search results establish intent, not volume or conversion |
| Coverage | One positive local lead, not reliable reception |
| Rights | Unknown for new Thunder Bay-specific display; current ship-watch policy enumerates other locations |

Do not mark qualified until demand, authorization and repeated local coverage are evidenced. Never infer new entitlement from a public map.

## Proposed first release, after qualification
Reuse existing approved position/destination adapter and specialist view; classify reported positions in reviewed harbor geometry separately from distant destination matches. Normalize exact THUNDER BAY / CATHU / CA THU aliases, not ship names. Show source and timestamp, distinguish missing/stale reports from no ships, public park map link, no ETA or occupancy claim. Historical seasonal context remains useful during outages. No new polling or provider unless separately justified and approved. A later prospective arrival study can validate the passage contract with matched observations; no extrapolated ETA in first release.

## Next action
Recover existing authorized regional reception receipts or seek a bounded permitted comparison within actual footprint; independently establish display scope and private query evidence. Existing policy data/ship-watch-ais-display-policy.json does not enumerate Thunder Bay. Preserve this candidate while continuing other eligible program work. No portfolio score increase for research alone.

## Individual depth: grain shipping calendar and waterfront, 2026-12-14
Prior candidate note above is historical: the route has since shipped under owner authorization; independent provider entitlement and repeated reception remain unverified. Experience OS 2.1 / Product Engineering OS / AIS OS / change-intake, individual M-10 port depth. Use actual annual published port statistics (https://www.portofthunderbay.ca/administration/cargo-statistics/) for ten completed seasons 2016–2025: opening, first international ship, January closing, visits, total and grain tonnes. Calendar-date comparison counts past published seasons inclusive; not a probability, live closure or prediction. Year selection exposes grain share and vessel visits; independent from AIS. Added distance-ordered exact destination reports from existing endpoint only (geometric centre of broad port box, not navigation or ETA), keyboard selection retention, unavailable vs empty distinction, third public viewing option at Mission Island Marsh, and Current/Mission River grain-terminal context from official directory. No new provider, calls, paid service, monitoring, source scraper or storage. Browser scenarios for historical date/year selection, destination order and AIS outage, plus focused tests. No actual render, commercial result or creative score claimed yet.

Release remediation: Mission Island Marsh now has a named-place Google Maps fallback alongside official access information; browser regression asserts the link. All ten historical season rows were rechecked against the port’s published table on December 14, 2026. No route or access guarantee.
