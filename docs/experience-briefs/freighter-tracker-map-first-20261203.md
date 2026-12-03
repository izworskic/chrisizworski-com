# Great Lakes ship tracker: map-first phone entry

Intake (IMPLEMENT, Experience Investment): Bring the current ship map, report status and local watching choices forward on the existing tracker before adding features, while keeping the live-data, author and ads contracts unchanged.

## Visitor decision and options

The tracker answers “Where did ships last report across the lakes?” The Soo Locks desk answers which passages to watch at one lock; Duluth answers the next supported passage and where to watch at a single harbor. They should stay separate. All three public routes responded successfully on Dec 3, 2026. Duluth was recently revised; leave it untouched and measure that release instead of restarting its observation window. Soo and Duluth already have contextual tracker connections.

Two compositions were considered: a corridor-count dashboard over the map, which makes regional comparison possible but makes visitors scroll past the main tool; or the report-state and corridor choices immediately above the map, with the counts below for a second look. Select the latter. Keep the existing search shortcut, ship inspector, local links, sources, no-map fallback and server-rendered report list. The map key describes reported movement, not a forecast or confirmed arrival. With JavaScript off, skip the inoperative map and controls and retain the passage links and timestamped reports or honest no-data message.

## Release and review

The search listing keeps its existing title, author and canonical; the suggested description distinguishes recent ship positions from local passage views. No route, service, feed, data model, dependency, ad placement, or polling change. The tracker loads the existing versioned Leaflet stylesheet and script from the same origin with matching integrity hashes. In the initial browser run the fixture substituted different stylesheet bytes under the CDN hash, so Chrome rejected those styles and tiles covered later controls. The dedicated map now also clips the tile layer inside its own stacking context. A focused mobile style is scoped to the dedicated tracker; Freighter Central shares the stylesheet and must not inherit it. Existing link destinations remain intact.

Require exact-head CI, browser coverage for map and no-map behavior, a real mobile and desktop preview check and independent review before owner-approved merge. After release, verify the public canonical, mobile first action, marker/search/corridor controls, freshness/failure text and passage links. Roll back by reverting this bounded change.

Commercial outcome NOT MEASURED. Compare the canonical's finalized 28-day Search Console window after release to a comparable prior window, checking query mix, device, impressions, ranking and clicks separately. Evaluate existing map-view and passage-link events separately from search arrival; use the existing growth CTA convention for the new map shortcut. Do not publish private values. Hold further treatment of recently updated Duluth until it can be measured.
