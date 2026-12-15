# Adding a Michigan fishing water

Edit `scripts/ice/waters.json` once. The generator supplies the local API, chooser, map controls, comparison and winter trip catalog. A profile with `page` set to null opens through the existing chooser. This is the lightest way to add coverage. Reuse an existing regional page when appropriate. The regional cold board remains a separate six-station comparison.

1. Use a stable slug and a town in `public/assets/michigan-places.json`. The town anchors nearby activities. The separate decimal `lat` and `lon` set the NWS forecast point. Choose two other profiles as initial comparisons.
2. Verify the airport ID and label against NWS. Check a full week of ACIS daily highs and lows. If a different climate station has better local coverage, set `climate` and `climateName` as a pair. Check station dates. Never join different stations to fill individual missing days.
3. Only set `buoy` and `station` when the existing NOAA station feed supplies wind. Describe the station's exposure and distance from the area in `detail`. Airport wind is labeled on land.
4. For inland water, use a null lake and the county slug for Michigan DNR lake maps. Omit the chart box and sectors. Weather cannot establish ice cover, thickness or access.
5. For a mapped water, use a supported basin, a west/south/east/north box and two named groups of longitude/latitude pairs. Before adding points, check them against a shoreline that includes islands. The initial 36 points were checked against the full-resolution GSHHS polygons distributed with basemap-data-hires 2.0.0, using lake polygons minus islands. Each had more than 1 km of approximate clearance in that dataset. Treat this as a geographic check only. The operational USNIC chart can omit a mapped point. Verify both sectors with a dated live chart and preserve unmatched samples. Never place samples to favor a particular ice class.
6. Regenerate, run the focused tests and review the phone and desktop flows. Update count assertions to match intentional coverage changes. Changing a point or its order automatically changes the saved-trip sample fingerprint.

```sh
python3 scripts/ice/gen_site.py
node scripts/winter-trip-catalog.mjs --write-winter-catalog
node --test tests/michigan-ice-*.test.js tests/winter-trip.test.js tests/seasonal-field-desk.test.js
```

The ice browser workflow exercises the generated pages, including offline sources, link routing, stale evidence and the map. Verify the local report with JavaScript enabled and check static navigation with it disabled. On production, inspect both `/api/ice-now?region=SLUG` and `/api/ice?view=bay&region=SLUG`. Compare station identity, dates, valid chart counts, wind source and the next 24 hours. Preserve unknowns independently. A missing chart is never evidence of open water.
