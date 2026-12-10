# Michigan Snow Day Map: build record (2026-12-10)

Owner request (2026-12-10): push harder toward the $300 a day goal. Play: EXPAND inside the snow day SEASON window, building on the Snow Day Calculator (G-046).

## Why a Michigan page
The site ranks better on Michigan topics than on national ones (private Search Console archive, direction only). Autocomplete (a proxy) for snow day and school closing phrasings is heavily Michigan town-shaped: Grand Rapids, Flint, Zeeland, Holland, Ypsilanti, Macomb, Oakland and Genesee counties, "school closings tomorrow michigan", "west michigan", "northern michigan". One statewide page names 49 towns inside it rather than creating town pages.

## Visitor decision
"Will my kids' school, or schools near me, close tomorrow?" answered for the whole state at a glance, most likely first, each town one tap from its full estimate.

## Concepts considered
1. **Chosen: ranked list by region with a headline answer.** Readable on a phone, every town crawlable as text, one cached request.
2. Leaflet map with colored dots. Rejected for v1: heavier, and the decision is a ranking, not a location question.
3. Town picker only. Rejected: duplicates the calculator.

## Data and cost
One function, `api/snow-day-michigan.js`: one NWS alerts call for Michigan matched to each town's NWS zone, plus 49 gridpoint forecasts at concurrency 8 with a 22-second deadline; about 4 to 5 seconds measured. Cached 15 minutes at the edge (2 minutes if any town is missing), so visitor traffic does not multiply upstream calls. `maxDuration` 30 s.
The snowfall normal table gains the most complete long-record ACIS station near each town (same seasons and missing-day rule), deduplicated; Traverse City, Gaylord, Escanaba and Iron Mountain no longer borrow Marquette's or a distant station's normal.

## Honesty limits
Same rule model as the calculator, not checked against past closings; the page says it is not a closings list and points to districts and local TV closings lists.

## Kill rule
Review at 90 days (2027-03-10) with the calculator. If neither earns impressions in its first full season, fold this page into the calculator.
