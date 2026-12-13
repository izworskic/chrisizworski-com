# Great Lakes Freighter Tracking — Visual Discovery evidence

**Status:** PR #2265 exists and remains draft. Source, derivative, thumbnail and response evidence were verified on head `a50b3596eee48485a04948c861da8e3d449e1313`; Chris's browser inspection of that head passed. This evidence-only update advances the branch, so exact-head CI, preview response checks and owner browser inspection must be repeated on the resulting new head before merge.  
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

## Composition decision and preview-specific rubric

### Alternatives compared

| Composition | Strength | Why it was not selected |
| --- | --- | --- |
| Photo-led | A recognizable freighter and Duluth's Aerial Lift Bridge immediately communicate Great Lakes shipping. | A single vessel at one port is too geographically narrow for a tracker covering five lakes and multiple corridors; the basin context would be subordinate. |
| Tool-output-led | A screenshot of the live AIS interface would show the actual product interaction. | Dense map controls and dynamic vessel positions become illegible at search-thumbnail size; a captured operational state could become stale or imply that the image itself contains current AIS positions. |
| **Map-led, photo-supported — selected** | The Great Lakes Basin map establishes the full geographic system while the authentic *Edgar B. Speer* photograph supplies a recognizable freighter and maritime context. | The photograph is archival and its capture date is unknown; that limitation is stated visibly and the composition does not imply live positions. |

The map-led composition best represents the visitor's decision: explore freighter traffic across the Great Lakes, not view one ship at one location. The actual live map remains on the page as the interactive tool. The preview image is a truthful representative image, not a screenshot or substitute for live AIS.

### Preview-specific rubric (Visual Discovery; not EVS)

**Result: 97/100 — PASS.** Same-agent, non-blind expert assessment based on the actual source, six raster thumbnails and owner inspection of the exact-head Vercel preview. This is not a human preference study or independent review.

| Dimension | Score | Evidence and limitation |
| --- | ---: | --- |
| Purpose recognition | 25/25 | Real Great Lakes freighter, Duluth bridge and five-lake basin map immediately identify the maritime/geographic subject. The live tracker and page title supply the product action. |
| Distinctiveness | 19/20 | A specific real vessel/bridge scene paired with the Great Lakes Basin map is distinct from the generic owner photograph. One point withheld because the photograph depicts one port and one vessel rather than the full network; the map mitigates this. |
| Thumbnail readability | 14/15 | All six actual JPEG thumbnails passed at 160, 390 and 600 px. Freighter and bridge remain identifiable at 160 px; geography remains visible; text is legible at 390 and 600 px. Fine map and credit detail is necessarily limited at 160 px. |
| Search intent | 15/15 | Dedicated social and Discover images, alt text and page metadata all describe Great Lakes freighter tracking; the image does not pretend to show live positions. |
| Authentic evidence | 15/15 | The actual Edgar B. Speer photograph and public-domain federal basin map have documented sources and rights; EPA GLNPO credit is retained; unknown photo date and non-current status are explicit. |
| Brand consistency | 9/10 | The image is restrained and documentary rather than logo-led; the page retains the Chris Izworski identity and visible creator attribution. One point withheld because the image itself uses little overt site-brand styling, intentionally avoiding a logo-dominated search image. |

**Full Experience Value Score (EVS): NOT SCORED.** This is a metadata/preview-image activation, not a substantial redesign or changed primary visitor journey. No full EVS score, human outcome or measured search/revenue uplift is claimed. The preview-specific rubric above does not replace Experience OS creative acceptance where it is required, or separate engineering acceptance.

## Metadata wiring

- `og:image`: `https://chrisizworski.com/assets/visual-discovery/great-lakes-freighter-tracking-social.jpg` (1200 × 630).
- `twitter:image`: the same social derivative (1200 × 630).
- `og:image:secure_url`, `og:image:type`, `og:image:width`, `og:image:height`, `og:image:alt`, and `twitter:image:alt` are aligned to the social derivative.
- `WebPage.primaryImageOfPage` references `https://chrisizworski.com/great-lakes-freighter-tracking/#primaryimage`.
- The referenced `ImageObject.url` and `contentUrl` both use the Discover derivative (1200 × 675).
- `robots` includes `max-image-preview:large`.
- The image sitemap now points this canonical to the social derivative.
- The existing Chris Izworski Person schema and canonical identifier `https://chrisizworski.com/#person` are preserved. The visible **Built by Chris Izworski** attribution remains; the separate small preview credit retains both federal-source credits and the archival/non-current disclosure.

## Exact response and metadata verification (head `a50b3596eee48485a04948c861da8e3d449e1313`)

The preview deployment was independently retrieved through Vercel's protected-deployment fetch. Deployment ID: `dpl_AnaPAq8KmJGSpNVVNYEoSzvswhXR`; state `READY`; source branch `agents/visual-discovery-freighter-tracking-20261211`; source commit exactly the head above.

### Indexing and noindex controls

