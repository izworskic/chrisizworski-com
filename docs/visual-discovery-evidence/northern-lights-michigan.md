# Northern Lights Michigan — Visual Discovery activation evidence

**Reviewed:** December 11, 2026  
**Owning repository:** `izworskic/chrisizworski-com`  
**Canonical:** https://chrisizworski.com/northern-lights-michigan/  
**Status:** Source, rights and standalone-image acceptance passed. PR review, exact-head hosted preview inspection, owner browser approval and production verification remain separate and pending. Not merged.

## Operating-system application

- **Experience OS 2.1.0:** applied the Visual Discovery preview contract and the proportionality rule. This is an image/metadata activation, not a page redesign; the live decision experience and visitor journey remain unchanged. Standalone-image acceptance is recorded separately; a full EVS was not scored.
- **Product Engineering OS:** source-byte verification precedes binary acceptance; source/derivative integrity is recorded; regression tests cover metadata, schema, image sitemap, creator identity and the existing verdict layer; exact-head CI and preview gates remain mandatory.
- **change-intake:** catalog and release brief identify this repository as owner; the two open PRs (#2263 and #2259) were inspected for overlap; neither touches this page. PR #2259 remains out of scope and untouched.

## Ownership and initial diagnosis

The Visual Discovery catalog entry `northern-lights-michigan` names canonical `/northern-lights-michigan/`. The release brief `docs/experience-briefs/michigan-aurora-comparison.release.json` explicitly sets `ownerRepo` to `izworskic/chrisizworski-com` and identifies `public/northern-lights-michigan/index.html`. No separate repository was assumed.

Before changes, the live page had:
- correct canonical URL and a valid Person entity for Chris Izworski;
- generic `/og-image.png` for both Open Graph and Twitter;
- Twitter `summary_large_image`, but no dedicated aurora image;
- no JSON-LD `primaryImageOfPage` or `ImageObject`;
- no `max-image-preview:large` robots directive.

The existing NOAA/NWS verdict, regional visibility logic, forecast freshness behavior, map and visitor interactions are preserved.

## Photo source and rights

**Selected original:** [Night landscape northern lights scenic aurora borealis.jpg](https://commons.wikimedia.org/wiki/File:Night_landscape_northern_lights_scenic_aurora_borealis.jpg)  
**Original bytes:** [direct JPEG](https://upload.wikimedia.org/wikipedia/commons/4/4d/Night_landscape_northern_lights_scenic_aurora_borealis.jpg)  
**Original source page:** [Public Domain Images](https://www.public-domain-image.com/full-image/nature-landscapes-public-domain-images-pictures/dusk-dawn-public-domain-images-pictures/night-landscape-northern-lights-scenic-aurora-borealis.jpg.html)

- Creator/credit: **Primmer, Rich and Rose, U.S. Fish & Wildlife Service**.
- Rights basis: Wikimedia Commons explicitly records that the author released the work into the public domain, with no rights reserved and use permitted for any purpose. The source page's request for a link-back/credit is retained as courtesy attribution.
- Original dimensions: **3504 × 2336 JPEG**.
- Original size: **372,168 bytes**.
- SHA-1: `6acc9ebb4f7c865b8cdafc3744ba618c9c80cd9c` (matches Commons imageinfo).
- SHA-256: `2182d02d0df7d12d2b9c3f33bedf54a36e061288bb5569cd0276538b398f80a5`.
- Date: Commons states **Date not given**; EXIF DateTimeOriginal and DateTime are absent. A legacy 1899 metadata timestamp is not treated as a capture date.
- Commons category: **Aurora in Alaska**. This is category-level context only; the exact capture location is not documented.

The repository photo gallery and public asset tree contained no owner-authored aurora/northern-lights candidate. The original byte stream was downloaded, SHA-1 and byte count verified, decoded with Pillow 11.3.0, and visually inspected before the selected source was committed. It visibly shows a broad green auroral band with pale magenta edges, stars and a dark snowy horizon.

**Rejected candidate:** a fainter public-domain aurora photograph by the same credited authors passed rights review but failed the 160 px subject-visibility test. It was rejected and is not used by the catalog, page or derivatives.

## Visual direction

Three alternatives were considered:

1. **Photo-led aurora — selected.** A genuine archival aurora communicates the natural phenomenon immediately. The social description, image alt, JSON-LD caption and visible credit explicitly state that it is archival and not tonight's sky.
2. **Map/data-led — rejected.** A static map or colored forecast overlay could imply a current regional aurora forecast and become stale. No live forecast values are frozen into a share image.
3. **Tool-output-led — rejected.** A screenshot of the live verdict could age out and falsely suggest current activity. The page's real verdict remains live and is not replaced by a screenshot.

The selected image contains no invented forecast, fabricated activity markers or text overlay. The page itself retains the live decision layer.

## Working master and derivatives

- Working master: `public/assets/visual-discovery/northern-lights-michigan-source.webp`
- Master: **1600 × 900**, 218,914 bytes.
- Master SHA-256: `2e638c3931b8fa84fe37dae4391e382cf9962137ddacab7677c92fd8ff6d6177`.
- Crop from original: `[0, 365, 3504, 2336]`; exact 16:9 crop, downscaled to 1600 × 900. Source tonality preserved; no recoloring or exposure manipulation.

| Role | File | Dimensions | Bytes | SHA-256 |
|---|---|---:|---:|---|
| Social | `/assets/visual-discovery/northern-lights-michigan-social.jpg` | 1200 × 630 | 101,459 | `eecbae2d25f7508c91c954f3559b9913e033ee42cf8a2cd0f07e70eefe421d83` |
| Discover | `/assets/visual-discovery/northern-lights-michigan-discover.jpg` | 1200 × 675 | 107,877 | `5221d844a0bd51a07482fb338e3d6aa60e7dce7630b1534cb9dbd037042e205f` |

OG and Twitter point to the **social** derivative. JSON-LD `WebPage.primaryImageOfPage` and its `ImageObject` point to the **Discover** derivative. The image sitemap points to the social derivative. The page adds `max-image-preview:large`, a visible archival photo credit and an explicit archival disclaimer in OG/Twitter descriptions. The existing Person ID `https://chrisizworski.com/#person` and discreet **Built by Chris Izworski** footer remain.

## Actual thumbnail review

All six JPEG thumbnails were opened and visually inspected from the committed derivative bytes:

| Role | 160 px | 390 px | 600 px |
|---|---|---|---|
| Social | 160 × 84, 2,672 bytes | 390 × 205, 9,500 bytes | 600 × 315, 22,293 bytes |
| Discover | 160 × 90, 2,831 bytes | 390 × 219, 10,094 bytes | 600 × 338, 23,664 bytes |

**Result: PASS.** The auroral band remains recognizable at 160 px; 390/600 retain the green band, magenta edge, stars and dark snowy horizon. Both crops retain the subject without distortion or misleading overlays. The test suite independently verifies the actual JPEG dimensions, catalog byte counts and SHA-256 values.


Thumbnail SHA-256 integrity:
- Social 160: `5ea51041421b6dff8540f40f62bf029145c32db60e7803e27ed023dfeb152bec`
- Social 390: `40fadb093f68173bd009be259172183c0edb69c25c54905eb47cc77114f5696f`
- Social 600: `5fa6c2be1a25b073f0cd936db5777709d6b07f471caa24d790a1cd2fc10751c4`
- Discover 160: `98d4a6913c75381bf256f02dc39444d42e1bbc071a2257a308e5461e060a120d`
- Discover 390: `6592b5a89f84b5d221c61590b286888294506abbdd527e13a4a66712491eaa02`
- Discover 600: `9560708d67857cbda54af2397d40e7496f35f2dbfe780aa376de84e6122d8f3e`

Thumbnail evidence:
- Social: [160](northern-lights-michigan/social-160.jpg) · [390](northern-lights-michigan/social-390.jpg) · [600](northern-lights-michigan/social-600.jpg)
- Discover: [160](northern-lights-michigan/discover-160.jpg) · [390](northern-lights-michigan/discover-390.jpg) · [600](northern-lights-michigan/discover-600.jpg)

## Renderer and remaining gates

- Source inspection run: [48876541912](https://github.com/izworskic/chrisizworski-com/actions/runs/48876541912) — success.
- Asset renderer run: [48876769729](https://github.com/izworskic/chrisizworski-com/actions/runs/48876769729) — success.
- Renderer: repository-pinned offline cropper, Pillow 11.3.0.
- Temporary branch-scoped Actions renderer is removed before PR creation; no temporary workflow remains in the final diff.
- Standalone-image acceptance: **PASS**.
- Freshness run: [48878881032](https://github.com/izworskic/chrisizworski-com/actions/runs/48878881032) — success; `dateModified` is `2026-12-11` and both `public/sitemap.xml` and `public/sitemap-aurora-states.xml` are synchronized.
- Exact-head CI: pending final PR head.
- Vercel preview and owner browser inspection: pending.
- Merge: **not authorized until Chris inspects the exact-head preview and confirms**.
- Production verification: pending; this PR must not be described as live until merged and verified.
