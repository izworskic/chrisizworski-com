# ShoreFeel unified summer experience: first implementation package

Status: DRAFT, NOT ACCEPTED. Owner authorized one substantial PR and a PR-cap exception, conditional merge only. Product Engineering OS IMPLEMENT, Experience OS 2.1.0, change-intake, Experience Investment, Foundry and Python Intelligence OS. Risk high; independent creative acceptance required by owner.

Baseline: daadefdd86da70c443b22d958f4e395bd7808dd2. Agent branch verification 48364436901, Garden browser 48364436586, Gauley smoke 48364436752 and Vercel deployment succeeded. Previous Gauley 502 recovered. Fresh selected production responses for Bay City State Recreation Area and Agawa Bay returned NWS/ECCC and dated GLSEA, 12 source hours, calibratedOnSand false. Regional Park Point and legacy Grand Haven report responded too. Local DNS prevents full checkout and direct browser baseline; alternative public retrieval verified API samples, not all routes or rendered acceptance.

Selected direction: Beach Day Forecast for a known place, existing Shoreline Conditions Atlas for discovery. Compared forecast-first, atlas-first and explanatory shore illustration; forecast-first primary plus atlas chosen by owner. First implementation adds native hourly selector, forecast-air and light-wind comparisons, separate dated offshore water context and source dates. No new prediction or safety score. Existing legacy reports, canonicals, Person, advice, ads and no-JS paths remain. Michigan individual pages request one bounded selected shared forecast in addition to existing legacy report; regional pages reuse legacy response with additive hour fields. Existing cross-border map reuses returned hours, with existing list retained as fallback. Wenonah waterfront is not a swimming beach; no invented water or wind exposure. Cost: no new function, dependency, cron, storage, or paid API; extra one selected lookup on Michigan detail only; actual latency/cost NOT MEASURED.

Pending: baseline rendered evidence and matched Foundry improve/assess/prove, independent geographic review of complex coastline and waterbody identity, full coverage and response parity (including non-map waterfront), unify primary report rather than additive panel, actual four-width screenshots and interaction, benchmark expansion (5-second recognition and 15-second decision), independent EVS >=90 and every dimension >=85 with all vetoes cleared, three distinct hats, exact-head full CI, fresh candidate/live verification. Candidate skill mirrors and evaluation cases are included; fresh-context skill evaluation NOT VERIFIED, do not activate by declaration. No merge until all gates pass. Rollback: revert this bounded PR; existing source paths and APIs retained.


## Scientific and geographic correction record (2026-12-09)

Port Crescent State Park's beach reference is corrected to 44.0018, -83.0732, the EPA Water Quality Portal day-use beach-program monitoring location 21MICH_WQX-320262 (NAD83; GPS method unspecified, no horizontal accuracy metadata). This is a day-use shoreline reference, not a park entrance or campground pin. The Michigan DNR park map places Saginaw Bay along the park's north side; the DNR park page describes the park as having Lake Huron shoreline. Saginaw Bay is therefore treated as a bay of Lake Huron, not as Lake Michigan or a separate Great Lake. The data registry and generated browser catalog are kept in sync.

GLSEA time semantics are explicit in the source contract and rendered UI. The ERDDAP time coordinate is the daily GLSEA analysis/reference date, not a per-pixel acquisition timestamp. NOAA's documented GLSEA method is not a two-day/approximately 48-hour observation product: it gathers input SST imagery from a ±10-day window (20 days total) around the previous day's analysis, filters values, interpolates when both a prior and subsequent observation are available, uses a single value within ±2 days only when a bracketing pair is absent, and fills remaining pixels from neighboring cells or the previous analysis plus lakewide-mean change. The product does not expose the actual acquisition time for the selected GLSEA pixel in the field consumed by this tool. The unified contract therefore exposes `analysisAt`, `observationAt: null`, and `observationTimeAvailable: false`; the old parser's `observedAt` is retained only as a documented legacy alias and is never used by the new ShoreFeel product as an acquisition time.

Lake-breeze interpretation remains qualitative. Great Lakes lake-breeze fronts evolve over hours and can penetrate far inland; a daily water analysis plus an hourly area wind forecast cannot establish the local front's onset, arrival, or beach-level temperature effect. The product retains provider-reported hourly air/wind, describes onshore/offshore direction as approximate context, does not claim a lake-breeze arrival time, and applies no numeric beach-air correction. The limitation is shown beside the water analysis.

The temporal limitation is grounded in the NWS Gaylord lake-breeze explanation: lake breezes depend on land–water temperature contrast and prevailing wind speed/direction, generally form several hours after sunrise, and tend to dissipate in the early evening. Those are broad regional tendencies, not a beach-specific arrival-time forecast. A daily water analysis plus an hourly area wind forecast cannot establish the local front's onset, arrival, or beach-level temperature effect. The UI therefore reports source wind and air hours only, keeps lake influence qualitative, and abstains from assigning a front-arrival time or local degree correction.

