# Great Lakes–St. Lawrence AIS coverage intelligence

Owner direction 2026-12-06. Production Engineering OS intake: shared source intelligence, bounded research/implementation; no new production provider, cron, credentials, paid service or display authorization. Experience OS applies to later visitor surfaces; Sentinel owns operational monitoring after acceptance. Commercial Intelligence measures private outcomes separately.

## Scope and hypothesis
Compare existing authorized lake-wide observations with focused geographic queries, using the same provider, paired timestamps and identity/freshness rules. Existing lake-wide query ends at longitude -76 and its actual component boxes are narrower than the enclosing rectangle; it cannot establish St. Lawrence coverage. Do not interpret missing coverage as absence of traffic. Focused provider access and commercial display scope must be verified separately before publishing or querying outside existing authorization.

## Diagnostic regions (research bounding boxes, not navigation geometry)
Lake Superior, St Marys River, Lake Michigan, Straits of Mackinac, Lake Huron, St Clair–Detroit corridor, Lake Erie, Niagara/Welland, Lake Ontario, upper St Lawrence, Montreal corridor, lower St Lawrence, estuary and Gulf. Boxes overlap intentionally; deduplicate by MMSI and observation timestamp. Exact port references require independent geographic verification. No claim of coverage for any region until measured.

## Acceptance
Paired observations within 60 seconds; source attribution, position <=30 min, motion <=15 min, exact MMSI and conflict rejection; compare within identical spatial intersection, not whole-feed totals. Distinguish HTTP failure, authorization unknown, valid empty, regional-only observation, focused-only observation, and corroborated local observation. Record request/observation times, source counts and identity differences; do not publish raw provider records beyond existing rights. Repeated independent dated samples and external port-call evidence required before reception reliability claims. No ETA, route, berth or loading inference. Bound experiment request budget; no automatic recurring requests. Existing API behavior unchanged. Independent review and tests before release; Sentinel integration separate, no new production requests until approved.
