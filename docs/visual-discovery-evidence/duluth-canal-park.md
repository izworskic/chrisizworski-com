# Duluth Canal Park — Visual Discovery activation evidence

## Ownership and scope

- Canonical: https://chrisizworski.com/duluth-canal-park/
- Owning repository: `izworskic/chrisizworski-com`.
- The Visual Discovery catalog entry is in this repository at `config/visual-discovery.json`; the cohort instructions list Duluth as the ninth central-cohort activation, after Welland. The only explicitly separate owner in the cohort is White Christmas (`izworskic/national-white-christmas`).
- The page, its build-time metadata tuner, and its existing live AIS/camera client are in this repository. Vercel project `chrisizworski-com` is connected to this repository; its production deployment source was `main` at `efd4b7a920ce074b3be9d4a651eaa63baead6efc`.
- The owner-authored photo gallery at `public/chris-izworski-photos/index.html` contains no Duluth/Canal Park source photograph. No separate owning repository was found or indicated by the catalog/cohort.
- Scope is the Duluth Canal Park page, its metadata generator, dedicated visual assets, image sitemap/catalog/evidence and regression tests. The live AIS feed, map, camera scripts, APIs, arrival logic, viewing intelligence, analytics and other tool pages are unchanged.

## Production metadata diagnosis (before change)

Inspected the live canonical page on December 11, 2026:

- `og:image` pointed to `https://chrisizworski.com/api/duluth-social-card`.
- `twitter:image` pointed to the same API route.
- JSON-LD `WebPage.primaryImageOfPage` referenced an `ImageObject` at that same API route, declared as a 1200×630 PNG. Social and Discover roles were therefore conflated.
- The page already had `max-image-preview:large`, the canonical URL and the canonical Chris Person entity. The page's original source HTML still carried a legacy Wikimedia OG image; `scripts/tune-duluth-discovery.mjs` is the build-time metadata generator that rewrites it to the API image.
- The API route `api/duluth-social-card.js` is an illustration generated in code and correctly sends `X-Robots-Tag: noindex, nofollow`. It is retained as a noindex API route but is no longer referenced by page metadata.
- The source page's original body photo was a CC BY-SA 4.0 freighter photograph. It has been replaced on this page with the selected public-domain archival source below, with a visible credit and historical disclosure.

## Photo source, actual bytes and rights

**Selected source:** [USEPA GL collection 148 — Duluth Aerial Lift Bridge](https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg)

- Original: https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg
- Actual source bytes: 933,630 bytes; JPEG; 2860×1912.
- SHA-1: `57b1e74df815dbec0e600b8bf622dadb338dccca`.
- SHA-256: `e4b80d41f7282ebca919cfab2e1c6e04e1ab32a04c435df9f705f444651b9a8c`.
- The original was downloaded by the temporary branch-scoped renderer. Its byte count and SHA-1 matched Wikimedia `imageinfo`; the bytes decoded as a 2860×1912 JPEG. The decoded source preview is retained in the renderer artifact for seven days. The actual image bytes were visually inspected: they show the lake freighter Edgar B. Speer passing beneath Duluth's Aerial Lift Bridge at the Duluth-Superior Harbor. The source caption and image agree; no filename-only acceptance.
- Rights: Wikimedia Commons marks this as a public-domain U.S. federal-government work and identifies the EPA Great Lakes National Program Office (GLNPO) image collection. The file page quotes the collection's reuse notice: the collection is public domain and credit must be given to the U.S. EPA Great Lakes National Program Office. Its author field credits the U.S. Army Corps of Engineers; photographer unknown. The capture date is not given. The Commons upload date, January 24, 2008, is not represented as the capture date.
- Attribution retained in the visible figure caption and JSON-LD: U.S. EPA Great Lakes National Program Office image collection; source credits the U.S. Army Corps of Engineers, photographer unknown. Public domain.
- Historical disclosure retained in the visible caption, image alt text, Open Graph/Twitter alt text, JSON-LD caption/description and image-sitemap caption: capture date unknown; the photograph does not show current conditions or live vessel positions.

## Working master and derivatives

