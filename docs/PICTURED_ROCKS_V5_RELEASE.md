# Pictured Rocks cruise calendar · December 18, 2026

The [operator calendar](https://picturedrocks.com/fares-schedule/) lists 18 inclusive ranges from May 8 through October 24, 2027. Its 170 days contain 1,416 departure times. The fare table lists $60 for age 13+, $23 for ages 4–12 and $1 for younger children. The schedule recommends 30–45 minutes for arrival. Use 45 minutes as the planning target and 15 minutes for boarding. The [operator FAQ](https://picturedrocks.com/faqs/) establishes Eastern time and explains that trips can change. The schedule page describes a cruise of just over two hours. Do not infer a precise return, a route variant, a ticket, or a cancellation from the clock.

## A waterfall before the cruise · December 19, 2026

Can this group leave Munising, see a waterfall and still walk up to the dock 45 minutes early? A return to town alone misses the last parking search and walk. Put the comparison beside the selected departure and keep its answer in the printed route. The cruise stays the first fixed appointment. Compare one optional outing at a time. Give the party a specific turnaround at the falls lot or a reason to leave the stop out.

- Use the longer Munising guide estimates of 30 minutes at [Wagner](https://www.michigan.gov/recsearch/parks/wagnerfalls) and 80 at [Miners](https://www.nps.gov/places/miners-falls.htm). The tests bind the mapped lots and visit estimates to the reviewed guides. The visitor checks the approach and enters both drives, trailhead parking, and time to park and walk downtown. An empty field gives at most a time budget.
- Keep 10 minutes extra for delays. This is an editorial choice, separate from the operator's arrival guidance. Use the shared daylight calculation and waterfall margins at the lot and dock. Keep Miners drives to June through September per the existing planner. [NPS conditions](https://www.nps.gov/piro/planyourvisit/conditions.htm), the outdoor catalog's `nps-parks` and `nws-weather` cannot confirm future road access, lot capacity or a sailing. Recheck locally. No new feed.
- Test May 8 at 2 PM with synthetic minutes. Ten each way, five to park at Wagner and 15 to park and walk downtown put an 11:50 AM start at the dock at 1 PM. Leave the falls lot by 12:40 PM. Moving the start to 12:25 PM removes the stop while the dock target stays 1:15 PM. Remove a drive or parking value, switch party, cancel, change date, let the clock pass and compare the print view. Recheck all listed departures after a calendar change.

## Refreshing the published calendar

Run `node scripts/check-pictured-rocks-schedule.cjs` before spring and after an operator change. The command compares the published periods, times, fares, dock address and arrival instructions. It can also read a locally saved operator page by path. It makes no bookings and never changes the planner. A blocked request, a changed layout or a mismatch requires checking the source directly. A passing result does not verify seats or operations. Keep the public review date honest.

The picker, itinerary and booking panel all read the same reviewed table in `public/assets/pictured-rocks-v5.js`. Update the table, its date, the static answers, cache versions, structured modification date, sitemap and boundary fixtures together. The clock uses America/Detroit. Earlier same-day times drop out. A different date clears the old selection. No season is extrapolated beyond the published window. Retain the historical October 2026 tests. Check `node --test tests/pictured-rocks*.test.js` with no network dependency.

A future scheduled cruise can be planned during winter. A user-reported cancellation keeps the party and walking preferences but removes the cruise from the timeline, booking panel and map selection. The related waterfall link sends only the chosen day to the existing Munising planner. Parking and the walk to the dock still require separate time. Never equate a return to town with dock arrival. Keep #2426 separate.

The current title keeps the same query and description and advances the planning year to 2027. The noindex lab and public canonical ownership stay in place. Comparable visitor outcomes are unmeasured.

---

## Historical October release

# Pictured Rocks Planner V5 — October 13, 2026

## Product
Canonical: https://picturedrocks.chrisizworski.com/
Publisher: izworskic/chrisizworski-com (the active Vercel project owns the verified subdomain).
Source: public/labs/pictured-rocks-planner/index.html (remains noindex on the lab path); middleware.ts alone promotes root HTML to indexable on the single canonical hostname.
Promise: Choose water, Chapel or land; then turn a date and party into a credible field plan. No false cruise tickets, route times, closure/sea-kayak clearance or second indexed copy.

## What changes from V2/V3
- Retain all six existing causal persona inputs and existing lake map/three zones, NWS/NPS layer, trip shapes, photo/editorial layer, print/save, and operator list.
- Add visit-date and cruise-departure selection with a source-versioned public schedule. Published times are separate from live seat inventory, confirmed reservations, and operator weather decisions.
- Anchor the boat timeline to a chosen published time, including 30–45 minutes for check-in at 100 City Park Drive, Munising. Remaining stops are explicitly flexible rather than fabricated appointments.
- Warn that a late-day sailing leaves little time for other park stops.
- Outside the verified published window, do not offer a purported departure. State the gap and give west-side land alternatives.
- Kayak timelines never claim a departure until a permitted guide and marine forecast are confirmed.
- Contextual ranger notes explain why a stop earned a place; no generic photo carousel.
- Preserve the required authenticated CARTO raster tile URL; retain 256px tiles with OSM fallback and a visible NPS official-map path if both basemaps fail.
- Existing responsive UX and keyboard/labelled map controls remain.

## Source & data truth
- Cruise: https://picturedrocks.com/fares-schedule/ reviewed October 13, 2026. Published 2026 season May 9–October 18. Only October 12–18, 2026 has date-level published slots validated in V5: 10:00, 11:00, 13:00, 14:00, 15:30 (Spray Falls) and 17:15 (Sunset Spray Falls). All are timetable rows only, not bookable seats. 2026 Spray Falls duration ~2 hours; adult $56, child age 4–12 $19, under 4 $1; arrive 30–45 minutes early. Revalidate fares and times for later seasons.
- NPS: https://www.nps.gov/piro/planyourvisit/conditions.htm for access; https://www.nps.gov/piro/planyourvisit/maps.htm for offline map; https://www.nps.gov/piro/planyourvisit/safety.htm and https://www.nps.gov/piro/planyourvisit/kayak-tours.htm for guide eligibility and paddling constraints.
- Live API /api/pictured-rocks-live remains existing NWS/NPS derived feed; never certifies marine conditions or operator sailing.
- Retain prior NPS/source photography and attribution; no fabricated trip photographs or forecasts.

## Value and loss functions
Maximum V5 build target 100: trip constraint safety 25; published operator truth 25; map/navigation 15; interpretation/geography 15; resilience/accessibility/mobile 10; SEO identity 10. Targets are not measured satisfaction, ranking or impressions.
Hard stops:
1. Inventing a boat sailing or treating a published schedule as seat inventory.
2. Offering a purported 2027 boat using a 2026 timetable.
3. Recommending independent recreational kayak/canoe cliff paddling or inferring lake safety from shore weather.
4. Scheduling full-day Chapel plus fixed cruise as one-day itinerary.
5. Exposing an indexed lab copy or competing author/host.
6. Showing blocked map without official NPS fallback.
7. Calling it production before CI and live hostname response checks.

## Acceptance
- Run node --test tests/pictured-rocks-v5.test.js tests/pictured-rocks-planner-v2.test.js tests/pictured-rocks-operators.test.js tests/pictured-rocks-subdomain-cutover.test.js
- Run npm test and npm run verify:all where CI resources allow.
- Mobile widths 360, 390, 768, 1280; keyboard tab on forms and map; personas: Oct 14 1 PM cruise, Oct 14 unselected, Nov 1 cruise, 2027 cruise, guided kayak, dog, mobility, full Chapel, Grand Marais half-day.
- Check canonical host indexability, lab noindex, map tiles, NPS fallback, source links, dates, published price labeling.
- The one-million monthly impressions and 5% CTR remain site goals, not a predicted outcome of this single release. Observe indexed 28-day Search Console and actual engagement after release.
