# Michigan ski natural-snow verdict

## Decision being answered

The shared verdict answers one narrow question: does current evidence indicate natural snow on the ground at the approximate resort coordinate? It does not confirm lift operations, grooming, open terrain, ticket availability, snow quality, road conditions or safety.

## Source roles

- NOAA NOHRSC National Snow Analyses, Snow Depth: primary natural snow-depth analysis. MapServer Layer 0 is the mosaic layer; its raster child is Layer 3. The Identify response returns mosaic metadata (including `idp_validtime`) separately from the raster pixel result (`Raster.ServicePixelValue`). Join those two results; the raster pixel value is interpreted in metres, and a valid timestamp is required before the value can support GO or NO-GO. A missing timestamp leaves the depth unavailable, never zero. A timed-out or failed source request is labelled as a source failure, not as a missing timestamp.
- National Weather Service API: each resort coordinate resolves through /points to an hourly forecast and nearest observation-station list. The first station is queried for its latest observation. Station observations are nearby context, not measurements on the ski slope.
- Open-Meteo Archive / ERA5: recent modelled snow depth and snowfall are supporting evidence only. Values are labelled reanalysis/modelled and never as a gauge reading. ERA5-only or forecast-only evidence can produce at most CAUTION.
- Existing resort report: the current ski API remains authoritative for separately labelled operator base-depth and lift-status claims. It is not silently substituted for NOHRSC.

## Verdict policy

- GO requires a positive, timestamped NOHRSC depth analysis no older than 24 hours.
- Fresh NOHRSC zero with no positive ERA5 or forecast snow evidence is NO-GO.
- Forecast snow or ERA5 evidence without fresh positive NOHRSC can produce CAUTION, never GO.
- Above-freezing rain in current observation or the next-24-hour NWS forecast lowers the grade.
- NOHRSC older than 24 hours lowers the grade; a stale zero is UNVERIFIED rather than a claim that the current base is zero.
- A nearest NWS station observation older than six hours lowers the grade.
- Missing depth, missing valid time, NoData, or failed extraction is UNVERIFIED, never zero.
- Depths are displayed in whole inches. The source timestamp and data age are shown on each resort verdict.
- If a dated operator report says open while a fresh NOHRSC analysis reports zero natural depth, the page says: “Open on manmade snow — no natural base.” Operator-reported base depth remains a separate claim.

## Deterministic fixtures

The go, warm-rain, stale, missing and timeout fixtures use fixed dates and fixed NOAA/NWS/ERA5-shaped inputs. The missing fixture proves an untimed raster is unavailable, never a measured zero; the timeout fixture distinguishes a failed NOHRSC request from a missing analysis timestamp. They are synthetic QA inputs and are visibly labelled as fixtures; they are not historical conditions or operator statements. The warm-rain fixture includes a synthetic open-per-operator report for Boyne Mountain solely to verify the manmade-snow disclosure.

## Caching and failure behavior

The API uses a short in-memory success cache and a shorter failure cache, plus CDN stale-while-revalidate. Source failures are isolated per resort. The endpoint never substitutes zero for a missing or invalid raster response. Fixture requests are uncached and excluded from indexing.

## Compound adverse evidence and forecast failure

A downgraded NO-GO grade does not imply zero measured depth. Positive fresh depth remains explicitly positive; missing or stale depth remains unverified. The positive-adverse fixture combines 0.46 m of fresh NOAA depth, stale rainy station evidence and an unavailable hourly forecast; the unknown-adverse fixture combines missing depth with forecast snow and warm rain. Missing, failed, empty or out-of-window NWS forecasts have null counts and an unavailable label; a valid clear forecast may report measured forecast counts of zero. Resort pages place the natural-depth verdict before supplemental weekend-planning context; all context remains accessible.

The hub includes an explicit count of each snowpack grade and a native resort jump control. The control is populated only from the delivered resort records and focuses the chosen evidence card; all source details and existing resort pages remain available. The browser matrix tests all 18 choices and the focus/scroll handoff.

## Compact evidence presentation

The verdict card keeps the natural-depth result, nearest-station condition, next-24-hour forecast, ERA5 modelled context and a concise visible NOHRSC/NWS age line in the decision view. Exact source timestamps and official source links are grouped under a native keyboard-operable disclosure labelled “Source times & official links”; they are available on demand and are not discarded. Single-resort pages use the full available card width with two evidence columns on desktop and a single column on narrow screens. The statewide resort selector uses a short placeholder sized and tested against its actual control width.
