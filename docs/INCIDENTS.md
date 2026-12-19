# Production checks and incidents

## December 19, 2026 — Huron River and Lake Powell

During the [#2440](https://github.com/izworskic/chrisizworski-com/pull/2440) production check at 8:07 a.m. Eastern, two requests for [Huron River](https://chrisizworski.com/river-tubing-float-conditions/?river=huron-mi) returned HTTP 502. The page hid the previous result but printed a JSON parser error. The Au Sable River loaded. At 8:12 a.m. the same Huron endpoint recovered without a deployment. Its station, discharge and six-hour change matched a replay of [USGS data for station 04174500](https://waterservices.usgs.gov/nwis/iv/?format=json&sites=04174500&parameterCd=00060,00065,00010&period=PT12H). The cause of the transient 502 remains unconfirmed.

On [Lake Powell](https://chrisizworski.com/boat-ramp-water-level-usability/?lake=lake-powell), a fresh level of 3,541.7 ft put two ramps above the modeled threshold for the 2.5 ft selection. The caution headline called those ramps open. The table described depth. Existing stale-level tests did not exercise this mixed-depth case.

The follow-up keeps the existing sources and decision thresholds. Failed requests must hide prior readings, avoid caching failure responses and allow a manual retry at the selected location. Missing readings cannot establish a missing sensor. Ramp depth cannot establish access, and an above-pool estimate cannot establish a flood watch. Legacy OPEN and CLOSED codes describe the modeled depth only.

Regression checks cover mixed-depth, low-margin, dry, high-water and stale results. Browser checks at 390 and 1280 px cover both HTML and JSON errors, keyboard retry, active warnings on recovery and missing alerts. After release, verify both links again, including the selected boat class and access wording. If recovery controls regress, revert only this follow-up through a reviewed PR. Retain the nine original fixes.
