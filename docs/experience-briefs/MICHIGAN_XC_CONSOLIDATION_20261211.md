# Michigan XC consolidation — main-domain search surface

## Architecture

The main-domain page lives in izworskic/chrisizworski-com and is a static HTML/CSS page under public/michigan-cross-country-skiing/. The deeper xcski product is a separate repository, izworskic/xcski, deployed at xcski.chrisizworski.com. xcski owns the Leaflet/OpenStreetMap map, all 61 Michigan trail records, regional and trail pages, Open-Meteo modeled snow/weather, and the deterministic weekend verdict desk.

The main-domain page retains its exact query-first title and H1, canonical URL, Person entity and eight-trail shortlist. It is deliberately a thin search-facing decision summary and funnel. All eight entries route to a matching xcski trail page or, for Blueberry Ridge, its Central Upper Peninsula region page because that named system is not a distinct trail record in xcski. The main page no longer contains duplicated trail detail, filters, or a second verdict engine.

## Visitor task and baseline

The visitor arrives from a search query for Michigan cross-country skiing and wants a credible starting point, a quick read on evidence, and a path to the full trail map. The baseline page contained an interactive GO/CAUTION/NO-GO manual planner plus eight detailed cards. That duplicated a thin subset of the 61-trail xcski product and made two domains appear to own the same decision.

## Concepts considered

1. **Search summary and funnel (selected).** Exact title/H1, a concise CAUTION summary, separate observed-snow and modeled-forecast evidence cards, and eight short named routes to xcski.
2. **Single-link landing page (rejected).** Keep only the title and one xcski link. It removes duplicate detail but provides too little practical discovery and no named entry points.
3. **Embedded xcski map (rejected).** Embed the full map and verdict desk on the main domain. This couples two deployments, repeats interaction, and weakens the single-owner architecture.

## Evidence boundaries

- The summary remains CAUTION because the main page has no current Michigan grooming feed. It does not claim that trails are open or closed.
- Observed snowfall links to the dated Michigan Snow Totals / NWS evidence surface.
- Weekend weather/snow is explicitly modeled Open-Meteo data and is accessed in xcski.
- Nordic Pulse remains link-only for Michigan; no public provider data is scraped or redistributed.
- The shortlist is not a ranking and contains no live condition claims.

## Entity and search rules

- Keep the exact title/H1: Michigan Cross-Country Skiing: Trails & Live Conditions.
- Keep canonical URL https://chrisizworski.com/michigan-cross-country-skiing/.
- Keep Person @id https://chrisizworski.com/#person and visible linked Built by Chris Izworski attribution.
- Keep the page in sitemap-winter.xml with lastmod 2026-12-11, which matches the actual page update.
- The ItemList schema routes all eight names into xcski rather than back to duplicate official-detail cards on the main domain.

## Technology fit

Use static HTML and scoped CSS already served by the main domain. No new JavaScript, API, map embedding, paid data source, or runtime dependency is required. This reduces failure modes and leaves the map and trail data in their owning product.

## Vercel boundary

The xcski historical Vercel project remains inaccessible through the connected Vercel project API. No replacement project, production-domain move, or deployment-ownership change is authorized or performed. The xcski PR must supply its exact preview through GitHub checks/deployments/comments; if unavailable, both cross-repository PRs remain open and neither is merged.
