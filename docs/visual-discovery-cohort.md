# Visual Discovery first cohort: draft design and source audit

Intake: four open PRs inspected (2202, 2199, 2198, 2197); no overlapping cohort pages or OS docs. Main required verify and public audit checks observed successful at intake; another log check was in progress. One remaining PR slot; this is a single shared capability and design-evidence PR, not ten concurrent page releases. Current private daily growth snapshot NOT MEASURED. November Google Search Console report delivered December 8 inspected privately: Soo Locks is the top click performer; heirloom tomatoes and Welland are top performers and rising; Great Lakes ship tracker query is rising. December 8 site report indicates White Christmas, Snow Totals and heirloom tomato interest. Page-level impressions, CTR and attributable revenue remain NOT MEASURED. Revised provisional order prioritizes observed performance, seasonal relevance and image deficiency. Existing winter pilot already has two distinct assets; do not duplicate. No page metadata changes in this draft.

| Priority | Canonical | Current evidence | Art direction and visitor decision | Existing source / visual evidence |
| --- | --- | --- | --- | --- |
| 1 | /soo-locks/ | dedicated declared PNG not found in checked-in page directory; check built response | lock passage and viewing-window planner, real lock geography | [existing planner evidence](../artifacts/soo-lock-watch/evidence/after-lock-watch-1280.png) |
| 2 | /heirloom-tomatoes-michigan/ | generic garden image; November rising and top click performer | authentic owner-grown heirloom harvest, communicate variety choice | [existing owner harvest candidate](../public/assets/garden/chris-izworski-heirloom-tomato-harvest.jpg); inspect landscape alternatives and confirm provenance |
| 3 | /welland-canal/ | distinctive photo already present | canal lock sequence and where to watch; retain if crop passes | [existing photo](../public/assets/welland/photos/hero-algoberta.jpg) |
| 4 | /michigan-snow-totals/ | generic banner; winter demand, return tool | map-led; compare snowfall by town, dated observation vs forecast separated | [existing map screenshot](visual-pilots/michigan-snow-totals/after-map-1280.png); [Michigan outline](../public/assets/michigan-ski-outline.json) |
| 5 | /great-lakes-freighter-tracking/ | general owner photo; growth priority | cartographic wide view of real lakes, clearly illustrative ship search, no live markers fabricated | [current image](../public/assets/search/chris-izworski-great-lakes.jpg); [live tool](https://chrisizworski.com/great-lakes-freighter-tracking/) |
| 6 | /northern-lights-michigan/ | generic banner; event-driven | dark sky and regional visibility decision; no invented forecast | [existing rendered evidence](experience-briefs/aurora-comparison/after-1280.webp) |
| 7 | /michigan-ski-hills/ | summary card, no image seen | statewide ski hill choices, map and dated operator status if shown | [real Michigan outline](../public/assets/michigan-ski-outline.json); [live tool](https://chrisizworski.com/michigan-ski-hills/) |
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

Next action: fix the Soo Locks declared but unavailable image first, using the existing source-backed historical vessel photograph and verifying the exact social crop; then proceed through the cohort using one page PR per tool and the existing cap. Before/after final crops, private ranking, raw live heads, source rights for new assets, noindex controls, browser and CI acceptance are NOT VERIFIED. No SEO/ads/runtime changes are included.

## Soo Locks: first source-backed candidate

The existing declared [share image](https://chrisizworski.com/soo-locks/og-card.png) was not accessible in the live inspection, and the file is absent from the checked-in page directory. The [live page](https://chrisizworski.com/soo-locks/) and candidate photo are accessible. Existing credited aerial panorama has actual JPEG dimensions 1600 x 365; night freighter photo has 1200 x 800 but lower thumbnail legibility. Choose the daytime historical waiting-freighters photo, actual JPEG 1200 x 900 and 148842 bytes. Source is Michelle Hill, USACE Detroit District, May 30, 2012, [public domain and CC BY-SA 2.0 source record](https://commons.wikimedia.org/wiki/File:Waiting_their_turn_(7314835000).jpg). No current conditions or vessel positions implied.

![Candidate source photograph, historical](../public/assets/soo-locks/saltie.jpg)

The source has been visually inspected, not the final crops. [Catalog](../config/visual-discovery.json) and [offline cropper](../scripts/render-visual-discovery.py) define exact 1200 x 630 social and 1200 x 675 Discover derivatives; no enlargement, no runtime service. Explicitly run `python scripts/render-visual-discovery.py` in a checkout with the existing Pillow tooling. The cropper passed local synthetic image dimensions and invalid-aspect rejection checks; real repository source bytes were inaccessible from the local raster runtime, so actual derivative files and crop acceptance remain NOT VERIFIED. No page metadata has been modified. The open PR cap reached five while this work was in progress; do not open an additional page PR until a slot is available. No merge or release approval implied.
