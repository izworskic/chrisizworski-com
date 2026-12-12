# Duluth Canal Park Visual Discovery — source and derivative evidence

**Status:** Merged and production-verified on December 11, 2026. PR #2269 merged at `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`; production deployment `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV` reached READY.

- **Owning repository:** `izworskic/chrisizworski-com`
- **Canonical URL:** https://chrisizworski.com/duluth-canal-park/
- **PR:** https://github.com/izworskic/chrisizworski-com/pull/2269
- **Branch:** `agents/visual-discovery-duluth-canal-park-20261211`
- **Implementation head:** `e5bea432dd64e24df00176b421a7507cf15e79c8`
- **Merge commit:** `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`
- **Production deployment:** `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV` (READY; source main SHA `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`)
- **Catalog:** `config/visual-discovery.json`, ID `duluth-canal-park`

## Production diagnosis

The original production HTML used the dynamic `/api/duluth-social-card` endpoint for both Open Graph and Twitter images and reused that social image in JSON-LD. This activation provides separate first-party derivatives: a 1200 × 630 social image and a 1200 × 675 Discover image. The canonical Chris Person entity and `max-image-preview:large` were already present in production and are retained.

## Source, rights and historical disclosure

- **Original:** [USEPA GL collection 148 — Duluth Aerial Lift Bridge](https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg)
- **Direct file:** https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg
- **Subject:** the lake freighter Edgar B. Speer passing beneath Duluth's Aerial Lift Bridge at the Duluth-Superior Harbor.
- **Collection:** U.S. EPA Great Lakes National Program Office (GLNPO).
- **Creator/author credit:** U.S. Army Corps of Engineers; photographer unknown.
- **Rights basis:** Wikimedia Commons identifies the file as a U.S. federal-government work in the public domain under 17 U.S.C. §105. The Commons record quotes the EPA GLNPO collection reuse notice requiring credit to the U.S. EPA Great Lakes National Program Office. Page caption and ImageObject retain this attribution and source link.
- **Capture date:** unknown. January 24, 2008 is the upload date, not a capture date. No capture date is asserted.
- **Historical disclosure:** visible caption, Open Graph/Twitter alt text and JSON-LD state that the photograph does not show current conditions or live vessel positions.

### Original-byte verification

