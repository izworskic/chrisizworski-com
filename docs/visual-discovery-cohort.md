# Visual Discovery first cohort: draft design and source audit

Change-intake rechecked December 11 before implementation: three open PRs inspected (#2263, #2262 and #2259); no overlapping cohort page or OS-doc work. Two PR slots remain under the five-open-PR cap. Current main is 4a0350aa; the prior photo-evidence commit was rebased onto it before implementation. Current private daily growth snapshot NOT MEASURED. November Google Search Console report delivered December 8 inspected privately: Soo Locks is the top click performer; heirloom tomatoes and Welland are top performers and rising; Great Lakes ship tracker query is rising. December 8 site report indicates White Christmas, Snow Totals and heirloom tomato interest. Page-level impressions, CTR and attributable revenue remain NOT MEASURED. Revised provisional order prioritizes observed performance, seasonal relevance and image deficiency. Existing winter pilot already has two distinct assets; do not duplicate. Soo Locks page 1 is live; Michigan Snow Totals page 2 was completed and merged December 11. The current owner-directed activation is Heirloom Tomatoes; Michigan Ski Hills is deliberately deferred until PR #2246 merges. This change is limited to the Heirloom Tomatoes page and its supporting files.

## Owner-directed activation order (2026-12-11)

Soo Locks (done/live) → Michigan Snow Totals (done/merged December 11) → Michigan Ski Hills (deferred while PR #2246 is active) → Heirloom Tomatoes (current activation) → White Christmas → Freighter Tracking → Northern Lights → Welland Canal → Duluth Canal Park → Michigan Ice. Resume Michigan Ski Hills after PR #2246 merges. This activation does not touch the ski page or PR #2246.

| Priority | Canonical | Current evidence | Art direction and visitor decision | Existing source / visual evidence |
| --- | --- | --- | --- | --- |
| 1 | /soo-locks/ | old declared og-card.png returns HTTP 404; approved social and Discover derivatives are reachable as JPEG | lock passage and viewing-window planner, real lock geography | [existing planner evidence](../artifacts/soo-lock-watch/evidence/after-lock-watch-1280.png) |
| 2 | /heirloom-tomatoes-michigan/ | live OG/Twitter use an owner-authored yellow tomato photo; this activation adds dedicated social/Discover derivatives, a JSON-LD primary image and max-image-preview:large | photo-led variety choice: yellow heirloom tomatoes ripening on the vine, with truthful caption, alt text and explicit owner credit | [owner-authored source photo](../public/assets/garden/chris-izworski-fresh-harvested-tomatoes.jpg); [creator/copyright gallery](../public/chris-izworski-photos/index.html); date taken NOT VERIFIED |
| 3 | /welland-canal/ | distinctive photo already present | canal lock sequence and where to watch; retain if crop passes | [existing photo](../public/assets/welland/photos/hero-algoberta.jpg) |
| 4 | /michigan-snow-totals/ | page 2 draft activation; generic og-image.png replaced in source; exact-head release verification pending | map-led snow totals decision; keep historical image distinct from live reports and forecast data | [NWS Marquette May 2023 source photo](https://www.weather.gov/mqt/HistoricMay2023Snow); [existing map screenshot](visual-pilots/michigan-snow-totals/after-map-1280.png) |
| 5 | /great-lakes-freighter-tracking/ | general owner photo; growth priority | cartographic wide view of real lakes, clearly illustrative ship search, no live markers fabricated | [current image](../public/assets/search/chris-izworski-great-lakes.jpg); [live tool](https://chrisizworski.com/great-lakes-freighter-tracking/) |
| 6 | /northern-lights-michigan/ | generic banner; event-driven | dark sky and regional visibility decision; no invented forecast | [existing rendered evidence](experience-briefs/aurora-comparison/after-1280.webp) |
| 7 | /michigan-ski-hills/ | source and rights verified; three binaries committed with exact hashes; six 160/390/600 px thumbnails reviewed PASS; hub-only metadata; max-image-preview:large, Person identity and merged PR #2246 verdict layer preserved; exact-head CI/preview pending | photo-led archival preview of The Highlands; historical, not current conditions |
| 8 | /michigan-ice/ | pilot dedicated dated chart; preserve unless better | observed ice by lake, not ice thickness/safety | [existing historical chart](../public/assets/search/michigan-ice-cover-historical-2025-02-21.jpg); [pilot provenance](winter-search-image-preview-pilot.md) |
| 9 | /frozen-lighthouses-michigan/ | pilot dedicated rights-cleared WebP | photo-led historical ice-covered light; future spray outlook separate | [existing photo](../public/assets/frozen-lighthouse-photos/st-joseph-winter-1280.webp); [pilot provenance](winter-search-image-preview-pilot.md) |
| 10 | /duluth-canal-park/ | external Wikimedia URL | recognizable canal and viewing/arrival decision, rights-cleared local copy if verified | [existing tool evidence](shipping-growth-2026-11-09/duluth-monitor.png) |

White Christmas is rising and seasonally urgent but is independently owned by national-white-christmas. It merits parallel owner-repository prioritization before Christmas; Mackinac Bridge already has a distinct image and moves to the next cohort. Do not edit its mirror here. Re-rank against available private Search Console, AdSense and comparable seasonal signals before page activation. This set is not a measured top-ten claim.

## Review gallery
The images below are existing source evidence, not newly released share images. Screenshots are design references only, not eligible metadata without dated crop and source review.

| Snow Totals | Northern Lights |
| --- | --- |
| ![Existing snow map evidence](visual-pilots/michigan-snow-totals/after-map-1280.png) | ![Existing aurora evidence](experience-briefs/aurora-comparison/after-1280.webp) |
| **Soo Locks** | **Michigan Ice** |
| ![Existing Soo Locks evidence](../artifacts/soo-lock-watch/evidence/after-lock-watch-1280.png) | ![Historical ice chart](../public/assets/search/michigan-ice-cover-historical-2025-02-21.jpg) |
| **Frozen Lighthouses** | **Duluth** |
| ![Historical St. Joseph winter photo](../public/assets/frozen-lighthouse-photos/st-joseph-winter-1280.webp) | ![Existing Duluth evidence](shipping-growth-2026-11-09/duluth-monitor.png) |
| **Welland** | **Mackinac** |
| ![Existing Welland photo](../public/assets/welland/photos/hero-algoberta.jpg) | ![Existing bridge photo](../public/assets/search/mackinac-bridge-live.jpg) |

Next action: complete exact-head CI, rendered acceptance and Vercel preview review for the Snow Totals page 2 activation. Production verification and search/revenue outcomes are not asserted.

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

## Owner-directed activation order (2026-12-10)

This explicit owner order supersedes the provisional intake ranking above for release sequencing only; it is not a measured ranking. Each page remains a separately governed activation. Do not start a later page until the current page's activation is complete.

1. /soo-locks/ — page 1; this PR only.
2. /michigan-snow-totals/.
3. /michigan-ski-hills/.
4. /heirloom-tomatoes-michigan/.
5. /white-christmas-michigan/ — separately owned; activate through its owning repository when reached.
6. /great-lakes-freighter-tracking/.
7. /northern-lights-michigan/.
8. /welland-canal/.
9. /duluth-canal-park/.
10. /michigan-ice/.

Soo Locks page 1 is live. Snow Totals page 2 is the current draft PR; pages 3–10 remain queued. This change modifies only Snow Totals and its supporting source, image, manifest, test and evidence files.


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
