# Michigan Snow Totals — Visual Discovery source record

**Status:** draft activation; not release-approved or production-verified.

## Source and rights

- Original archive: https://www.weather.gov/mqt/HistoricMay2023Snow
- Original photograph: https://www.weather.gov/images/mqt/PastEvents/May2023Snowstorm/DJ9.jpg
- Creator: Daniel Jablonski, National Weather Service Marquette.
- Date: May 2023.
- Rights basis: public domain U.S. federal government work. Retain the photographer and NWS attribution in structured metadata.
- Intended use: representative historical winter image for social sharing and search discovery. It must not be interpreted as current conditions, a snowfall report or a forecast.

## Crop and assets

The checked-in working master is a centered 1200 × 675 crop from the original NWS photograph:

- `public/assets/visual-discovery/michigan-snow-totals-source.webp`
- 116594 bytes
- SHA-256: `7e04cc60febc96f4b8f2e2d76b2f902585d9095ca63571985a419832e8020cb0`

The social crop uses the centered 1200 × 630 window `[0, 22, 1200, 652]`. The Discover crop uses the full 1200 × 675 master.

| Role | Asset | Dimensions | Bytes | SHA-256 |
| --- | --- | ---: | ---: | --- |
| Social / OG / Twitter | `public/assets/visual-discovery/michigan-snow-totals-social.jpg` | 1200 × 630 | 244485 | `cfa0fb0a54ebde367ff7ab7025bda57eb404de0619e75a24d437ab58e90de118` |
| Discover / JSON-LD | `public/assets/visual-discovery/michigan-snow-totals-discover.jpg` | 1200 × 675 | 253808 | `9f740d094505888df1cc5f1e110c045c67d36c06a9752df746dd9b94cc5c3f2a` |

## Editorial metadata

**Alt:** Heavy snow falls at night around the National Weather Service Marquette office during the May 2023 Upper Peninsula snowstorm; photo by Daniel Jablonski.

**Caption:** The National Weather Service Marquette office and a snow-covered evergreen during the May 2023 Upper Peninsula snowstorm.

**Credit:** Photo by Daniel Jablonski, National Weather Service Marquette.

**Copyright notice:** Public domain — U.S. federal government work.

## Verification boundary

The source and derivatives are committed as static assets with byte counts and SHA-256 digests recorded in `config/visual-discovery.json`. The original derivative bytes were superseded by the native render below. This record is provenance and implementation evidence, not release approval.

## Native rendering, source and thumbnail acceptance (2026-12-11)

The official [NWS event archive](https://www.weather.gov/mqt/HistoricMay2023Snow) links the exact [DJ9.jpg](https://www.weather.gov/images/mqt/PastEvents/May2023Snowstorm/DJ9.jpg) with Daniel Jablonski credit. The original was retrieved in a bounded QA sandbox: 3024 × 4032, 1522156 bytes, SHA-256 `3cbbcdc6e2d04027481e3008ed9ba6e2ea92c3e23a8e4d654dc78d00168c9854`. The crop visibly matches the original, with no enlargement from original dimensions. [NWS reuse terms](https://www.weather.gov/disclaimer) allow reuse unless specifically restricted; no restriction is noted for this credited photo. Preserve credit, identify the crops as historical, do not imply endorsement or present the modified crop as an official NWS product.

The repository-native offline renderer (Pillow 11.3.0) generated both final Snow Totals JPEGs from the existing committed WebP master at quality 88, and reproduced both Soo Locks hashes unchanged. The first publish used a separate transform for the JPEGs; these native outputs supersede those bytes. All four approved derivatives must reproduce their recorded sizes and hashes; the fixed fixture copies every approved source, checks every output against the manifest and committed bytes, and retains the existing security/negative tests. No production renderer or dependency change.

| Width | Social | Discover |
| --- | --- | --- |
| 160 | ![Actual social 160px](michigan-snow-totals/social-160.jpg) | ![Actual Discover 160px](michigan-snow-totals/discover-160.jpg) |
| 390 | ![Actual social 390px](michigan-snow-totals/social-390.jpg) | ![Actual Discover 390px](michigan-snow-totals/discover-390.jpg) |
| 600 | ![Actual social 600px](michigan-snow-totals/social-600.jpg) | ![Actual Discover 600px](michigan-snow-totals/discover-600.jpg) |

**PASS, standalone image-specific rendered acceptance (same-agent non-blind expert).** Actual JPEG thumbnails were resized with Lanczos and inspected at all six sizes. At 160 px the illuminated building, evergreen and snow remain identifiable; snowflakes and signage are less legible, with no essential text. At 390 and 600 px snowfall and tree detail remain clear, with no essential subject clipped. The lamp is clipped at the top of the social crop and bright; the central building and evergreen remain intact. Both crops communicate historic heavy snow, not measured current conditions. The archive credit and historical date are in image metadata; title/description supply the current decision. Not a platform-card rendering or visitor study.

Owner inspection of the previous head cd453e5912b5bd9244dc5555a2078b5c04ba04c6 confirmed the desktop page and both original JPG dimensions with no SSO block. That evidence is not a hosted check of the new native JPEG bytes. Exact-head CI, new hosted preview acceptance, engineering receipt and post-merge production verification are tracked in PR #2258; no merge or uplift claim.
