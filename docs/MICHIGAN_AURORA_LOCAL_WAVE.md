# Michigan local aurora wave — staging and acceptance record

Owner scope: complete all six existing Michigan aurora locations before the national rollout. Development branch only, based on main 17c73362dc2df4c33fe0bde5365dd7952865d85e; statewide #2097 remains separate. Five open PRs; no extra PR opened. No production merge or deployment. Rebase onto accepted statewide release and resolve shared sitemap changes without overwriting either release.

## Forecast contract
One shared browser adapter, existing NOAA and NWS endpoints only, no new routes or dependencies. For Whitefish Point and Sleeping Bear, preserve the dedicated town NWS request and separate regional OVATION proxy; never fall back to distant regional clouds. Withdraw expired, malformed and missing numerical evidence. Use the existing solar calculation and overlap astronomical darkness, 3-hour Kp and valid NWS periods; no window when clouds unknown or fully overcast. This is a forecast planning interval, not a sighting probability or a promise that any destination is open. Use current-hour clouds independently, not as the entire night's sky. Load on entry and on manual refresh; expire every minute without network polling. Existing API's forecast issuance time remains unavailable; do not equate fetch time with issuance. Marquette camera retained, opt-in only.

Six region configurations exercised with controlled fixtures, 16/16 assertions passed in an isolated JavaScript harness; actual repository-native Node run, full CI, real browser replay, independently reviewed exact head and public deployment NOT VERIFIED. Re-run after rebase. No traffic or revenue outcome claimed.

## Local evidence, checked December 1, 2026

| Region | Primary evidence | Geographic acceptance |
| --- | --- | --- |
| Marquette | City Presque Isle winter hours https://marquettemi.gov/community-services/parks-and-recreation/presque-isle-park/ ; Michigan DNR parking asset layer https://services3.arcgis.com/Jdnp1TjADvSDxMAX/arcgis/rest/services/DNRReferenceAssetsOPENDATA/FeatureServer/6 ; USGS 3DEP https://www.usgs.gov/3d-elevation-program | Earlier pilot retrieved six parking asset points and 56 elevation samples, not driveway entrance or continuous horizon certification. Preserve raw sampled evidence from pilot archive separately. Current winter access remains unverified. |
| Munising | NPS https://www.nps.gov/places/sand-point-shore-in-winter.htm and https://www.nps.gov/piro/planyourvisit/hours.htm | Sand Point normal winter plowing and park published access established; NPS gallery photograph with point 46.5135002,-86.4669037 is a photo record, not a parking or viewing point; https://npgallery.nps.gov/AssetDetail/0f1b28b5-3225-4483-b6ff-35d290fb34de . Grand Island may obstruct northern view; actual terrain analysis required. |
| Keweenaw | https://keweenawdarksky.com/ ; https://keweenawdarksky.com/maps/ | Seasonal closure through December 14; parking configuration changed according to land manager https://keweenawmountainlodge.com/2026/11/09/from-parking-lot-to-natural-area-making-room-for-wildlife-and-dark-skies-at-the-lodge/ . Do not treat old maps as verified parking. |
| Mackinaw City | https://www.michiganwatertrails.org/location.asp?aid=1280&ait=av ; https://darksky.org/places/headlands-dark-sky-park/ | Published 24-hour access and parking near designated area; DarkSky point is park reference, not entrance or observer position. Actual northern horizon unverified. |
| Whitefish Point | https://wpbo.org/visit/ ; https://www.michiganaudubon.org/protecting-whitefish-point/ | Daylight-only managed access and parking. No nighttime recommendation without verified lawful alternative. |
| Sleeping Bear | https://www.nps.gov/slbe/planyourvisit/hours.htm ; https://www.nps.gov/slbe/planyourvisit/conditions.htm ; https://www.nps.gov/places/000/glen-haven-beach.htm | NPS confirms park hours and beach parking; NPS event point 44.904551,-86.025623 is not verified parking geometry. Pierce Stocking seasonal vehicle closure. Actual terrain and parking acceptance outstanding. |

## Before Michigan completion
1. Statewide release independently reviewed and approved; merge and verify exact deployment.
2. Rebase local wave; reconcile dates and source guards; run all existing tests and exact-head CI. Real browser replay all six local pages on mobile and desktop including stale, missing, overcast, recovery and camera opt-in.
3. Verify parking/driveway and observer coordinates, legal nighttime access and season restrictions against land-manager sources. Compute terrain horizons using authoritative elevation data and document limits (vegetation, buildings, snow, sampling). Never publish unverified points as driving instructions.
4. Independent review, owner release approval, matching production deployment, public replay and Sentinel evidence. Commercial metrics remain not measured.
5. Only then phase two: audit existing national aurora pages and prioritize actual demand. No new national routes, no changes to national pages in this wave.
