# Welland Canal Visual Discovery — source and derivative evidence

**Status:** merged and production-verified on December 11, 2026. PR #2267 was merged at `38626b53825152270d837610f4022d043dfb428b`; the production deployment reached READY and the canonical page plus both image derivatives were independently verified.

- **Owning repository:** `izworskic/chrisizworski-com`
- **Canonical URL:** https://chrisizworski.com/welland-canal/
- **Catalog entry:** `config/visual-discovery.json`, ID `welland-canal`
- **Intake baseline:** `0e7961292d3853424dca7359c6a27cc256b9bd66`
- **Reviewed PR head:** `2ec6a0ee3fd067c6b529e188bbf78dcabdd83b8f`
- **Merge commit:** `38626b53825152270d837610f4022d043dfb428b`
- **Working branch:** `agents/visual-discovery-welland-canal-20261211`

## Photo source and rights

- **Original file:** [Algoberta heading into Welland Canal Lock 3](https://commons.wikimedia.org/wiki/File:Algoberta_heading_into_Welland_Canal_Lock_3.jpeg)
- **Direct original:** https://upload.wikimedia.org/wikipedia/commons/a/a2/Algoberta_heading_into_Welland_Canal_Lock_3.jpeg
- **Photographer / author:** Dough4872
- **Date photographed:** July 25, 2024
- **Location / subject:** Algoberta entering Lock 3 of the Welland Canal in St. Catharines, Ontario.
- **Licence:** [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/).
- **Rights basis:** the Wikimedia Commons file page identifies Dough4872 as the author, states the work is the uploader's own work and identifies the uploader as the copyright holder who released it under CC BY-SA 4.0. This is not a Canadian federal work and no Crown-copyright or public-domain assumption is used.
- **Required attribution:** “Photo by Dough4872 via Wikimedia Commons; CC BY-SA 4.0.” The page retains links to the source file and licence. The social and Discover derivatives are adapted crops and are released under the same CC BY-SA 4.0 licence.

### Original byte inspection

The exact Commons original was downloaded in GitHub Actions run [#48885302913](https://github.com/izworskic/chrisizworski-com/actions/runs/48885302913). The download matched the Commons-recorded byte count and SHA-1 and was decoded for visual inspection.

| Property | Verified value |
| --- | --- |
| Bytes | 3,819,325 |
| SHA-1 | `73ce2e6dd7cbf514d68946dd2120d626ea30d9bb` |
| SHA-256 | `4707c6ae9cf48ce4982249fa39ce9e8a87482f5e4d0ef89f1a93f7cc26a0cc7c` |
| Container detected by Pillow | MPO (JPEG-based Multi-Picture Object) |
| Primary frame | JPEG, 4032 × 3024 |
| Visual subject | Freighter in the Welland Canal Lock 3 chamber |

The MPO container detail is recorded because the file has a JPEG-based primary frame even though Pillow identifies the outer container as MPO. The decoded original preview and the checked-in working master were both visually inspected; the actual image shows the correct canal lock and vessel.

## Working master and derivatives

The existing first-party page hero is the working master: `public/assets/welland/photos/hero-algoberta.jpg`. It is a 1600 × 900 JPEG crop/downscale of the licensed original; no recolouring, compositing or text overlay was applied.

| Asset | Dimensions | Bytes | SHA-256 | Crop |
| --- | ---: | ---: | --- | --- |
| Working master | 1600 × 900 | 351,167 | `176b36b52a971238731d5faafc6e285e82c9fcda8a120b5c831abd526b9dc011` | Existing 16:9 master |
| [Social derivative](../../public/assets/visual-discovery/welland-canal-social.jpg) | 1200 × 630 | 211,188 | `552ecff179186c56540567395247261e88446d2ac261e7be0e536e208f3c62ab` | `[0,30,1600,870]` |
| [Discover derivative](../../public/assets/visual-discovery/welland-canal-discover.jpg) | 1200 × 675 | 222,428 | `3ebd43f4fdb6210be794a347662027c7c3e726d089293b0f7e359946f846b168` | `[0,0,1600,900]` |

Rendered by the repository's `scripts/render-visual-discovery.py` using pinned Pillow 11.3.0. The social crop trims only 30 px from the top and bottom of the 1600 × 900 working master; the Discover derivative retains the complete 16:9 frame.

## Six thumbnail reviews

All six committed JPEG thumbnails were inspected at their actual byte content. Each retains the correct Welland Canal / vessel subject. At 160 px the lock chamber and vessel remain recognizable; 390 and 600 px retain the freighter, lock walls and canal context. No vessel is clipped and no text or misleading live-status overlay is added.

| Derivative | Width | Dimensions | Bytes | SHA-256 | Review |
| --- | ---: | ---: | ---: | --- | --- |
| Social | 160 | 160 × 84 | 5,193 | `b2a114fee36928b8e31c07ae0a065f23792f2083205165b0e902e16d5e53d830` | PASS |
| Social | 390 | 390 × 205 | 23,677 | `de408cae5e186e07804dd5ea07a510fbfc54874e32ba9963e2e8c88681bb20a1` | PASS |
| Social | 600 | 600 × 315 | 55,660 | `683c8924ec261a55bffda8e0f2459c2452153a1eb2dc44420d85ae60b60b2b7b` | PASS |
| Discover | 160 | 160 × 90 | 5,370 | `400b6eff2346342cc2cfd7a7f56653d9ca2a6940374a26d555e08a1504f2d8e7` | PASS |
| Discover | 390 | 390 × 219 | 25,002 | `a114072d6a87a62738d2e1181de0628c9a888be696cddca3ea07aca1cd7ac012` | PASS |
| Discover | 600 | 600 × 338 | 58,251 | `f95e62a20c85650b43f6fb0118b7c818eebb545d3c05c1ae9a6888086992c2e8` | PASS |

## Page wiring and preservation

- `og:image` and `twitter:image` use the 1200 × 630 social derivative; dimensions, MIME type and descriptive alt text are explicit.
- JSON-LD `WebPage.primaryImageOfPage` references an `ImageObject` whose URL and content URL use the 1200 × 675 Discover derivative.
- The `ImageObject` records creator, credit, licence, acquisition/source page, date and the dated/non-live disclosure.
- `max-image-preview:large` is present.
- The canonical Chris Izworski Person node remains `https://chrisizworski.com/#person`; the discreet visible “Built by Chris Izworski” footer attribution remains.
- The visible photo caption links to Dough4872 and CC BY-SA 4.0 and states that the photograph is dated July 25, 2024, not a live view or current vessel position.
- The Welland AIS, Seaway order-of-turn, map, lock simulation, viewing intelligence, camera and existing visitor/analytics scripts are unchanged. No Welland API, feed, schedule or data-layer files are modified.

## Release gates

- **Image integrity and thumbnail review:** PASS.
- **Exact-head CI:** PASS — all 10 pull-request workflows terminal success; both Vercel status checks successful at head `2ec6a0ee3fd067c6b529e188bbf78dcabdd83b8f`.
- **Vercel preview and owner browser inspection:** PASS — Chris confirmed the exact-head preview and all requested page, data-layer, image-dimension and metadata checks.
- **Merge:** PASS — PR #2267 squash-merged with owner authorization.
- **Production:** PASS — deployment reached READY; canonical page and both production derivative URLs independently verified.

## Production verification — December 11, 2026

- **PR:** [#2267](https://github.com/izworskic/chrisizworski-com/pull/2267), squash-merged.
- **Merge commit:** `38626b53825152270d837610f4022d043dfb428b`.
- **Vercel deployment:** `dpl_6b4ZTYqcMZeBbrBxSoQprCAEi8QC`, target `production`, state **READY**, source SHA equal to the merge commit.
- **Production alias:** https://chrisizworski.com
- **Canonical page:** https://chrisizworski.com/welland-canal/

### Canonical HTML and structured data

| Check | Observed production value |
| --- | --- |
| Canonical | `https://chrisizworski.com/welland-canal/` |
| `og:image` | `https://chrisizworski.com/assets/visual-discovery/welland-canal-social.jpg` |
| `twitter:image` | Same 1200 × 630 social derivative |
| `WebPage.primaryImageOfPage` | `https://chrisizworski.com/welland-canal/#primaryimage` |
| `ImageObject.url` / `contentUrl` | `https://chrisizworski.com/assets/visual-discovery/welland-canal-discover.jpg` |
| `ImageObject` dimensions | 1200 × 675 |
| Robots | `max-image-preview:large` |
| Person | `https://chrisizworski.com/#person`, name Chris Izworski |
| Visible footer | “Built by Chris Izworski” |
| Visible photo caption | “Photo: Dough4872 · CC BY-SA 4.0” |
| Dated-photo disclosure | “Photograph dated July 25, 2024; not a live view or current vessel position.” |

### Production image delivery

Both canonical production asset URLs were fetched independently after Vercel reported READY. The response was successful and the image service decoded the actual JPEG dimensions.

| Asset | URL | Response | Content type | Actual dimensions |
| --- | --- | --- | --- | --- |
| Social | [welland-canal-social.jpg](https://chrisizworski.com/assets/visual-discovery/welland-canal-social.jpg) | Success | image/jpeg | 1200 × 630 |
| Discover | [welland-canal-discover.jpg](https://chrisizworski.com/assets/visual-discovery/welland-canal-discover.jpg) | Success | image/jpeg | 1200 × 675 |

### Live production data presentation

The canonical page was fetched after deployment readiness and its rendered DOM inspected. Leaflet was initialized; OpenStreetMap tiles, eight-lock markers and ship markers were present. The AIS vessel list contained seven recently reported vessel records at the time of inspection. The viewing-area comparison was populated with timestamped public-location and recent-AIS proximity information. This is an observation at fetch time, not a promise about future vessel counts or arrivals.

Chris's preview inspection also confirmed the live service responded when its result was empty (zero vessels at that preview inspection); an empty observation was not misclassified as a failed service.

### Deployment propagation

The first uncached production request, while Vercel still reported BUILDING, returned the previous page metadata and 404s for the new derivative URLs. No production pass was claimed at that point. After deployment `dpl_6b4ZTYqcMZeBbrBxSoQprCAEi8QC` reached READY, a fresh canonical fetch returned the new metadata and both derivatives returned successful image/jpeg responses at their required dimensions.

### Temporary renderer

The one-time branch-scoped renderer completed successfully in [Actions run #48885302913](https://github.com/izworskic/chrisizworski-com/actions/runs/48885302913) and was removed before PR creation. The final PR changed 16 files and contained no `.github/workflows/render-welland-visual-discovery.yml`; the temporary workflow is not present in the repository tree.
 
## Thumbnail contact sheet

**Social**
  
![Social derivative at 160 px](welland-canal/social-160.jpg)

![Social derivative at 390 px](welland-canal/social-390.jpg)

![Social derivative at 600 px](welland-canal/social-600.jpg)

**Discover**
  
![Discover derivative at 160 px](welland-canal/discover-160.jpg)

![Discover derivative at 390 px](welland-canal/discover-390.jpg)

![Discover derivative at 600 px](welland-canal/discover-600.jpg)
