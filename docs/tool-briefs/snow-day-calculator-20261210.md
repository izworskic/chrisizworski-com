# Snow Day Calculator: build record (2026-12-10)

Owner request (2026-12-10): build new tools toward the $300 a day AdSense goal while keeping the Chris Izworski name results strong. Play: EXPAND, owner-requested, inside the SEASON window (snow days run December to March, peaking January and February).

## Visitor decision
"Will school be closed tomorrow?" A parent, student or teacher deciding the evening before whether to plan for a normal morning, a delay or a day off.

## Demand evidence (Google autocomplete, a proxy, not Search Console)
Alphabet-expanded seven phrasings on 2026-12-10 (snow day calculator, snow day predictor, will there be a snow day, will school be closed, snow day chances, chance of a snow day, school closings tomorrow): over a thousand distinct suggestions. Demand is town-shaped ("chance of a snow day tomorrow" plus a town), concentrated in Michigan, Ontario, Ohio, New York, Pennsylvania and the Northeast. Per the network rule, towns are named inside the one page as quick links, never as thin city pages.

## Existing answers checked
Long-running snow day calculator sites and a national weather company's calculator own the head term. The distinct offer here: the local closing threshold set from NOAA station snow normals, ice and bus-time wind chill treated as their own signals, active NWS warnings, and every factor shown with the number. Free government data only (NWS and NOAA ACIS); Open-Meteo is not used because its free tier is non-commercial.

## Concepts considered
1. **Chosen: one answer, every reason shown.** Town or ZIP in, one percentage and verdict for the next school morning, the factor list under it. Fastest path to the decision, honest about why.
2. Regional map of snow day odds. Rejected for v1: dozens of forecast calls per view, and the visitor wants their own district.
3. Hour-by-hour storm timeline for the morning. Folded in as the 6 p.m. to 8 a.m. and 5 to 8 a.m. windows rather than a chart.

## Return contract
Trigger: the next storm. Changed answer: the percentage for the next school morning. Saved: the last place, on the device only, so a return visit opens straight to it. Measured: returning visitors to `/snow-day-calculator/` with `return-metrics` after 28 days. No push notifications (owner rule).

## Honesty limits
A transparent rule model, not trained or checked against past closings; the page says so. U.S. only (NWS); Canada is refused with a plain message rather than mis-geocoded. Winter break dates are flagged, not assumed.

## Cost
One new Node function, cached 15 minutes per rounded point at the edge; three upstream calls per cache miss (NWS points and grid, NWS alerts). The snowfall normal table is built offline by `scripts/build-snow-day-climate.mjs` and is not part of the site build.

## Kill rule
Review at 90 days (2027-03-10). If the page has no meaningful impressions or usage in its first full snow season, fold it into Michigan Snow Totals or retire it with redirects.
