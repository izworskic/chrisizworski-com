# Great Lakes Freighter Tracking — Visual Discovery evidence

**Status:** source and derivative evidence complete; PR and exact-head release gates pending; owner browser inspection required before merge.  
**Canonical:** https://chrisizworski.com/great-lakes-freighter-tracking/  
**Owning repository:** `izworskic/chrisizworski-com`  
**Review date:** 2026-12-11

## Ownership verification

The Visual Discovery catalog entry `great-lakes-freighter-tracking` identifies `/great-lakes-freighter-tracking/`. In this repository:

1. `vercel.json` rewrites that route to `/api/freighter-page`.
2. `api/freighter-page.js` delegates through `lib/freighter-page.js`.
3. The handler reads `public/great-lakes-freighter-tracking/index.html`.
4. The page code and metadata therefore live in `izworskic/chrisizworski-com`; no separate freighter repository owns this route.

## Live metadata diagnosis before activation

A fresh HTML retrieval of the production canonical on 2026-12-11 showed:

- `og:image` and `twitter:image` both used `/assets/search/chris-izworski-great-lakes.jpg`, the generic owner photograph.
- The same generic image was declared as a 1200 × 630 JPEG.
- The JSON-LD graph contained the existing Chris Izworski Person and WebApplication records but no `WebPage.primaryImageOfPage` and no primary `ImageObject`.
- No `max-image-preview:large` robots directive was present.
- The canonical URL and the existing Chris Izworski Person identifier were correct.

## Rights-checked photo and map sources

### Freighter photograph

- **Subject:** the Great Lakes freighter *Edgar B. Speer* passing beneath Duluth's Aerial Lift Bridge.
- **Source page:** https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg
- **Original file:** https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg
- **Creator/credit:** U.S. Army Corps of Engineers; individual photographer not identified. The image is from the U.S. EPA Great Lakes National Program Office image collection.
- **Rights basis:** public-domain U.S. federal government work. The EPA GLNPO collection's reuse instructions require credit to the U.S. EPA Great Lakes National Program Office. That credit and a source link are retained visibly on the page and in the ImageObject metadata.
- **Capture date:** unknown. The file was visually inspected as an archival photograph; it is explicitly disclosed as historical and not a current condition or current AIS position.
- **Original bytes:** 933,630; 2860 × 1912 JPEG.
- **Wikimedia SHA-1:** `57b1e74df815dbec0e600b8bf622dadb338dccca`.
- **Verified SHA-256:** `e4b80d41f7282ebca919cfab2e1c6e04e1ab32a04c435df9f705f444651b9a8c`.

### Great Lakes Basin map

- **Source page:** https://commons.wikimedia.org/wiki/File:Great_lakes_basin.jpg
- **Original file:** https://upload.wikimedia.org/wikipedia/commons/e/e2/Great_lakes_basin.jpg
- **Creator/credit:** U.S. Army Corps of Engineers, Detroit District; individual author not identified.
- **Rights basis:** public-domain U.S. federal government work.
- **Map date:** 2007-09-03.
- **Original bytes:** 691,649; 1650 × 1275 JPEG.
- **Wikimedia SHA-1:** `5f047051bb9fc71353488a2bd78dd7dd82872c23`.
- **Verified SHA-256:** `21fcb89bde3097693690ab4ed9a0c35b16bca045500be45dfc6a2a86ffd9587c`.

No Creative Commons alternative was needed. Both source works are public-domain U.S. federal materials. The composite uses the freighter photograph as its subject and the basin map as static geographic context. It contains no fabricated live vessel markers, routes, or arrival predictions.

## Original-byte inspection and rendering

The temporary branch-scoped GitHub Actions renderer downloaded both original files and checked exact byte counts, SHA-1 digests, JPEG formats, and pixel dimensions before processing. It generated the working master and both derivatives using the repository's pinned Pillow 11.3.0 renderer. The temporary asset-renderer workflow was removed after successful generation. A separate one-time branch-scoped freshness workflow ran `node scripts/stamp-freshness.mjs --changed`, stamped zero pages, synchronized one sitemap entry, and was also removed. No temporary workflow remains in the final PR diff.

