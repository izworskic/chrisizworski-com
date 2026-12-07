# Trail Geographic Intelligence: Vasa acceptance standard
Intake G-027 | IMPLEMENT | geospatial-intelligence | PROTECT | 2026-11-30

## Authority records

- DNR Vasa Pathway page: https://www.michigan.gov/recsearch/trails/vasa-pathway
- DNR March 2022 map, inspected visually: https://traversetrails.org/wp-content/uploads/2026/07/Vasa-Pathway-Updated-Map-March-2022-with-Vasa-and-Supply-Rd-Trailhead-Connection-Highlighted.pdf (TART-hosted annotated copy; source map dated March 2022.)
- TART: https://traversetrails.org/trails/vasa-pathway/
- DNR public line layers: https://gisagoegle.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer (5 skiing, 6 snowshoe, 3 biking). Native CRS EPSG:3078; request EPSG:4326 and check returned spatial reference. Fields include OBJECTID, TrailNamePrimary, activity-specific name, SegmentLengthMiles, TrailNetwork, OpenClosedStatusNonmotor, TrailGrooming. Static grooming policy or closure field is not an observation.

## Reference route identities (not GIS-derived)

| Named route | Published distance or label | Geographic state |
|---|---|---|
| Meadows | 3K; map lists 1.8 mi | Reference only |
| Headwaters | 5K | Reference only |
| 10K | 10K | Reference only |
| 25K | 25K; named alternatives The Wall and Jack Pine Valley | Reference only |
| Orange snowshoe | 1.5 mi | Reference only |
| Green/Yellow snowshoe | 0.6 mi | Reference only |
| Red snowshoe | 0.25 mi | Reference only |
| Stacked snowshoe system | approximately 2.5 mi | Reference only; not additive |
| Winter Sports Singletrack | DNR/TART 15K; NMMBA approximately 25 miles of groomed network | Scope conflict; no named loop accepted |

The Nordic map includes numbered junctions 1–18, shared stems, parallel alternatives, connectors and a distinct Meadows loop. Its rounded segment distances are not independent GIS measurements. Do not sum all segments carrying a loop label. A route must identify the intended sequence, direction, stem traversals and choice of parallel alternatives.

## Promotion gates

1. Authority, data rights, acquisition UTC, source revision, layer and immutable source receipt recorded. Confirm count and record completeness, no truncation. Validate feature IDs, geometry type, bounds, CRS, coordinate order, finite points and path lengths. Store raw responses and independently computed geodesic lengths.
2. Reconcile each named loop to explicit ordered layer/object ID/path-part sequence and authoritative junction or blaze identity. Deduplicate coincident cross-layer records; do not count duplicate shared segments as unique trail mileage. Do not invent connectors, snap across roads or bridge barriers. Use the published route map as a separate check, not as proof a GIS feature exists.
3. Verify closed-loop continuity including shared approach legs and alternatives. Endpoint gap tolerance proposed maximum 10 m, with any smaller tolerance still subject to junction/road/barrier evidence. No automatic snapping across a gap. Independent computed distance compared to the published length; proposed discrepancy threshold greater of 0.1 mi or 5% flags a manual review, not automatic acceptance. For rounded labels only, preserve nominal label and document the measured length separately. If a route is a network or out-and-back use that topology instead of forcing closure.
4. Independently reconcile arrival coordinates to the official named lot and its public access road, actual driveway geometry and legal use. Mapped point is not a driveway or verified current parking. Bartlett 44.7508115,-85.4941096; Supply 44.7013359,-85.4835056; neither is a weather reference replacement.
5. Require activity and segment-specific permissions, seasonal closures, posted restrictions and manager verification. Only a dated manager observation with explicit trail scope may establish observed grooming; retain observation time separate from fetch/publication time, expire according to a declared source contract. No positive assertion from a stale or missing observation.
6. Only after 1–3 pass may a named trail line be rendered as source-mapped route reference, with date and disclaimer; navigation readiness additionally requires 4–5. Test actual CARTO tile decode, source marker/line identity, touch/keyboard focus, empty state and degraded basemap behavior at phone and desktop widths.
7. Independent exact-head review and production replay before ledger integration. Mark every unresolved facet separately; do not inflate portfolio coverage.