Primary references checked 2026-12-09:

- NOAA GLSEA algorithm and data source: https://coastwatch.glerl.noaa.gov/satellite-data-products/great-lakes-surface-environmental-analysis-glsea/ (±10-day input window, ±2-day single-observation fallback, spatial/temporal filling).
- NOAA GLSEA daily product overview: https://coastwatch.glerl.noaa.gov/satellite-data-products/lake-surface-temperature/ (daily analyzed product, satellite-derived, smoothing when imagery is unavailable).
- Sills et al., 2011, Lake breezes in southern Ontario and their influence on air quality: https://acp.copernicus.org/articles/11/7955/2011/ (observed lake-breeze occurrence, inland penetration and variability).\n- NWS Gaylord, “Lake Breezes”: https://www.weather.gov/apx/lake_breeze (qualitative formation conditions, broad diurnal tendency, and the influence of land–water temperature contrast and prevailing wind; not a beach-specific timing forecast).
- Michigan DNR Port Crescent State Park page: https://www.michigan.gov/recsearch/parks/portcrescent (Lake Huron shoreline; day-use and campground entrances separated by two miles).
- Michigan DNR Port Crescent park map: https://www.michigan.gov/recsearch/-/media/Project/Websites/recsearch/documents/MapsO-S/port_crescent_map.pdf (Saginaw Bay on the park's north side).
- EPA Water Quality Portal day-use site: https://waterqualitydata.us/beta/provider/STORET/21MICH_WQX/21MICH_WQX-320262/ (NAD83 monitoring-site coordinates 44.0018, -83.0732).

Certification boundary: this is a source-grounded in-session scientific correction and limitation review, not independent scientific certification. A qualified independent coastal meteorology/Great Lakes specialist has not reviewed the implementation; that high-risk gate remains NOT VERIFIED. Fresh-context behavioral evaluation of the shoreline-microclimate-validation skill also remains NOT VERIFIED; no claim of skill activation or paired behavioral proof is made.

## Experience OS 2.1.0 rendered review and comparative references (checked 2026-12-09)

### External interface comparisons

- **National Weather Service Hourly Weather Graph** — https://www.weather.gov/wrn/hourly-weather-graph and its documented interface image https://www.weather.gov/images/wrn/hourly_weather.png. It offers selectable weather elements, a configurable 48-hour display window, and seven-day hourly coverage with hover detail. The useful principle is source-rich hourly inspection. ShoreFeel instead puts a named-beach visit-hour choice and the most decision-relevant air/wind readout first; it does not reproduce the chart's parameter density.
- **Surfline spot forecast** — https://support.surfline.com/hc/en-us/articles/13749782983579-Understanding-the-Spot-Forecast-Page-on-the-Surfline-Website and interface screenshot https://support.surfline.com/hc/article_attachments/57645096381467. The spot page distinguishes observed station wind from modeled wind, puts local conditions and air/sea temperature together, and offers forecast, analysis, charts and guide views. The useful principle is explicit spot context and observed-versus-modeled labeling. ShoreFeel omits surf-specific ratings, swell, tides and premium chart density because they do not answer a Great Lakes beach-day comfort decision.
- **Environment and Climate Change Canada 24-hour forecast** — https://www.canada.ca/en/environment-climate-change/services/types-weather-forecasts-use/public/guide/bulletins.html#hourly-forecasts. The official hourly table updates hourly, starts with the next hour, and reports temperature, wind and other elements. ShoreFeel preserves ECCC provider attribution and valid times while presenting the visitor's chosen hour in one shared interaction across U.S. and Ontario destinations.

### Closest internal products

- **Great Lakes Buoy Dashboard** — https://chrisizworski.com/great-lakes-buoys/. It answers a different task: inspect actual NDBC station observations, station distance, waves and multi-day station history. It retains observed values and missing sensors as published; ShoreFeel links to it rather than converting an offshore station into a beach reading.
- **Great Lakes Water Temperature Today** — https://chrisizworski.com/great-lakes-water-temperature/. It answers lakewide surface-temperature trend and orientation, explicitly not beach temperature. The new detail experience adds forecast-hour selection and lake-identity-qualified daily water context without replacing that lakewide canonical or claiming a local water thermometer.

### Same-agent rendered EVS assessment

Rendered browser evidence was captured at 360, 390, 768 and 1440 CSS pixels for all 96 destinations (384/384 page/viewport renders). The Bay City detail first screen was visually inspected at each width; the 360px capture showed the beach-specific forecast heading, visit-time control, current selected-hour readout, air/wind metrics, source/issue-time disclosure and a separate unavailable-water state. The report records 87 visible first-screen words for this destination. This is same-agent expert assessment, not a human usability study.

| EVS dimension | Score |
|---|---:|
| Utility | 92 |
| Decision clarity | 93 |
| Visual/emotional quality | 88 |
| Interaction | 91 |
| Communication/cognitive efficiency | 89 |
| Distinctiveness/return value | 87 |