- Working master: `public/assets/visual-discovery/duluth-canal-park-source.webp`, 1600×900 WebP, 158,734 bytes, SHA-256 `956790c9b62d53829ad319cbd228807395777cdb44aa9dcfa759e83ea25a7429`.
- Master crop: original pixel box `[0, 100, 2860, 1709]`, exact 16:9 crop, then downscaled to 1600×900. No recolouring, compositing, text overlay, artificial sharpening, or simulated live data.
- Social derivative: `/assets/visual-discovery/duluth-canal-park-social.jpg`, exactly 1200×630 JPEG, 125,176 bytes, SHA-256 `92b411c410c18345fe5af77d13407729f1112031909bb6e81b3aed1c55f8ff39`.
- Discover derivative: `/assets/visual-discovery/duluth-canal-park-discover.jpg`, exactly 1200×675 JPEG, 134,534 bytes, SHA-256 `5767888a01d643792e29741789f2c22f30fd154a88eac41585a3a3f8a5e2cf51e`.
- Renderer: existing `scripts/render-visual-discovery.py`, Pillow 11.3.0. The one-time branch-scoped workflow was removed after generation; no temporary workflow remains in the final diff.

## Thumbnail review

Six actual JPEG thumbnails were inspected at their output sizes. All pass:

| Role | 160 px | 390 px | 600 px |
| --- | --- | --- | --- |
| Social | 160×84, 4,591 B, `c9fe434c157d6c1bc376204bb4fb13d37050c1d041330c1773ce25b4af69d1cf` | 390×205, 19,854 B, `9cc590119d4373831b7ed6e69bea68ac1275600aa10a70c69f75a7c7c0bc49c8` | 600×315, 41,783 B, `755e02e6286c81f36a7fb3c321f6976bcfb4206b2a3e01d8c07e6de9e0a84b7d` |
| Discover | 160×90, 4,813 B, `9bcc57f5040b8e2062a3ddef3304a2b623d595a263bdee2ddf5daf08f227d1b8` | 390×219, 21,106 B, `4f0cbdee0f8fa3f9eb1afa96295e822ed72bca454e46d5b75d6a92128612379e` | 600×338, 44,282 B, `2a9a21c1252271b91b44a970f8ea7d7a6341452e9fe4c6cbf4c6cda2c13171f9` |

Visual review: at 160 px the bridge silhouette and freighter remain recognizable; at 390 and 600 px the vessel, bridge span, canal entrance and lighthouse context remain clear. No clipped bridge or vessel, awkward crop, text overlay or fabricated live marker. Contact sheet: [six-thumbnail contact sheet](duluth-canal-park/contact-sheet.jpg).

## Visual decision

- **Selected — photo-led:** the actual freighter beneath the Aerial Lift Bridge makes the place and maritime purpose immediately recognizable, including at compact sizes. The caption explicitly separates the archival photograph from current AIS/camera information.
- **Rejected — map/data-led:** labels and markers collapse at social-preview scale and duplicate the live map already present in the page.
- **Rejected — tool-output-led:** a static AIS snapshot would be stale and could falsely imply current vessel positions. No live status, timestamp or vessel marker is baked into the image.

## Metadata and identity wiring

- Open Graph and X/Twitter `image` use the first-party social JPEG, exactly 1200×630; explicit secure URL, JPEG type, width, height and alt text are present.
- JSON-LD `WebPage.primaryImageOfPage`, `WebPage.image` and `WebApplication.image` reference one `ImageObject` whose URL/contentUrl is the separate Discover JPEG, exactly 1200×675. The object includes creator, required EPA credit, public-domain legal basis, Commons rights page, original source URL, copyright notice and archival caption.
- `max-image-preview:large` is present in the page robots meta. The API card route remains noindex and is no longer referenced in page metadata.
- Canonical Chris identity remains `https://chrisizworski.com/#person` in Person schema, with visible `Built by Chris Izworski` attribution linked to `/chris-izworski/`.
- The page's live decision layer and script references are preserved. No AIS, camera, map, schedule, visitor-control, analytics or API implementation files are changed.

## Release state

- Source/rights: PASS.
- Original-byte verification: PASS.
- Working-master and derivative dimensions/byte hashes: PASS.
- Six thumbnail reviews: PASS.
- Regression tests: added; exact-head CI result pending.
- Vercel PR preview: pending.
- Owner browser inspection: pending.
- Merge and production verification: NOT AUTHORIZED / NOT PERFORMED. The cohort remains 8/10 merged and live until the owner inspects the preview and separately authorizes merge.