## Current disposition

Reference map and source schema confirmed. Actual GIS candidate retrieval succeeded; see immutable receipt and reconciliation below. No line is promoted by this document or the probe. Current grooming, driveway coordinates, full route membership, winter road condition and physical access remain unverified. Do not expand to other systems until the Vasa evidence is reconciled or a specific source limitation is documented.

## Actual retrieval and preliminary reconciliation

- Receipt: [research job 142308829767](https://github.com/izworskic/chrisizworski-com/actions/runs/46549489861/job/142308829767), checked 2026-12-01 00:58 UTC (Nov 30 Detroit-local), artifact 15441255419, ZIP SHA-256 `6b3d9372617a7058714bbfe31a0e6bb6844f7f4512d6ed3e188f4a55f4530198`. Raw geometry examined from the downloaded ZIP; Actions retention is 14 days. The IDs and measured results below preserve a compact durable record, not a permanent copy of the complete geometry.
- Layer 5: 42 single-path skiing features, all named Vasa Pathway in both primary and activity name; source segment sum 20.440243 mi; independently calculated per-segment geodesic sum (rounded to 0.001 mi) 20.424 mi. Layer 3: 66 biking features, source sum 35.153793 mi, rounded geodesic sum 35.129 mi. All 42 skiing object IDs also occur in biking with identical coordinate arrays. These are inventory sums for the bounded name query, not complete routes, total statewide trails or current groomed miles. Layer 6: count 0 for name-and-envelope query only; investigate spatial-only and operator snowshoe map before deciding coverage. No positive grooming or current access observation inferred from static attributes (TrailNetwork -1; TrailGrooming -1 or 103).

### Preliminary candidate traces from actual source coordinates

Signed object IDs below refer to layer 5, one path each; negative means reverse the original coordinate order. Length uses consecutive WGS84 vertices and spherical geodesic (radius 6371008.8 m, 1609.344 m/mi); distances include each repeated stem traversal. Endpoint gaps use the same distance formula, including last-to-first. No gap is filled with an invented connector. These manual map-to-topology hypotheses require an independent alignment review and manager/source confirmation before publishing a named line.

| Candidate | Signed object ID sequence | Measured miles | Maximum gap | Disposition |
|---|---|---:|---:|---|
| Meadows with approach stem | 7943, 7942, 7887, -7942, -7943 | 1.863273 | 0 m | Matches approximate 1.8-mi map length within proposed tolerance; start is 68.3 m from mapped Bartlett point, not a certified parking-to-parking circuit. Alternate origin at the main junction omits 7943 in both directions (1.747 mi); resolve correct start definition. |
| Headwaters 5K | 7888, 7891, 7890, 7889, -7888 | 3.319443 | 0 m | Plausible correspondence to numbered map 1-2-3-18-2-1; map rounded sum about 3.3 mi, nominal 5K is shorter. Start 95.4 m from Bartlett point. |
| 10K | 7888, 7891, 18900, 7894, -4575, -3482, -18897, -7893, 7892, -7890, -7891, -7888 | 6.656313 | 0 m | Plausible 1-2-3-4-5-7-15-16-17-18-3-2-1; exceeds nominal 10K by over 5%; reconcile rounded map segments/approach before promotion. |
| 25K candidate | 7888, 7891, 18900, 7894, 4576, -18891, -18892, -19536, -7944, 7895, 7931, 7930, 5459, 4580, 7937, -7938, -4578, -14521, -4581, -14528, -18898, -18906, -3483, -18909, -18907, -18895, -7893, 7892, -7890, -7891, -7888 | 14.188329 | 13.56 m | FAIL continuity; 7931→7930 gap 1.04 m and 7937→-7938 gap 13.56 m. Replacing -18892 with 18893 yields 14.170367 mi; alternative identity not yet confirmed. Both shorter than nominal 25K; Jack Pine Valley and other choices need explicit reconciliation. |

Acceptance: Meadows is first candidate for independent geometry-to-map and approach validation. None of the four has certified navigation readiness. Keep snowshoe lines and WSS network unresolved; do not extrapolate skiing geometry. Do not expand the geographic footprint until remaining discrepancies are explained.

## Meadows 3K focused acceptance (2026-11-30)

The DNR March 2022 map explicitly labels the Meadows orange Nordic circuit as easy, 3 km / 1.8 mi. The map shows a northward stem from the Bartlett trailhead to a loop farther north, consistent in shape and direction with the three layer-5 source features below. The map also shows another parking symbol near Bunker Hill Road; do not use it as a verified winter arrival point. This is corroboration of a candidate alignment, not proof of the precise on-ground signed start.

| Feature | WGS84 start (lat, lon) | WGS84 end (lat, lon) | Ellipsoidal miles |
|---|---|---|---:|
| 7943 | 44.75037226, -85.49350520 | 44.75101591, -85.49293678 | 0.058038 |
| 7942 | 44.75101591, -85.49293678 | 44.75518417, -85.49051104 | 0.336367 |
| 7887 | 44.75518417, -85.49051104 | 44.75518417, -85.49051104 | 1.075503 |

Independent local computation using WGS84 ellipsoidal geodesics (pyproj Geod) on the actual downloaded source vertices gives 1.864314 mi with 7943 traversed both ways, or 1.748238 mi from the 7942/7888 junction. Both are within the proposed 0.1 mi threshold of the published rounded 1.8 mi; distance alone cannot choose the correct start. All inter-segment and closure gaps are zero. The 7943 start is 68.36 m straight-line from the mapped Bartlett point, the junction is 95.61 m away. Even the closest vertex anywhere in the retrieved ski inventory is 54.66 m from the lot point (7943). These are point-to-point distances, not legal walking connectors or parking distances. The 2022 map does not specify coordinates for the signed start, and the data have no named-loop ID. Do not add the straight-line gap to either measured circuit. Keep candidate lines out of public navigation.

A second complete extraction reproduced all original traces, overlap and zero-name-match snowshoe result in [job 142311060026](https://github.com/izworskic/chrisizworski-com/actions/runs/46550148482/job/142311060026). The bounded spatial-only snowshoe query (44.73–44.77 N, 85.515–85.47 W) also returned zero features. This is a confirmed coverage gap in that layer/query, not an absence of real snowshoe trails.

### Current Bartlett approach: evidence conflict and change risk

- DNR (https://www.michigan.gov/recsearch/trails/vasa-pathway) and TART (https://traversetrails.org/trails/vasa-pathway/) identify 4450 Bartlett Road. County facility record (https://www.gtcountymi.gov/facilities/facility/details/VASA-Pathway-10) identifies 4444 Bartlett Road. All three describe US-31 to Bunker Hill Road, then right onto Bartlett and left into the trailhead lot. Treat the addresses as conflicting source labels, not two proven entrances.
- County current-project listing (https://www.gtcountymi.gov/2572/Park-Improvement-Projects) schedules parking and trail-access improvements for fall 2026. Its master-plan history mentions connector rerouting. September 29, 2025 final concept (https://www.gtcountymi.gov/DocumentCenter/View/21654/2023-VASA-Trailhead-Improvement-Vision-PKG) describes a proposed entrance drive, not an as-built survey. TART (https://traversetrails.org/projects/trailblazing-tomorrow/) lists construction during 2026–27. No completion, current driveway, lot plowing or revised trail-start coordinates verified. The historical point is retained as a mapped reference, not an arrival clearance. The candidate guide now warns of this change risk and the address discrepancy.

### Certification decision

PASS: source acquisition and repeatability; feature identity; candidate geometry continuity; discrepancy review against rounded published distance. PARTIAL: visual correspondence to the named Meadows route. NOT VERIFIED: actual signed start, legal parking-to-start connector, as-built driveway, current construction/access, grooming, and live map tile rendering. No route promotion. Request dated confirmation from TART and Grand Traverse County: location of current legal public lot entrance, signed Meadows 3K start (lat/lon or authoritative GPX), whether 7943 is part of the named 3K, current connector after construction, current plowing and latest trail-specific grooming observation. County parks 231-922-4818; TART 231-941-4300. No outreach sent in this session. Navigation remains false until independent evidence resolves these gates.