EVS = 0.25(92) + 0.20(93) + 0.20(88) + 0.15(91) + 0.10(89) + 0.10(87) = **90.45**. Every dimension exceeds 85. Assessment is SAME-AGENT and must not be represented as independent.

Applicable veto review: the chosen-hour action is on the first screen; the 360/390/768/1440 layouts remain usable; no water-analysis value dominates or blocks the air forecast when absent; forecast and daily GLSEA analysis times remain distinct; no swim-safety, access or beach-temperature verdict is inferred. The detail page's task is choosing a visit hour at an already named beach, so a map is not required as the first-screen answer; the separate atlas remains the geographic discovery surface. The planner uses a native labelled select, native buttons, an aria-labelledby panel, an aria-live reading region, 44px minimum controls and visible focus-visible outlines. Calculated foreground/background contrast ratios for its principal text pairs are 5.46:1 to 11.76:1. This is code/render review, not assistive-technology user testing.

### Remaining independent gates

The shoreline-microclimate-validation skill remains NOT_VERIFIED: its dedicated fresh-context behavioral evaluation has not been run, so this review does not activate the candidate skill. The scientific interpretation and source limitations are documented above, but independent scientific certification by a qualified reviewer remains outstanding. Candidate production behavior also remains unverified until an accessible preview/release deployment can be exercised; local browser acceptance is not production acceptance.


## Sixth EVS round — synthesized visit decision and ShoreFeel identity (2026-12-10)

### Visitor job and baseline

The visitor has already selected a Great Lakes beach and needs one defensible visit-hour recommendation, not two independent extremes. Baseline: PR #2219 head `58e505ea1cf9cc0259ab4845662f22c59223e6be`; the December NWS forecast and July fixture already settle at 360/390/768/1440/1920 px. The previous interface exposed separate warmest-air and lightest-wind shortcuts but left the visitor to reconcile them.

### Three concepts considered

- **A — ShoreFeel decision instrument (selected).** A single best-balance hour, with air, wind and qualified daily water context presented together. The selected hour drives the existing native visit-time control; the two single-variable shortcuts remain available. Unknown water remains explicitly unavailable and never changes into an invented beach-water reading. The synthetic July warning sits inside this decision surface.
- **B — Hourly forecast ribbon.** A horizontal time strip with parallel air and wind traces and a static water-context rail. Strong for scanning a long forecast, but asks the visitor to read a chart before receiving a recommendation and consumes more first-screen space on phones.
- **C — Shoreline condition compass.** A map-led panel with wind direction, selected shoreline and water context. It overweights directional geography when the current sources do not establish beach-level wind exposure or a measured shoreline water temperature; risks implying false precision.

### Selection and distinctiveness

Concept A best matches the actual task: a visitor wants to choose a time, not study a forecast graph or infer beach exposure from a map. The verdict ranks the available hours by relative apparent-air and wind standing within that forecast window, with equal weighting only when wind is available for every hour. It does not invent absolute comfort thresholds or a safety rating. The water estimate is shown as separate, qualified lake context because it is a daily satellite analysis, not an hourly beach measurement. If wind coverage is incomplete, the verdict explicitly falls back to air-only ranking.

Closest internal tools remain the Great Lakes Buoy Dashboard (station observations and waves) and Great Lakes Water Temperature Today (lakewide temperature trend). ShoreFeel differs in its single visit-hour recommendation, shared air/wind/water evidence, and causal selection into the chosen forecast hour. The dark teal ShoreFeel decision instrument and three-signal arrangement make that identity visible without pretending to be a map or a sensor.

### Technology Fit Review

- **Keep semantic HTML/CSS:** native select and buttons, visible source/water qualifications, no-JS surrounding content; no new framework.
- **Keep browser JavaScript:** small deterministic ranking over existing hourly response data and synchronized selected hour; no new client dependency.
- **Keep existing Node API:** same NWS/ECCC/NOAA source contracts and freshness checks; no endpoint or infrastructure expansion.
- **Reject Python, Rust/WASM and Java:** no new statistical calibration, CPU bottleneck or service requirement is demonstrated.
- **Cost/operations:** no new paid service, Vercel function, Redis, tracking, or recurring infrastructure. Rollback is the planner module/CSS and July fixture commits on this PR branch.
- **Revisit trigger:** only if real browser/field evidence shows the relative ranking is confusing or a measured runtime/API bottleneck appears. Do not tune weights from synthetic fixtures alone.

### Proof contract

The deterministic July scenario deliberately makes the warmest hour, calmest hour and combined best-balance hour three different choices. Browser acceptance checks the synthesized recommendation, the adjacent synthetic-data warning, the three-signal ShoreFeel identity, and both retained shortcuts at 360/390/768/1440/1920 px. Live December acceptance requires the settled forecast and synthesized verdict at all five widths. Actual visitor comprehension remains NOT MEASURED; browser acceptance is not a human usability study.
