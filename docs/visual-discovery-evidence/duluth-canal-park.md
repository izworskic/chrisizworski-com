# Duluth Canal Park Visual Discovery — source and derivative evidence

**Status:** Merged and production-verified on December 11, 2026. PR #2269 was squash-merged at `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`; production deployment `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV` reached READY and the canonical page plus both production image derivatives were independently verified.

- **Owning repository:** `izworskic/chrisizworski-com`
- **Canonical URL:** https://chrisizworski.com/duluth-canal-park/
- **PR:** https://github.com/izworskic/chrisizworski-com/pull/2269
- **Branch:** `agents/visual-discovery-duluth-canal-park-20261211`
- **Reviewed PR head:** `e5bea432dd64e24df00176b421a7507cf15e79c8`
- **Merge commit:** `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`
- **Production deployment:** `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV` (READY; source SHA equals merge commit).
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

## Operating systems and release gates

- **Experience OS:** truthful archival visual; no implication that the photo is live; scan border removed; subject legibility verified at thumbnail sizes.
- **Product Engineering OS:** original-byte verification, exact pixel-edge review, derivative dimensions/hashes, six thumbnail artifacts, metadata/schema regression tests, final-head CI and hosted preview gates.
- **change-intake:** central repository owns this canonical page and catalog entry; scope remains Duluth-only. No other PR or product is changed.
- **Image/thumbnail checks:** PASS — source and rights verified, both derivatives and six 160/390/600 px thumbnails inspected; scan-edge artifact removed.
- **Owner preview inspection:** PASS — Chris inspected the final exact-head preview at `https://chrisizworski-jb4mgdtfe-izworski-gmailcoms-projects.vercel.app/duluth-canal-park/` (head `e5bea432dd64e24df00176b421a7507cf15e79c8`). Page and live AIS layer rendered; archival caption/attribution and Built by Chris Izworski were present; social 1200 × 630 and Discover 1200 × 675 were clean with no cyan scan-edge strip.
- **Merge:** PASS — PR #2269 squash-merged with Chris's authorization; merge commit `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`.


## Production verification — December 11, 2026

- **Implementation PR:** [#2269](https://github.com/izworskic/chrisizworski-com/pull/2269), squash-merged.
- **Reviewed PR head:** `e5bea432dd64e24df00176b421a7507cf15e79c8`.
- **Merge commit:** `0352d27c4b2249d9803f60aa0bf5f9d5b3be64d5`.
- **Vercel deployment:** `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV`, target `production`, state **READY**, source SHA equal to the merge commit.
- **Production alias:** https://chrisizworski.com
- **Canonical page:** https://chrisizworski.com/duluth-canal-park/

### Canonical HTML and structured data

| Check | Observed production value |
| --- | --- |
| Canonical | `https://chrisizworski.com/duluth-canal-park/` |
| `og:image` | `https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-social.jpg` |
| `twitter:image` | Same 1200 × 630 social derivative |
| Social image type/dimensions | `image/jpeg`, 1200 × 630 |
| `WebPage.primaryImageOfPage` | `https://chrisizworski.com/duluth-canal-park/#primaryimage` |
| `ImageObject.url` / `contentUrl` | `https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-discover.jpg` |
| `ImageObject` dimensions | 1200 × 675 |
| `max-image-preview` | `large` |
| Person identity | `https://chrisizworski.com/#person` |

### Production image delivery

Both canonical production image URLs were fetched independently after Vercel reported READY. Each returned a successful `image/jpeg` response; the JPEG SOF headers in the actual production bytes decoded to the dimensions below.

| Asset | Production URL | Dimensions | Fetch |
| --- | --- | ---: | --- |
| Social | https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-social.jpg | 1200 × 630 | PASS — image/jpeg |
| Discover | https://chrisizworski.com/assets/visual-discovery/duluth-canal-park-discover.jpg | 1200 × 675 | PASS — image/jpeg |

### Live production data presentation

A fresh production render showed the live AIS check at **6:30 PM CT**, **9 nearby AIS reports**, **1 supported passage candidate**, **19 camera feeds** and **3 viewing spots**. The live Leaflet map and camera network rendered. The page clearly distinguishes the live vessel data from the archival Edgar B. Speer photograph; the caption says capture date unknown and that it does not show current conditions or live vessel positions. EPA GLNPO / U.S. Army Corps of Engineers credit and the visible Chris Izworski byline were present.

The first canonical fetch occurred during deployment propagation and returned the previous image metadata. No production pass was claimed on that response. After deployment `dpl_Gn5QYEa97jJ6iAS5tWGahciznxuV` reached READY, a fresh canonical fetch returned the exact social/Discover metadata above and both production JPEGs loaded at their required dimensions.

### Catalog convention

The main catalog remains `draft source catalog; approved-source-candidate means source may be rendered, not release approved`; Duluth remains `approved-source-candidate`. This matches the seven live entries in the central repository. White Christmas remains separately owned by `izworskic/national-white-christmas`. No invented `active` state or renderer transition was introduced.
