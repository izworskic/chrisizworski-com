# Are the Days Getting Longer?: build record (2026-12-11)

Owner request (2026-12-11): come up with new tool ideas and build them toward the AdSense goal while keeping the Chris Izworski name results strong. Play: EXPAND, owner-directed, inside the SEASON window (searches build through December and peak from the solstice through January).

## Visitor decision
"Are the days getting longer yet, and when will it stop being dark at 5?" Someone tired of winter dark, a commuter or a photographer, deciding how long the dark evenings and mornings will last where they live.

## Demand evidence (Google autocomplete, a proxy, not Search Console)
Alphabet-expanded phrasings on 2026-12-11 (are the days getting longer, when do days get longer, days getting longer, first sunset after 5, how much daylight do we gain each day): the largest suggestion set of the eight ideas pulled that day, including UK, Australian and New Zealand variants and "first sunset after 5 pm". Per the network rule, places are quick links inside one page, not thin city pages.

## Existing answers checked
Sunrise table sites answer with tables; news explainers answer once a year without the visitor's place. The distinct offer here: the yes or no answer first, the daylight gained since the shortest day as the headline number, and the dated milestones (earliest sunset, latest sunrise, first 5:30 and 6 p.m. sunsets, 10, 11 and 12 hours of daylight) for the visitor's own place, anywhere in the world.

## Concepts considered
1. **Chosen: one answer and the dates the light comes back.** Opens with an answer for the visitor's time zone with no typing, then the milestones and a year curve.
2. Sunrise and sunset calendar table for the whole year. Rejected: it is what existing sites already do, and it buries the answer.
3. Side-by-side comparison of several cities. Folded in as quick picks, since most visitors want one place.

## Return contract
Trigger: the daily gain grows every day until March. Changed answer: the minutes gained since the solstice. Saved: the last place, on the device only. Measured: returning visitors to `/days-getting-longer/` with `return-metrics` after 28 days. No push notifications (owner rule).

## Honesty limits
NOAA solar equations with the standard flat-horizon definition, checked against the U.S. Naval Observatory within a minute (recorded in the tests). Terrain and buildings are not modeled; the page says so. Typed search is U.S. only through the shared geocoder; other countries use location or quick picks.

## Cost
No new Vercel function. All math runs in the browser; the only network call is the existing shared `/api/national-geocode` when a visitor types a town.

## Kill rule
Review at 90 days (2027-03-11). If the page has no meaningful impressions or usage through its first solstice-to-equinox season, fold it into a broader light and sky page or retire it with a redirect.
