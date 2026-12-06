# Satellite continuity investment: Fall Color Intelligence 2.0

Opened 2026-12-06; owner directed. Status: SOURCE QUALIFICATION / NOT RELEASED.
Intake: checked one open PR (#2157); overlaps: none with the Michigan fall-color implementation. Latest inspected main 9e4cf8460ab7770050e875be57bbdd9d1a305427 Agent branch verification succeeded.
Visitor decision: choose which Michigan region to visit on a particular date using the freshest defensible evidence. Mode IMPLEMENT, substantial, high-risk scientific source change. Lead: freshness-watch / PROTECT; analytical work through Python Intelligence OS and relevant data-contract, environmental and calibrated-prediction skills. Experience OS and Foundry govern any changed visitor journey. No new OS is proposed.

## Observed dependency inventory (initial, not exhaustive)

| Surface | Owner | Evidence | Disposition |
| --- | --- | --- | --- |
| Michigan fall color numerical evidence | hub | lib/fall-color/data.js, MOD13Q1 ORNL subset | replace live source only after validation |
| Michigan fall color map | hub | public/fall-color/index.html, VIIRS_SNPP_CorrectedReflectance_TrueColor | qualify NOAA-21/20 imagery, explicit dates and failure fallback |
| Winter Hike and Snowshoe Lab | hub | public/winter-hike-snowshoe-lab/satellite.js; Terra true color and NDSI, related tests | separate urgent winter continuity change |
| National Ice-Out | ownership to confirm | public/national-tools/ice-out/index.html; legacy sensor selections | separate change; retain dated historical choices |
| National fall color, regional pages, Blue Ridge | izworskic/national-fall-color | api/national-fall-color.js, api/blue-ridge-fall-color.js, regional generator; USA-NPN MODIS mid-green-down 2001–2017 | retain historical baseline; consider current VIIRS evidence separately in owner repo |

Complete inventory across owning repositories and generated source, APIs, workers, tests, imagery, product IDs and Sentinel registry; classify historical vs operational vs display-only. Never modify a deployment mirror's business logic.

## Source register and open questions

- NOAA Suomi NPP delivery ended November 2, 2026: https://www.nesdis.noaa.gov/news/update-4-cessation-of-suomi-national-polar-orbiting-partnership-s-npp-data-users-november-02-2026-1540-utc-and-decommissioning-issued-november-2-2026-1800-utc
- NASA Terra new observations ceased December 1, 2026: https://firms.modaps.eosdis.nasa.gov/content/notifications/firms/news.html
- Primary candidate VJ213A4N.002, NOAA-21, 500 m rolling eight-day vegetation indices, daily publication, numerical NDVI/EVI/EVI2 and quality layers. DOI 10.5067/VIIRS/VJ213A4N.002; CMR concept C4247068844-LANCEMODIS. https://catalog.data.gov/dataset/viirs-jpss2vegetation-indices-8-day-l3-global-500m-sin-grid. Catalog temporal start July 15, 2026; do not assume 2024–25 or complete 2026 NRT archive availability.
- Historical/secondary candidate NOAA-20 VJ113A1.002, 500 m 16-day vegetation indices: https://data.nasa.gov/dataset/viirs-jpss1-vegetation-indices-16-day-l3-global-500m-sin-grid-v002-07c2c. Not an equivalent eight-day fallback. Verify publication latency and separate calibration.
- Display candidates VIIRS_NOAA21_CorrectedReflectance_TrueColor and VIIRS_NOAA20_CorrectedReflectance_TrueColor (NASA Worldview). Confirm GIBS capabilities, tile matrix, dates, real tiles and coverage, not just HTTP success. GIBS rendered color pixels are not quantitative NDVI.
- NASA LANCE HTTPS numerical downloads require Earthdata login/token: https://nrt3.modaps.eosdis.nasa.gov/help/. Public data access does not imply anonymous downloads. Inspect existing authorized credentials without revealing values; no new credentials or services without owner authorization. Verify licensing, attribution, retention and bytes/runtime.
- PhenoCam, Open-Meteo and historical climatology remain separate sources. NDVI measures greenness, not visual leaf color. No invented percent-peak labels.
- Direct CMR query and local full-history clone were inaccessible during intake. Live granules, pixel QA, rights for exact pipeline and operating cost NOT VERIFIED.

## Architecture decision to test

A: existing request-time JS/ORNL subset, low code cost but historical 65–75 day lag and retired Terra; reject as primary live source.
B: bounded scheduled Python extraction from authoritative granules, compact versioned regional JSON artifact, existing JS model as shadow consumer. Preferred candidate subject to measured access, data volume and existing workflow budget. Reuse current writer and existing storage/artifact pattern; no new route, cron, paid API, Redis, Supabase or request-time scientific compute in initial scope.
C: request-time granule retrieval and Python processing; reject absent demonstrated need and budget.
HTML/CSS/JS remain presentation; no Rust/WASM or Java unless a measured constraint justifies it. No redesign for its own sake. Final technology choice after real granule and browser evidence.

## First implementation sequence

1. Read full Python Intelligence OS quality gates, relevant skills, current tests, model and daily-writer workflow. Read Experience OS and Foundry before selecting visitor changes. Capture baseline phone and desktop scenario and original regional predictions. Inventory current source status and preserve history.
2. Qualify numerical VJ213A4N and VJ113A1 granules covering all eight Michigan regions. Inspect acquisition/composite dates, actual pixel dates where provided, projection, scale/fill, QA definitions, geolocation, collection version, publish latency, bytes, credentials and cost. Retrieve immutable sample checksums and source metadata. Do not use catalog update as observation date. No claim of live coverage until actual pixels extracted.
3. Version an observation contract: region ID, source/platform/product/version, observation window start/end, acquisition-day evidence if available, publication/retrieval timestamps, geometry/mask version, NDVI units, valid/total forest pixels, quality rules, status, provenance and immutable artifact checksum. Keep source-native observations separate from harmonized outputs. Explicit unavailable/partial/stale; do not silently replace good history. Define thresholds from sample evidence, not guessed equivalence.
4. Replace centroid boxes with validated representative deciduous/mixed forest samples; reject water, snow, clouds, bad QA, agriculture where inappropriate, inadequate coverage and misalignment. Record pixel coverage by region and mask version. Do not count overlapping daily rolling composites as independent observations.
5. Backtest 2024–2026 using available standard MODIS/VIIRS archives; compare identical-date and matched footprint observations, account for orbit, resolution and composite period, use independent dated PhenoCam/Nature's Notebook or official field reports as applicable. Keep training and held-out years separate; avoid future data and post-season normalization. Compare climatology-only, weather/camera baseline, and candidate model on peak timing/decision outcomes where defensible ground truth exists. NRT 2026 only where actual archived data exist; otherwise label standard product replay, not NRT replay. Reject candidate if insufficient coverage or no evidence of better decision quality.
6. Run shadow mode, not live numerical cutover, until independent review and scientific evidence. Preserve season rollover and no-restart guards, API compatibility and existing links. Map replacement may be a bounded part of this same tool change after real tiles and dates verify; use meaningful basemap fallback and show selected platform/date.
7. Visitor scenario: choose between Western UP, Tip of the Mitt and Northwest Lower on a specified weekend; compare current source evidence and missing/stale cases on mobile/desktop. Keep historical guidance distinct from current readings, retain existing action buttons, canonical, Person, attribution and Auto ads behavior.
8. Full gate, browser evidence, exact-head independent review, owner merge, production data/browser check, separate Sentinel owner-repo PR and verification. No auto-merge.

## Draft freshness and release contract

Numerical feed: existing /api/fall-color, final source-field paths to be verified against API and writer; observation-window end and available actual pixel acquisition dates, not updated. Daily NRT cadence; provisional max 72h since window end for operational eligibility, subject to measured publication lag and separate max age for individual accepted pixels. 16-day historical/secondary data has its own age contract and cannot masquerade as NRT. Missing QA or coverage: PARTIAL/UNAVAILABLE, no false current signal. No old archived data presented as live. Map dates and layer IDs explicit; stale or missing scenes fall back to basemap. Sentinel must probe source timestamps, coverage, status and recovery, not just page HTML or API checkedAt. Separate Sentinel registration/update after inspecting current feed and repo gates.

Acceptance: real numerical source and representative coverage; calibrated retrospective evidence; adversarial tests for stale/future/duplicate/fill/cloud/snow/missing QA, wrong units/geometry, conflicting sensors, outages and recovery; no post-peak restart; full verify:all and exact-head CI; independent scientific review; browser checks; creator/canonical/ads unchanged; no incremental paid infrastructure; rollback to honest climatology/weather/cameras without dead live-source claims. Commercial outcomes NOT MEASURED; compare equivalent seasonal periods privately, with search demand and site traffic context. No private analytics in public commits.

## Release order

Michigan fall-color source qualification and shadow model first. Parallel urgency assessment for active winter tools; if actual broken source is verified, use incident/freshness routing and distinct PRs. National historical MODIS remains valid; national live augmentation separately owned. Expand to other satellite consumers only after the inventory and ownership check. No sitewide replacement string operation.

## Current handoff

Intake and official product identification complete; branch created. Full-history execution environment, actual numeric downloads, source sample extraction, model calibration, CI, independent review, browser acceptance, Sentinel registration and production verification outstanding. This record does not activate a live source, make a forecast claim, or certify the release. No production change, new key, route, scheduled workflow or paid infrastructure.

## Source qualification increment (2026-12-06)

NASA also documents NOAA-20 VJ113A4N.002 as a daily rolling eight-day 500 m NRT product: https://data.nasa.gov/dataset/viirs-jpss1-vegetation-indices-8-day-l3-global-500m-sin-grid. This is the operational redundancy candidate; retain VJ113A1.002 as the distinct standard historical product. Neither fallback nor calibration is activated.

For the eight existing regional anchors, the sinusoidal discovery calculation gives h11v04 (wup, nwl, nel, cen, swl, sel) and h12v04 (eup, tip). This is anchor coverage only, not a verified representative forest footprint. A polygon may require additional tiles. Four candidate files per day across both satellites. NASA indexed VJ213A4N.A2026269.h11v04.002.h5 at 99.17 MB, with archive listing timestamp September 27 02:03 (timezone not established): https://nrt3.modaps.eosdis.nasa.gov/archive/allData/5200/VJ213A4N/2026/269/. Other observed listings include h12v04 for day 270 at 77.07 MB and day 314 at 83.80 MB. These are metadata evidence, not extracted pixels or a complete same-date coverage claim.

Implemented lib/fall-color/viirs-qualification.js, tests/fall-color-viirs-qualification.test.js and scripts/qualify-fall-color-viirs.cjs. The module plans candidate granules, validates exact listed filenames, rejects invalid dates, units, QA/mask mismatches, provenance, insufficient forest coverage and duplicate observations. Even AVAILABLE observations remain shadow-only; no forecast eligibility. The script permits bounded, explicit, sequential retrieval, rejects redirects/oversize files/invalid HDF5 signatures, refuses overwrite, and records original file SHA-256 and retrieval time. It does not parse HDF5 science layers or validate pixel QA itself. The policy values in tests are synthetic, not validated acceptance thresholds.

Run in an authorized internet-enabled checkout with an existing Earthdata credential, never print the token or commit files:

```sh
node --test tests/fall-color-viirs-qualification.test.js
node scripts/qualify-fall-color-viirs.cjs 2026-09-26 /tmp/viirs-evidence
# only after authorized token is securely present in EARTHDATA_TOKEN:
node scripts/qualify-fall-color-viirs.cjs 2026-09-26 /tmp/viirs-evidence --download
```

Thirteen direct JS checks against the authored functions passed in the connector execution isolate. Committed Node test suite, retrieval CLI, full gate, actual downloads, extraction and calibration NOT VERIFIED. The local runtime DNS could not resolve github.com or cmr.earthdata.nasa.gov. No credential was read, created or disclosed. NASA index pages did not open directly through web retrieval; search-indexed listings are the limited evidence above. No production consumers, cron, routes or dependencies changed. Next: execute retrieval and inspect actual HDF5 schema and pixel QA; qualify representative masks and source-specific timing before implementing extraction; run full-history verification before opening PR per AGENTS.md.


## Numerical extraction increment

Local execution confirmed h5py 3.15.1, numpy 2.3.5, rasterio 1.5.0 and pyproj 3.7.2 are installed. DNS resolution failed for GitHub, NASA LANCE and CMR; EARTHDATA_TOKEN/EARTHDATA_BEARER_TOKEN absent in this runtime. Repository code search found no EARTHDATA_TOKEN reference in main; this does not establish whether a GitHub secret exists. No connector workflow dispatch or secret-read action available. NASA explicitly requires an Earthdata profile and token for scripted LANCE download: https://nrt3.modaps.eosdis.nasa.gov/help/. Token lifetime currently 60 days: https://ladsweb.modaps.eosdis.nasa.gov/learn/download-files-using-edl-tokens/. Owner should configure credentials securely in an authorized internet-enabled execution environment, not in source or chat. No new paid service. Token renewal must be included in the operational contract before cutover.

USGS Annual NLCD Collection 1.2 extends the 30 m annual land cover series through 2025: https://www.usgs.gov/centers/eros/news/annual-nlcd-collection-12-now-available. Candidate sampling approach: use prior-year land cover known at the forecast issue time (or a fixed pre-period version for a leakage-free replay), classes 41 and 43; reproject binary forest and valid-coverage indicators with area-weighted aggregation onto each verified native VIIRS pixel footprint; do not count unknown or water as forest. Initial exploratory 80% forest fraction threshold is a hypothesis, not a qualified policy. Stratify deciduous/mixed fractions, region, elevation and shoreline distance; compare 60/80/90% thresholds during training, freeze before holdout. Validate grid transform from actual HDF metadata and use equal-area regional boundaries and independent photos/canopy sites. No actual NLCD masks acquired or certified.

Added scripts/fall_color/viirs_extract.py and test_viirs_extract.py. Offline HDF5 inventory records dataset names, shapes, attributes and file checksum. Diagnostic extraction requires explicit layer paths and source/mask hashes, verifies grid shape and scale, uses candidate conservative QA filters (rank 0/1, MODLAND good, no high aerosol, cloud, snow, shadow, water/coastal flag or fill), reports mean/median NDVI and counts. Based on standard VIIRS bit documentation https://ladsweb.modaps.eosdis.nasa.gov/filespec/VIIRS/1/VNP13A1 and Collection 2 reference https://developers.google.com/earth-engine/datasets/catalog/NASA_VIIRS_002_VNP13A1; exact NRT fields/bit semantics still require real-file verification. Geometry and pixel dates explicitly UNVERIFIED; no output forecast eligible. NRT product catalogs do not explicitly list composite day of year (unlike VJ113A1); do not invent actual pixel dates. If absent, qualify conservative window bounds with source documentation before adjusting the existing observation contract.

Local Python unittest ran 3 tests, all passed, including synthetic HDF5 roundtrip, scale conversion, QA/forest selection, missing/misaligned data and checksum failure. These are synthetic tests only. No production forecast changes, installed production dependencies, new workflow or data publication. Full CI and PR creation not performed.

Independent historical evidence candidate: https://www.funintheup.com/fallcolors/index.php has 2024/2025 archives and 2026 weekly reports; coverage beyond U.P., observation independence, report dates, reuse rights and consistency not qualified. NASA 2024 visual context https://science.nasa.gov/earth/earth-observatory/majestic-color-on-the-michigan-mitten-153502/ and MSU 2025 context https://msu-prod.dotcms.cloud/news/fall-color-comes-early are not regional peak ground truth. Use actual dated observations, never other forecast products as truth. Preserve climatology and historical MODIS as baseline; train on 2024–25 and hold 2026 out if availability permits; compare matched issue dates, horizon and regional windows with interval-aware timing error, sample counts and coverage. No genuine backtest possible until raw satellite, geometry and independent outcomes are obtained.

Current blocker: authorized internet-enabled checkout with Earthdata token and real files. Once available, execute bounded retrieval utility, inspect actual HDF5 dataset schemas, build native aligned forest masks, qualify historical archives, then run matched replay. No independent scientific review, Experience OS acceptance or Sentinel cutover claimed.

## Authenticated runner qualification

Owner reported adding EARTHDATA_TOKEN. One-off push-only branch workflow .github/workflows/fall-color-viirs-qualification.yml created; no recurring schedule or main trigger. Run 47653972281 (https://github.com/izworskic/chrisizworski-com/actions/runs/47653972281) passed all four Node and three Python test groups on GitHub Actions, but retrieval terminated before any NASA request because EARTHDATA_TOKEN was empty. This establishes a secret-availability issue, not invalid NASA authentication. GitHub repository secrets are read when queued; environment-scoped secrets require the job to reference that environment. See https://docs.github.com/en/actions/reference/security/secrets. Connector cannot inspect or modify GitHub secret settings. Never disclose credential contents.

Retry commit 16149db98b786c6b4665161fa6f0d3abee6fb23b performs safe presence check, falls back to public listing diagnostics if absent, and reports each candidate's status, HTTP code, size and checksum only. It probes November 11 (day 315) to qualify both platforms; same-date coverage still unverified. No retries beyond one new run, no scheduled job, no production code or new billed service; max four downloads capped at 160 MiB each, runner timeout 20 minutes, compact JSON artifact retention seven days. No actual authenticated bytes or operational evidence certified yet. Full release gate and independent review outstanding.