| Request | Actual response | Observed crawler control |
| --- | --- | --- |
| Production canonical `https://chrisizworski.com/great-lakes-freighter-tracking/` | HTTP 200; `text/html; charset=utf-8`; self-canonical | No `X-Robots-Tag` header and no `noindex` robots meta. The production canonical is indexable. It still serves the pre-PR generic image metadata until this draft is merged. |
| Production direct `/api/freighter-page` | HTTP 200; `text/html; charset=utf-8` | `X-Robots-Tag: noindex, nofollow`. |
| Preview canonical route on the Vercel `.vercel.app` host | HTTP 200; `text/html; charset=utf-8`; canonical points to the production canonical above | `X-Robots-Tag: noindex, nofollow, noarchive`. The preview is deliberately not indexable. |
| Preview direct `/api/freighter-page` | HTTP 200; `text/html; charset=utf-8` | `X-Robots-Tag: noindex, nofollow`. |
| Preview social and Discover JPEGs | HTTP 200; `image/jpeg` | `X-Robots-Tag: noindex, nofollow, noarchive` on both preview-host asset responses. |

The page-level preview meta remains `<meta name="robots" content="max-image-preview:large">`; this does not remove the preview host's response-header noindex. The public production canonical has no noindex header/meta, while the direct API and Vercel preview host remain excluded.

### Actual preview metadata values

- Canonical: `https://chrisizworski.com/great-lakes-freighter-tracking/`.
- `og:image`: `https://chrisizworski.com/assets/visual-discovery/great-lakes-freighter-tracking-social.jpg`.
- `og:image:type`: `image/jpeg`; `og:image:width`: `1200`; `og:image:height`: `630`.
- `twitter:image`: the same social URL; `twitter:card`: `summary_large_image`.
- Robots meta: `max-image-preview:large`.
- JSON-LD `WebPage.primaryImageOfPage.@id`: `https://chrisizworski.com/great-lakes-freighter-tracking/#primaryimage`.
- Referenced JSON-LD `ImageObject.url` and `contentUrl`: `https://chrisizworski.com/assets/visual-discovery/great-lakes-freighter-tracking-discover.jpg`; `encodingFormat`: `image/jpeg`; `width`: `1200`; `height`: `675`.
- Person `@id`: `https://chrisizworski.com/#person`.
- Visible page attribution: **Built by Chris Izworski**.
- Visible photo/map credit includes the U.S. Army Corps of Engineers and U.S. EPA Great Lakes National Program Office. Visible disclosure: **“Archival image only; it does not show current conditions or AIS positions.”**

### Actual preview image responses and byte identity

| Asset | HTTP status | Content-Type | Content-Length | ETag | Verified dimensions |
| --- | ---: | --- | ---: | --- | ---: |
| Social | 200 | `image/jpeg` | 137,649 | `"a050e45499478521712e1998ef03fb3e"` | 1200 × 630 |
| Discover | 200 | `image/jpeg` | 141,125 | `"60bc0360bbcbd15c1c7e7518fda6bb13"` | 1200 × 675 |

For each response, the Vercel `Content-Length` equals the exact committed JPEG byte count. The ETag equals the MD5 computed independently from the corresponding binary blob on the inspected branch, establishing that the preview served the committed bytes. The JPEG headers decoded from those same committed blobs confirm the dimensions above; the catalog SHA-256 digests remain recorded in the derivative table. Both preview asset responses also carry the expected preview-host noindex header.

### Owner visual inspection

Chris reports that the exact preview at head `a50b3596eee48485a04948c861da8e3d449e1313` rendered the live map, visible **Built by Chris Izworski** attribution, source credit and archival/non-current disclosure. He inspected the actual social derivative at 1200 × 630 and Discover derivative at 1200 × 675 and confirmed the Edgar B. Speer/Aerial Lift Bridge subject, Great Lakes map, legibility and crop. This is recorded as owner-supplied browser evidence, not as an agent-operated browser session.

The above preview and response checks apply to head `a50b3596eee48485a04948c861da8e3d449e1313`. The documentation update itself creates a new PR head. Its Vercel preview and exact-head checks must be reverified, and Chris must inspect that new exact head before merge.

## Scope protection

No AIS provider, vessel-data, map, search, route, ad, canonical, title, H1, or visitor-interaction logic was changed. The public page change is limited to preview metadata, a small source-credit note, and its primary-image structured data. The only shared files changed are the Visual Discovery catalog, cohort record, image sitemap, evidence, and regression tests.

## Release status

- PR [#2265](https://github.com/izworskic/chrisizworski-com/pull/2265) exists, is open and remains draft; no merge is authorized.
- On head `a50b3596eee48485a04948c861da8e3d449e1313`, the PR branch was 19 commits ahead of main and 0 behind; Vercel deployment was `READY`.
- The exact-head owner browser inspection of `a50b3596eee48485a04948c861da8e3d449e1313` passed, as recorded above.
- Winter sprint live-source health initially failed twice on the Snowmobile season gate (`HTTP 504 /api/snowmobile`); the Freighter source contract passed on both attempts. Attempt 3 on the same head passed all 15/15 source checks, including Snowmobile (7 regions, season active). No code changed between attempts. This is a transient external/live-source failure, not a Freighter PR regression; no Snowmobile or other-page changes were made.
- At the time of the evidence update, all exact-head checks for `a50b3596eee48485a04948c861da8e3d449e1313` were terminal. The evidence-only commit creates a new head and invalidates that head-specific CI/deployment receipt; new-head CI and Vercel response verification are required.
- Chris must inspect the new exact-head Vercel preview in his browser before merge. Keep PR #2265 draft; do not merge or mark ready.

