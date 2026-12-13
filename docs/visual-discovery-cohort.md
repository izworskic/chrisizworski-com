# Visual Discovery first cohort: draft design and source audit

## Current activation status — December 11, 2026

All ten of the ten central cohort activations are now merged and production-verified: Soo Locks, Michigan Snow Totals, Heirloom Tomatoes, Michigan Ski Hills, White Christmas, Great Lakes Freighter Tracking, Northern Lights, Welland Canal, Duluth Canal Park, and Michigan Ice. White Christmas is owned by `izworskic/national-white-christmas` and was correctly activated through that owning repository; do not edit its mirror in this repository.

**Previous activation:** Duluth Canal Park, canonical [`/duluth-canal-park/`](https://chrisizworski.com/duluth-canal-park/), is merged and production-verified in `izworskic/chrisizworski-com` (PR #2269; merge commit `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`).

**Completed final activation:** Michigan Ice, canonical [`/michigan-ice/`](https://chrisizworski.com/michigan-ice/), is merged and production-verified: owner PR #4 merge commit `4d5dcdd03c18e3224a858e38209a3f31e452de13`; central PR #2272 merge commit `46941747e64d2e411b3f3e03bca58a0928cf5e73`; Vercel deployment `dpl_5UcS9LKqbJz5pQW3QxMiKSZX2KQU` reached READY. The cohort is complete at 10/10.

**Production outcome:** Chris inspected and passed the canonical preview; both PRs are merged; production deployment is READY and verified. The canonical page, live ice data, six-water conditions table, safety boundary, visible NOAA/photographer credit, historical disclosure, Person/ImageObject metadata and both production image derivatives passed. The cohort is now 10/10.

**Change-intake:** before this records-only PR, the two other open central PRs were inspected (#2263 and #2259); neither changed path overlaps the Michigan Ice catalog, cohort or evidence files. Two existing open PRs plus this one remain within the five-open-PR cap. PR #2259, PR #2263, Isle Royale and PR #2205 remain out of scope and untouched. This PR changes only the Michigan Ice catalog, cohort and evidence records; no page/runtime code, assets, metadata, live data, safety wording or workflows are changed.

**Scope and visual truth:** this post-merge record documents the already-released Michigan Ice photo-led Visual Discovery activation. The selected NOAA GLERL photograph shows ice-covered Tawas Bay, Lake Huron, in January 2024; it is public domain as a U.S. federal government work, with Gabrielle Farina / NOAA GLERL attribution and a visible historical/not-current-conditions disclosure. The page continues to report observed weather and satellite ice context, never ice thickness or safety.

The original priority audit and earlier activation notes below are retained as historical context. This final activation block and the Michigan Ice evidence record supersede stale earlier "current activation" wording.

Historical Northern Lights change-intake record (superseded): three open PRs inspected (#2263, #2262 and #2259); no overlapping cohort page or OS-doc work. Two PR slots remain under the five-open-PR cap. Current main is 4a0350aa; the prior photo-evidence commit was rebased onto it before implementation. Current private daily growth snapshot NOT MEASURED. November Google Search Console report delivered December 8 inspected privately: Soo Locks is the top click performer; heirloom tomatoes and Welland are top performers and rising; Great Lakes ship tracker query is rising. December 8 site report indicates White Christmas, Snow Totals and heirloom tomato interest. Page-level impressions, CTR and attributable revenue remain NOT MEASURED. Revised provisional order prioritizes observed performance, seasonal relevance and image deficiency. Existing winter pilot already has two distinct assets; do not duplicate. Soo Locks page 1 is live; Michigan Snow Totals page 2 was completed and merged December 11. At that time, the owner-directed activation was Heirloom Tomatoes and Michigan Ski Hills was deferred until PR #2246 merged; that prior change was limited to the Heirloom Tomatoes page and its supporting files.

## Owner-directed activation order (2026-12-11)

Soo Locks (done/live) → Michigan Snow Totals (done/live) → Heirloom Tomatoes (done/live) → Michigan Ski Hills (done/live) → White Christmas (done/live; separate owning repository) → Great Lakes Freighter Tracking (done/live) → Northern Lights (done/live) → Welland Canal (done/live) → Duluth Canal Park (done/live) → Michigan Ice (done/live; final cohort activation, 10/10). The final activation does not touch the White Christmas mirror, PR #2259, or any other tool page.

| Priority | Canonical | Current evidence | Art direction and visitor decision | Existing source / visual evidence |
| --- | --- | --- | --- | --- |
| 1 | /soo-locks/ | old declared og-card.png returns HTTP 404; approved social and Discover derivatives are reachable as JPEG | lock passage and viewing-window planner, real lock geography | [existing planner evidence](../artifacts/soo-lock-watch/evidence/after-lock-watch-1280.png) |
| 2 | /heirloom-tomatoes-michigan/ | merged and live; owner-authored yellow-tomato source, dedicated social/Discover derivatives, JSON-LD primary image, max-image-preview:large and visible creator credit | photo-led variety choice: yellow heirloom tomatoes ripening on the vine, with truthful caption, alt text and explicit owner credit | [owner-authored source photo](../public/assets/garden/chris-izworski-fresh-harvested-tomatoes.jpg); [creator/copyright gallery](../public/chris-izworski-photos/index.html); date taken NOT VERIFIED |
| 3 | /welland-canal/ | merged and production-verified (PR #2267); CC BY-SA 4.0 Lock 3 source; social/Discover derivatives and six thumbnails PASS; production metadata, Person identity, visible attribution, live map/AIS presentation and both production image dimensions verified | canal lock sequence and where to watch; preserve the live AIS and viewing decision | [source, rights, byte hashes, thumbnail and production-release evidence](visual-discovery-evidence/welland-canal.md); [live page](https://chrisizworski.com/welland-canal/) |
| 4 | /michigan-snow-totals/ | merged and live; dedicated social/Discover derivatives, source and rights evidence, exact-head release gates passed | map-led snow totals decision; keep historical image distinct from live reports and forecast data | [NWS Marquette May 2023 source photo](https://www.weather.gov/mqt/HistoricMay2023Snow); [existing map screenshot](visual-pilots/michigan-snow-totals/after-map-1280.png) |
| 5 | /great-lakes-freighter-tracking/ | merged and live; dedicated social/Discover assets, JSON-LD primaryImageOfPage/ImageObject, max-image-preview:large and archival attribution | cartographic wide view of real lakes with an actual Great Lakes freighter photograph; clearly illustrative ship search, no live markers fabricated | [rights, byte hashes, derivatives and six thumbnail reviews](visual-discovery-evidence/great-lakes-freighter-tracking.md); [live tool](https://chrisizworski.com/great-lakes-freighter-tracking/) |
| 6 | /northern-lights-michigan/ | merged and live; public-domain aurora source and rights verified; dedicated social/Discover derivatives, Person identity and archival disclosure verified | photo-led archival aurora image; preserve the live NOAA/NWS regional visibility decision and do not invent a forecast | [source, rights, hashes, crop and thumbnail evidence](visual-discovery-evidence/northern-lights-michigan.md); [live tool](https://chrisizworski.com/northern-lights-michigan/) |
| 7 | /michigan-ski-hills/ | merged and live; source and rights verified; six 160/390/600 px thumbnails reviewed PASS; max-image-preview:large and Person identity preserved | photo-led archival preview of The Highlands; historical, not current conditions |
| 8 | /michigan-ice/ | Merged and production-verified: owner PR #4 and central PR #2272 merged; NOAA GLERL source/rights, derivatives and six thumbnails PASS; canonical production metadata, Person/ImageObject, visible attribution, live ice data/safety and both production JPEG dimensions verified; cohort complete 10/10 | observed ice by lake, not ice thickness/safety; historical photo is illustrative, not current ice or safety | [NOAA source and rights record](https://commons.wikimedia.org/wiki/File:Ice_cover_on_Tawas_Bay.jpg); [owner-source evidence](https://github.com/izworskic/michigan-ice-report/blob/main/docs/visual-discovery-evidence/michigan-ice.md); [retained historical chart](../public/assets/search/michigan-ice-cover-historical-2025-02-21.jpg); [central activation evidence](visual-discovery-evidence/michigan-ice.md); [production page](https://chrisizworski.com/michigan-ice/) |
| 9 | /frozen-lighthouses-michigan/ | pilot dedicated rights-cleared WebP | photo-led historical ice-covered light; future spray outlook separate | [existing photo](../public/assets/frozen-lighthouse-photos/st-joseph-winter-1280.webp); [pilot provenance](winter-search-image-preview-pilot.md) |
| 10 | /duluth-canal-park/ | merged and production-verified (PR #2269); EPA GLNPO public-domain source; dedicated social/Discover derivatives, six thumbnails, production metadata and live AIS/map/camera layer verified | recognizable canal and viewing/arrival decision; archival photo clearly separated from live conditions | [source, rights, byte hashes, thumbnail and production-release evidence](visual-discovery-evidence/duluth-canal-park.md); [live tool](https://chrisizworski.com/duluth-canal-park/) |

White Christmas is now merged and live through its separate owning repository, `izworskic/national-white-christmas`. Do not edit its mirror here. Mackinac Bridge remains outside this ten-tool cohort. Re-rank against available private Search Console, AdSense and comparable seasonal signals before page activation. This set is not a measured top-ten claim.

## Review gallery
The images below are existing source evidence, not newly released share images. Screenshots are design references only, not eligible metadata without dated crop and source review.

| Snow Totals | Northern Lights |
| --- | --- |
| ![Existing snow map evidence](visual-pilots/michigan-snow-totals/after-map-1280.png) | ![Existing aurora evidence](experience-briefs/aurora-comparison/after-1280.webp) |
| **Soo Locks** | **Michigan Ice** |
| ![Existing Soo Locks evidence](../artifacts/soo-lock-watch/evidence/after-lock-watch-1280.png) | ![Selected Tawas Bay NOAA photograph](../public/assets/visual-discovery/michigan-ice-source.webp) |
| **Frozen Lighthouses** | **Duluth** |
| ![Historical St. Joseph winter photo](../public/assets/frozen-lighthouse-photos/st-joseph-winter-1280.webp) | ![Existing Duluth evidence](shipping-growth-2026-11-09/duluth-monitor.png) |
| **Welland** | **Mackinac** |
| ![Existing Welland photo](../public/assets/welland/photos/hero-algoberta.jpg) | ![Existing bridge photo](../public/assets/search/mackinac-bridge-live.jpg) |

Historical next action at the time of this original audit: complete exact-head CI, rendered acceptance and Vercel preview review for the Snow Totals page 2 activation. That activation is now merged and live; production search/revenue outcomes are not inferred from this cohort record.

## Soo Locks: first source-backed candidate

The existing declared [share image](https://chrisizworski.com/soo-locks/og-card.png) was not accessible in the live inspection, and the file is absent from the checked-in page directory. The [live page](https://chrisizworski.com/soo-locks/) and candidate photo are accessible. Existing credited aerial panorama has actual JPEG dimensions 1600 x 365; night freighter photo has 1200 x 800 but lower thumbnail legibility. Choose the daytime historical waiting-freighters photo, actual JPEG 1200 x 900 and 148842 bytes. Source is Michelle Hill, USACE Detroit District, May 30, 2012, [public domain and CC BY-SA 2.0 source record](https://commons.wikimedia.org/wiki/File:Waiting_their_turn_(7314835000).jpg). No current conditions or vessel positions implied.

![Candidate source photograph, historical](../public/assets/soo-locks/saltie.jpg)

## Final Soo Locks raster evidence (2026-12-09)

The [one-time repository-native run](https://github.com/izworskic/chrisizworski-com/actions/runs/48322765180) executed the existing offline cropper on the checked-in source at `76dfe4f383aa15e31c2755177fdc3f94ed8a8af7` using Pillow 11.3.0. Both actual outputs decoded successfully as JPEG, exactly matched the specified dimensions, and passed the 300 KiB ceiling without enlargement. Independent reconstruction from the runner logs reproduced the SHA-256 of the source and both output images. The one-time branch-only workflow is removed in the evidence commit; no permanent build step, cron, service, or runtime dependency is added.

| Asset | Dimensions | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| [Social](../public/assets/visual-discovery/soo-locks-social.jpg) | 1200 x 630 | 143859 | `9a797197078ce88fca0996c5d2d824e23f7f150663f21c8b1f769899800bc47a` |
| [Discover](../public/assets/visual-discovery/soo-locks-discover.jpg) | 1200 x 675 | 139786 | `cfa87b4f37450b65690dba325549b4c6ae6197d362c367f3d00d5004042d6729` |

Source SHA-256: `5393f99137d771eaa869078abef435110aad9a7b26b579ec88fcc1830bbf24e2`. Source attribution: Michelle Hill, USACE Detroit District, May 30, 2012, public domain US federal work, also listed CC BY-SA 2.0 at the linked original. Both derivatives are centered crops of the existing rights-cleared source and are historical photography, not a live observation. The catalog retains source URL, creator, rights, date, alt, crop boxes, dimensions, byte count and digests.

### Actual thumbnail review

| Social | Discover |
| --- | --- |
| 600 px desktop: ![Actual 600px social crop](visual-discovery-evidence/soo-locks/social-600.jpg) | 600 px desktop: ![Actual 600px Discover crop](visual-discovery-evidence/soo-locks/discover-600.jpg) |
| 390 px mobile: ![Actual 390px social crop](visual-discovery-evidence/soo-locks/social-390.jpg) | 390 px mobile: ![Actual 390px Discover crop](visual-discovery-evidence/soo-locks/discover-390.jpg) |
| 160 px compact: ![Actual 160px social crop](visual-discovery-evidence/soo-locks/social-160.jpg) | 160 px compact: ![Actual 160px Discover crop](visual-discovery-evidence/soo-locks/discover-160.jpg) |

Same-agent, non-blind expert visual inspection of six actual raster thumbnails (not a browser platform simulator or human visitor study): PASS on both crops at all three widths. At 600 px both bow profiles, lock approach and central infrastructure remain visible; names are partially legible, not a design requirement. At 390 px both freighters and waterway remain distinguishable without clipped primary subjects. At 160 px the two vessel silhouettes remain distinct, although names and detail cannot be read; there is no essential embedded text. The central lamp/post and muted historical palette are minor limitations, not crop failures. The image communicates maritime watching, not the literal schedule interface; paired title/description must convey scheduling. No live timestamp, AIS data or safety rating is fabricated.

### Release disposition

Image production and standalone thumbnail acceptance are complete. Page metadata activation and its regression coverage are implemented in PR #2248. The owner has supplied an authenticated hosted-preview inspection record: desktop rendering and the visible historical-image attribution passed; the preview-served head bytes were not read directly and the hosted preview was not visually inspected at mobile width. Automated browser acceptance for the unchanged page implementation passed at 360, 390, 768, 1280 and 1440 px. The implementation head passed its exact-head CI, renderer tests, production build and emitted-page audit; any later documentation-only commits are checked separately at the current PR head. See the PR checks for the final-head result. Owner merge authorization is conditional on all release gates. Production crawlability, platform-specific social-card selection/rendering and commercial uplift are not claimed until after merge and live verification. No ads, canonical or runtime changes are made. The activation remains limited to page 1; pages 2–10 stay queued. Five open PRs at intake meant no sixth PR, not a prohibition on completing or merging this existing PR once authorized.



### Live activation preflight (2026-12-10)

The public canonical still served the old og:image and twitter:image reference to /soo-locks/og-card.png; a fresh byte fetch returned HTTP 404, and that file is absent from the repository. Both approved replacements are reachable at their first-party URLs as image/jpeg: social 1200 x 630 (143859 bytes) and Discover 1200 x 675 (139786 bytes), matching the manifest digests. The current main page source also still referenced the missing og-card.png, so the cause was unperformed page-source activation, not a stale cache. GitHub's Vercel status for merge commit 40ea49f6 and current main reported success; the connected Vercel deployment-detail API could not resolve the mapped project/deployment, so production-alias attribution remains NOT VERIFIED. The activation PR changes the page source and preserves the existing protected preview, API and noindex controls.

## Owner-directed activation order — current sequence (December 11, 2026)

This explicit owner sequence supersedes the provisional intake ranking above for release sequencing only; it is not a measured ranking. All ten of ten activations are complete and live. Michigan Ice was the final activation; both owning and central PRs are merged and production verification passed.

1. /soo-locks/ — done/live.
2. /michigan-snow-totals/ — done/live.
3. /heirloom-tomatoes-michigan/ — done/live.
4. /michigan-ski-hills/ — done/live.
5. /white-christmas-michigan/ — done/live through `izworskic/national-white-christmas`.
6. /great-lakes-freighter-tracking/ — done/live through `izworskic/chrisizworski-com`.
7. /northern-lights-michigan/ — done/live through `izworskic/chrisizworski-com`.
8. /welland-canal/ — done/live.
9. /duluth-canal-park/ — done/live.
10. /michigan-ice/ — done/live; owner PR #4 and central PR #2272 merged; production verified; cohort complete 10/10.

All ten cohort activations are complete and live. This records-only PR modifies only the Michigan Ice catalog, cohort and evidence records; no page source, runtime code, assets, or workflows are changed.


## Michigan Snow Totals: page 2 source and metadata activation (2026-12-11)

The generic `/og-image.png` reference is replaced in the Snow Totals page source with a dedicated social card; JSON-LD points to a separate Discover image. The existing `max-image-preview:large` directive, canonical URL, Person identity and page content are preserved.

- **Original:** [NWS Marquette historical May 2023 snowstorm archive](https://www.weather.gov/mqt/HistoricMay2023Snow), original image [DJ9.jpg](https://www.weather.gov/images/mqt/PastEvents/May2023Snowstorm/DJ9.jpg).
- **Creator and credit:** Daniel Jablonski, National Weather Service Marquette.
- **Rights:** Public domain U.S. federal government work; retain photographer and NWS attribution.
- **Alt:** Heavy snow falls at night around the National Weather Service Marquette office during the May 2023 Upper Peninsula snowstorm; photo by Daniel Jablonski.
- **Caption:** The National Weather Service Marquette office and a snow-covered evergreen during the May 2023 Upper Peninsula snowstorm.
- **Working master:** `../public/assets/visual-discovery/michigan-snow-totals-source.webp`, 1200 × 675, 116594 bytes, SHA-256 `7e04cc60febc96f4b8f2e2d76b2f902585d9095ca63571985a419832e8020cb0`. This is a centered working crop from the NWS original, not the original full-resolution file.
- **Social:** `../public/assets/visual-discovery/michigan-snow-totals-social.jpg`, 1200 × 630, 244485 bytes, SHA-256 `cfa0fb0a54ebde367ff7ab7025bda57eb404de0619e75a24d437ab58e90de118`.
- **Discover:** `../public/assets/visual-discovery/michigan-snow-totals-discover.jpg`, 1200 × 675, 253808 bytes, SHA-256 `9f740d094505888df1cc5f1e110c045c67d36c06a9752df746dd9b94cc5c3f2a`.

The photo is historical context only; it is not a current snowfall report, a live observation or a forecast. Native Pillow 11.3.0 outputs supersede the initial derivatives. All six actual thumbnail inspections passed (same-agent non-blind); see the [source and image evidence](visual-discovery-evidence/michigan-snow-totals.md). Owner desktop inspection applies to the previous head only. Exact-head CI, hosted final-head inspection, engineering review and post-merge production verification remain separate. No search or revenue uplift is claimed.


## Heirloom Tomatoes activation record — 2026-12-11

Intake: checked three open PRs (#2246, #2257 and #2259) and their changed paths; none overlaps the Heirloom Tomatoes route, its assets, the shared Visual Discovery catalog or preview test. Main was at `fc76a2d60ebafb9c18dc7d4faf5be7bb7080286e`; its required workflow runs were terminal successful and Vercel status checks were successful at intake.

The live canonical already used the owner-authored yellow-tomato photograph in OG/Twitter metadata. A fresh cache-bypassing fetch confirmed the image asset was reachable as JPEG. At intake, the page had no JSON-LD primary-image association and no `max-image-preview:large` directive; the catalog entry was `queued-source-review` and had no accepted derivatives. The selected source is the existing owner photograph, not the misnamed `chris-izworski-heirloom-tomato-harvest.jpg` file (whose actual image bytes show flowers).

The final source, rights record, separate crops, exact hashes and six thumbnail inspections are documented in [the Heirloom Tomatoes evidence record](visual-discovery-evidence/heirloom-tomatoes-michigan.md). The exact-head Vercel preview remains subject to owner browser inspection before merge.