- **Renderer run:** https://github.com/izworskic/chrisizworski-com/actions/runs/48861623889
- **Result:** success.
- **Freshness sync:** [run 48863582170](https://github.com/izworskic/chrisizworski-com/actions/runs/48863582170) succeeded; `public/sitemap.xml` now records `2026-12-11` for this canonical, matching the page's `dateModified`.
- **Working master:** `public/assets/visual-discovery/great-lakes-freighter-tracking-source.webp`, 1600 × 900, 192,280 bytes, WebP.
- **Working-master SHA-256:** `c87e850bb7fbeb0391d399fd5bd61e7c723ccf5b25b23764c7902729e3779749`.

## Final derivatives

| Role | Path | Dimensions | Bytes | SHA-256 |
| --- | --- | ---: | ---: | --- |
| Social | `public/assets/visual-discovery/great-lakes-freighter-tracking-social.jpg` | 1200 × 630 | 137,649 | `d6c412861a2772d1db5957d3768473e84dc3d5592a875fc31771733da56ec333` |
| Discover | `public/assets/visual-discovery/great-lakes-freighter-tracking-discover.jpg` | 1200 × 675 | 141,125 | `f2494805e7ea8ddba97f096f3e5ce67d742c67742291ad92f4ab6b9fdff950ab` |

The renderer generated each role from the 1600 × 900 working master with its manifest-defined crop. Both outputs are JPEGs and remain below the 300 KiB ceiling.

## Thumbnail review

The six actual JPEG thumbnails were inspected at 160, 390 and 600 pixels wide. The freighter and bridge remain identifiable at 160 px; the Great Lakes geography remains visible; the text is legible at 390 and 600 px; no primary subject is clipped; and no live-position marker is implied.

| Width | Social | Discover |
| --- | --- | --- |
| 160 px | ![Social 160](great-lakes-freighter-tracking/social-160.jpg) | ![Discover 160](great-lakes-freighter-tracking/discover-160.jpg) |
| 390 px | ![Social 390](great-lakes-freighter-tracking/social-390.jpg) | ![Discover 390](great-lakes-freighter-tracking/discover-390.jpg) |
| 600 px | ![Social 600](great-lakes-freighter-tracking/social-600.jpg) | ![Discover 600](great-lakes-freighter-tracking/discover-600.jpg) |

| Thumbnail | Dimensions | Bytes |
| --- | ---: | ---: |
| Social 160 | 160 × 84 | 4,928 |
| Social 390 | 390 × 205 | 21,636 |
| Social 600 | 600 × 315 | 45,443 |
| Discover 160 | 160 × 90 | 5,100 |
| Discover 390 | 390 × 219 | 22,326 |
| Discover 600 | 600 × 338 | 47,227 |

**Thumbnail review result: PASS.** The archival-photo label and the "NO LIVE VESSEL POSITIONS" map-panel label preserve context without fabricating live data.

## Metadata wiring

- `og:image`: `https://chrisizworski.com/assets/visual-discovery/great-lakes-freighter-tracking-social.jpg` (1200 × 630).
- `twitter:image`: the same social derivative (1200 × 630).
- `og:image:secure_url`, `og:image:type`, `og:image:width`, `og:image:height`, `og:image:alt`, and `twitter:image:alt` are aligned to the social derivative.
- `WebPage.primaryImageOfPage` references `https://chrisizworski.com/great-lakes-freighter-tracking/#primaryimage`.
- The referenced `ImageObject.url` and `contentUrl` both use the Discover derivative (1200 × 675).
- `robots` includes `max-image-preview:large`.
- The image sitemap now points this canonical to the social derivative.
- The existing Chris Izworski Person schema and canonical identifier `https://chrisizworski.com/#person` are preserved. The visible **Built by Chris Izworski** attribution remains; the separate small preview credit retains both federal-source credits and the archival/non-current disclosure.

## Scope protection

No AIS provider, vessel-data, map, search, route, ad, canonical, title, H1, or visitor-interaction logic was changed. The public page change is limited to preview metadata, a small source-credit note, and its primary-image structured data. The only shared files changed are the Visual Discovery catalog, cohort record, image sitemap, evidence, and regression tests.

## Release status

- Source rights and exact original bytes: verified.
- Working master and both derivatives: generated and hash-recorded.
- Six thumbnail reviews: PASS.
- Exact-head CI and Vercel preview: pending final PR creation and verification.
- Owner browser inspection of the exact-head Vercel preview: required.
- Merge: explicitly withheld until Chris inspects the page, both preview derivatives, and metadata in the browser.
