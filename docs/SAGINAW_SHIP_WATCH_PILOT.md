# Saginaw River Ship Watch | release evidence

**Intake · IMPLEMENT:** Bay City visitors can test why a vessel report on the lower river does not mean they will see a freighter downtown. No direct main push, deploy, sitemap, or new infrastructure in this slice.

## Design decision

- **Chosen: river replay and a single shore decision.** The first phone screen gives the current evidence limitation and access to current outside passage reports. A north-up river diagram and three real replay choices make it possible to compare a downriver stop with arrivals and departures that reached the park. Desktop uses a split layout; phones put the state and interaction before the map.
- **Rejected: full live map and regional vessel list.** Useful for lake-wide identification, but collapses the important lower-dock distinction and depends on a live source agreement that has not been verified. Compared with the site’s lake-wide tracker and St. Clair Ship Watch, this pilot is about one observation line, not vessel discovery or an arrival schedule.
- **Technology fit:** HTML/CSS for fallback, browser JavaScript and SVG for the compact replay, and the existing Node extraction script for offline analysis. Python/Shapely served geometry research, not production. No Rust, Java, framework, basemap service, Redis, dependency, new API, cron, metered data source, or extra changes to ads or analytics. This is a static page with same-origin JSON.

## Source and model

- [USACE National Waterway Network](https://geospatial.sec.usace.army.mil/server/rest/services/Hosted/National_Waterway_Network_(NWN)/FeatureServer/0), Saginaw River `orig_fid=15578`, sequences 13–25. Linework ordered from bay to upper river and simplified by 0.000025° before export. It illustrates the channel and is not for navigation.
- [USACE Navigation Facilities](https://services7.arcgis.com/n1YM8pTrFmm7L4hs/ArcGIS/rest/services/Docks/FeatureServer/0) for downstream dock reference points. A point is not a berth polygon, operational notice, loading confirmation, public entrance or direction. See [current city park record](https://www.baycitymi.gov/Facilities/Facility/Details/Wenonah-Park-28) and the [wharf survey](https://usace.contentdm.oclc.org/digital/api/collection/p16021coll2/id/3236/download#page=56) for park/wharf evidence.
- [NOAA Marine Cadastre daily AIS, 2025](https://www.fisheries.noaa.gov/inport/item/77594), public-domain derived track excerpts. Algorithm clips to a maximum 240 m offset, accepts positions within 4 minutes for a paired historic crossing, and rejects implausible paired speeds. The gate is the projected wharf cross-section, not a promise of line-of-sight or a minute-precise arrival.
- Replay inputs: 2025-06-15/16, 08-12, and 11-11. Download dates at [NOAA's archive index](https://noaaocm.blob.core.windows.net/ais/csv2/csv2025/index.html), run `node scripts/seaway-noaa-corridor.mjs --bbox 43.48,-83.99,43.66,-83.8 --input ais-YYYY-MM-DD.csv.zst --out YYYY-MM-DD.ndjson` for each input, then `node scripts/build-saginaw-ship-replay.cjs /path/to/ndjson > public/saginaw-river-ship-watch/replays.json`.
- The observed crossings are Algoma Intrepid upstream on August 12 and Algoma Compass downstream on November 11. The American Courage example is a lower-river track only in the displayed window; no specific berth, unload, or unobserved outcome is inferred.
- Additional bounded research on August 20–21 found a downtown path for a tug-coded, 222 m AIS record and lower-only fixes for a cargo-coded record. AIS type and length are not reliable tug-barge coupling or vessel class verification. These points are not reused in live alerts or in a denominator. Four replay source days and that additional comparison are not a season-wide estimate; historical classifier hit-rate, ETA calibration, and live coverage remain **not measured**.

## State and release checklist

- **Normal:** only dated historical replay and external current lookup. **Fetch fails / malformed evidence:** text fallback, park information and outside passage link stay usable. **No JS:** all basic content and links remain visible. **Unknown live status:** no live requests, promises, or model clock. **Small screen:** stacked answer, replay and diagram.
- The observation helper is provider-neutral and is not called with any live feed. A future live release needs documented commercial redistribution permission, proof of local AIS coverage and qualified receiving access, a broader independently sourced replay, explicit validation before making ETA/likely-stop claims, independent exact-head review, production browser replay and Sentinel freshness.
- Pilot ships `noindex,follow`. Do not list in a sitemap until it earns a separate index/release decision; no public real growth metrics recorded. SEO demand and revenue lift are not measured.

Targeted local checks: six Node tests passed; Chromium proof at 360, 390, 768, 1280 and 1440 px verified no horizontal overflow, keyboard selection, three replay states and return, blocked archive fallback, and no-JavaScript official park and passage links. Dated original source track findings were also independently reproduced with a second transect.