GitHub Actions run [#48896445429](https://github.com/izworskic/chrisizworski-com/actions/runs/48896445429) downloaded the exact Commons original. Wikimedia imageinfo byte count and SHA-1 matched the downloaded bytes; Pillow decoded the original as a 2860 × 1912 JPEG. The same exact original was re-downloaded and re-verified in the scan-edge correction run [#48901852229](https://github.com/izworskic/chrisizworski-com/actions/runs/48901852229).

| Property | Verified value |
| --- | --- |
| Original bytes | 933,630 |
| SHA-1 | `57b1e74df815dbec0e600b8bf622dadb338dccca` |
| SHA-256 | `e4b80d41f7282ebca919cfab2e1c6e04e1ab32a04c435df9f705f444651b9a8c` |
| Format / MIME | JPEG / image/jpeg |
| Dimensions | 2860 × 1912 |

## Scan-edge finding and correction

Chris noticed a thin pale-cyan vertical strip at the extreme left of both original derivatives. Inspection of the original image itself showed that the strip was already present in the source scan; it is a scanner border, not part of the photographed harbor scene. The renderer inspected the original decoded pixels and compared the 40-pixel edge band with the adjacent photographic band.

| Pixel evidence | Result |
| --- | --- |
| Edge band | x=0–39, y=0–1911 |
| Edge band mean RGB | 128.79, 205.54, 237.51 |
| Edge band standard deviation RGB | 19.62, 25.52, 28.80 |
| Adjacent photo band | x=40–79, y=0–1911 |
| Adjacent photo band mean RGB | 75.82, 125.22, 146.67 |
| Finding | Pale-cyan scan border; removed |

The renderer now uses source crop `(40, 111, 2860, 1697)`, then downsizes to a 1600 × 900 WebP working master. This removes the 40-pixel scan edge while preserving the bridge, Edgar B. Speer, canal and lighthouse context. No recolouring, compositing, text overlay or simulated live data was added.

## Working master and derivatives

Rendered with the repository's `scripts/render-visual-discovery.py` and Pillow 11.3.0.

| Asset | Dimensions | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| [Working master](../../public/assets/visual-discovery/duluth-canal-park-source.webp) | 1600 × 900 | 159,400 | `860b7f6f3ce9c9bd027f3df885cfb059b0751364351c5b43c35ed320818b68b7` |
| [Social derivative](../../public/assets/visual-discovery/duluth-canal-park-social.jpg) | 1200 × 630 | 125,398 | `2486f5ff59c1bc10fb9b53f0e77b9905890b655ca652c7ebd85f654a0b786654` |
| [Discover derivative](../../public/assets/visual-discovery/duluth-canal-park-discover.jpg) | 1200 × 675 | 134,875 | `b6537424bfb4fd88d3fcfff79508dcdc4005af85852128692104630debc9cfc3` |

## Six actual thumbnail reviews

All six generated JPEG thumbnails and both full derivatives were inspected after the scan-edge crop. The 160 px versions retain a recognizable bridge and freighter; the 390 and 600 px versions preserve the vessel, bridge span, canal entrance and lighthouse context. The pale-cyan strip is absent. No clipping, awkward crop, text overlay or fabricated live marker is present.

| Derivative | Width | Actual dimensions | Bytes | SHA-256 | Review |
| --- | ---: | ---: | ---: | --- | --- |
| Social | 160 | 160 × 84 | 4,485 | `2625061b825b38fb4fc4fa2c32fded6dafffd01f3ef0b2a3a95218f124967d7c` | PASS |
| Social | 390 | 390 × 205 | 19,817 | `f0ede299225a9b34aacf2a64464fb36ccb166ad4bf689813395a9a3d62b782e6` | PASS |
| Social | 600 | 600 × 315 | 41,675 | `4332136d2a563e8850c4befe858b10e048271150efc2644127488ed35890fca9` | PASS |
| Discover | 160 | 160 × 90 | 4,713 | `e427fddd7b051fcbb673e8f2aec395abf9b90a4d3e5d21f59a9fb8dbb984e1d9` | PASS |
| Discover | 390 | 390 × 219 | 21,107 | `622d0d32371ca0a19a51fb299e3440d3e9869ad7c530e9ab3f8efd8d4267fdc9` | PASS |
| Discover | 600 | 600 × 338 | 43,973 | `5105c8b15158fa6690eb03184c878ca9e2da9fba570242971bf88ccaffe207eb` | PASS |

Thumbnail files and the contact sheet are retained in `docs/visual-discovery-evidence/duluth-canal-park/`.

## Metadata, identity and live-data preservation

- Open Graph `og:image` and Twitter `twitter:image` use the dedicated 1200 × 630 social derivative, with JPEG MIME type, dimensions and archival alt text.
- JSON-LD `WebPage.primaryImageOfPage` and its `ImageObject` use the dedicated 1200 × 675 Discover derivative.
- The Discover ImageObject records creator, EPA GLNPO credit, public-domain legal basis, source page, direct original, unknown capture date and historical-not-live caption.
- `max-image-preview:large` is present.
- Canonical Chris entity remains `https://chrisizworski.com/#person`; visible footer says “Built by Chris Izworski.”
- Existing Duluth AIS, camera network, vessel map, source APIs and changing-conditions logic were not modified.
- The one-time scan-edge renderer completed successfully in run #48901852229 and is removed from the final PR diff.

## Live-cohort catalog precedent

The main-branch catalog at `efd4b7a920ce074b3be9d4a651eaa63baead6efc` has the top-level status `draft source catalog; approved-source-candidate means source may be rendered, not release approved`. The seven already-live entries owned by this repository are all `approved-source-candidate`: `soo-locks`, `michigan-snow-totals`, `heirloom-tomatoes-michigan`, `michigan-ski-hills`, `great-lakes-freighter-tracking`, `northern-lights-michigan` and `welland-canal`. White Christmas is live in its separate owning repository, `izworskic/national-white-christmas`, and is not a central-catalog entry here.

The merge-commit snapshots for PRs #2248, #2258, #2261, #2264, #2265, #2266 and #2267 all retain the same top-level draft status and use `approved-source-candidate` for the activated entry. Soo Locks already had that entry value before its merge; the other six moved from `queued-source-review` to `approved-source-candidate` in their respective merge commits. No live cohort entry transitioned to an `active` or `released` catalog state. The later Welland production-record commit `efd4b7a920ce074b3be9d4a651eaa63baead6efc` updated publication, owner-inspection and production evidence but left the per-entry and top-level catalog statuses unchanged.

Duluth's PR-head catalog entry already uses `approved-source-candidate`, exactly matching the live-cohort convention. This is not a blocker; no new status, renderer filter or catalog-wide transition is warranted.

## Owner exact-head preview inspection and publication approval

Chris inspected the READY Vercel deployment for implementation head `e5bea432dd64e24df00176b421a7507cf15e79c8` (deployment `dpl_BodVQKhUmk6hiiMR5ExHGb8dbRkB`; preview host [chrisizworski-jb4mgdtfe](https://chrisizworski-jb4mgdtfe-izworski-gmailcoms-projects.vercel.app/)). His browser inspection passed:

- The complete page rendered, including the hero, ship schedule, bridge status and Canal Cam.
- The final owner inspection recorded in PR #2269's exact-head receipt (#7639944935) was at 6:04 PM CT and confirmed the live AIS/data layer remained intact, with no approaching ship confirmed at that observation. An earlier 5:41 PM CT observation recorded no approaching ships and bridge down / traffic flowing.
- The visible archival caption, unknown-date / not-current-conditions disclosure, EPA GLNPO and U.S. Army Corps attribution, and “Built by Chris Izworski” attribution were present.
- The social derivative loaded at 1200 × 630 and the Discover derivative at 1200 × 675. Both showed Edgar B. Speer beneath the Aerial Lift Bridge with both lighthouses.
- The pale-cyan scan strip was absent after the crop correction.

This is owner-provided browser evidence, not a claim of independent review. Chris explicitly approved publication and authorized the PR merge. PR #2269 has now merged; production verification is recorded below.

## Production verification — PASS

- **Merge:** PR #2269 squash-merged at `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`.
- **Production deployment:** Vercel deployment `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV`, state READY, target production, source main SHA `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`, production alias `https://chrisizworski.com/`.
- **Propagation checks:** cache-bypassing canonical-page checks at 6:30, 6:31 and 6:35 PM CT confirmed the production HTML and live data layer.
- **Open Graph / Twitter:** both `og:image` and `twitter:image` resolve to [the social derivative](https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-social.jpg); Open Graph declares JPEG and 1200 × 630.
- **Robots:** `index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1` is present.
- **JSON-LD:** `WebPage.primaryImageOfPage` resolves to the `ImageObject` whose `url` and `contentUrl` are [the Discover derivative](https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-discover.jpg), 1200 × 675. The canonical Chris Person entity, public-domain licence, EPA GLNPO / U.S. Army Corps attribution, unknown capture date and not-current-conditions disclosure are present.
- **Asset delivery:** fresh direct reads succeeded for both production image URLs; decoded dimensions are social 1200 × 630 and Discover 1200 × 675.
- **Visible identity and historical truth:** the page displays the archival caption/disclosure, EPA GLNPO / U.S. Army Corps credit and “Built by Chris Izworski”.
- **Live data:** at 6:35 PM CT, the live AIS layer reported 10 nearby AIS reports and 0 supported passage candidates. The page explicitly said no approaching ship was confirmed and that this is not a zero-traffic report. Earlier 6:30–6:31 PM CT rechecks surfaced BAIE COMEAU as one supported candidate, showing the feed refreshes rather than serving a fixed fixture. The camera network was present with 19 feeds, 15 sites and 3 viewing spots; video is intentionally user-initiated.
- **Catalog:** production main retains the cohort convention: top-level `draft source catalog; approved-source-candidate means source may be rendered, not release approved`; Duluth per-entry status `approved-source-candidate`.

## Operating systems and release gates

- **Experience OS:** truthful archival visual; no implication that the photo is live; scan border removed; subject legibility verified at thumbnail sizes.
- **Product Engineering OS:** original-byte verification, exact pixel-edge review, derivative dimensions/hashes, six thumbnail artifacts, metadata/schema regression tests, final-head CI and hosted preview gates.
- **change-intake:** central repository owns this canonical page and catalog entry; scope remains Duluth-only. No other PR or product is changed.
- **Image/thumbnail checks:** PASS.
- **Owner preview inspection:** PASS — Chris inspected the READY preview for implementation head `e5bea432dd64e24df00176b421a7507cf15e79c8` (deployment `dpl_BodVQKhUmk6hiiMR5ExHGb8dbRkB`, preview host `chrisizworski-jb4mgdtfe-izworski-gmailcoms-projects.vercel.app`). The full page, live AIS/bridge/camera layer, visible archival disclosure and credits, Chris attribution, 1200 × 630 social image, 1200 × 675 Discover image and clean scan edge passed Chris's browser inspection. This is owner-supplied evidence, not an independent review.
- **Publication approval:** APPROVED by Chris Izworski on 2026-12-11; owner explicitly authorized merge after the exact-head preview inspection.
- **Merge:** PASS — PR #2269 merged at `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`.
- **Production verification:** PASS — READY deployment, canonical metadata, both derivatives and live data layer verified as recorded above.
