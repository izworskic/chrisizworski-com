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
| Social / OG / Twitter | `public/assets/visual-discovery/michigan-snow-totals-social.jpg` | 1200 × 630 | 212249 | `867757cca8a1ba8ef179a49841ba8de87e55e0aad70a0646b03f0a9c09876dea` |
| Discover / JSON-LD | `public/assets/visual-discovery/michigan-snow-totals-discover.jpg` | 1200 × 675 | 220682 | `4be79a8c9498d198fd586a8251da3b50e0c6ff63cc26461f4eb830d17512c520` |

## Editorial metadata

**Alt:** Heavy snow falls at night around the National Weather Service Marquette office during the May 2023 Upper Peninsula snowstorm; photo by Daniel Jablonski.

**Caption:** The National Weather Service Marquette office and a snow-covered evergreen during the May 2023 Upper Peninsula snowstorm.

**Credit:** Photo by Daniel Jablonski, National Weather Service Marquette.

**Copyright notice:** Public domain — U.S. federal government work.

## Verification boundary

The source and derivatives are committed as static assets with byte counts and SHA-256 digests recorded in `config/visual-discovery.json`. Full-size crops were visually spot-checked. The exact repository-native Pillow re-render has not been run, and byte-identical reproduction by that renderer is not claimed. Thumbnail inspection at 160/390/600 px, exact-head CI, browser acceptance, Vercel preview inspection, post-merge production verification and platform card rendering remain pending. This record is provenance and implementation evidence, not release approval.
