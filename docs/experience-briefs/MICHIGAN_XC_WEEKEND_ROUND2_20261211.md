# Michigan XC Weekend — round-two experience record

**Baseline:** `ad427719ff9a2f0da2db32112266bdeeb32203fc`  
**Scope:** Michigan cross-country skiing page and its supporting stylesheet, browser module, tests, and QA workflow only.  
**Status:** Draft PR; no merge, production deployment, or measured return-visit outcome claimed.

## Rendered baseline diagnosis

The exact-head baseline Chromium artifact (run `48770131775`) includes full-page and viewport screenshots at 360, 390, 768 and 1440 CSS pixels. It showed:
- The interactive planner's initial capability selection was snowmaking, narrowing the visible shortlist to two of the eight fixed Michigan trail systems before a visitor had expressed a preference.
- The region and technique controls changed the list but did not persist the selection in the URL; there was no direct copy/bookmark action.
- The classic-versus-skate explanation was one of four repeated text cards rather than a subject-specific visual explanation.

The eight fixed trail records and their operator/source links are preserved. No current grooming data, route geometry, opening status, or amenity has been invented.

## Second external rendered comparison — 2026-12-11

Two relevant public interfaces were opened and inspected as rendered pages:

| Product | Rendered interface evidence | Useful principle | Boundary for this Michigan guide |
|---|---|---|---|
| [SkiScout](https://skiscout.org/) | Search by name/town/state; map; All/Groomed/Backcountry; Any style/Classic/Skate; map key separates recent skier reports from Great/Good/Fair/Poor/Closed/no recent reports. | Put technique and trail type filters beside location search; make recency and unknown reports legible. | It is a community report/map platform. This page has no authority to publish crowdsourced or live grooming, so it retains named operator handoffs and fail-closed manual checks. |
| [XC Index](https://xcindex.com/) | Map-first venue search; Venues/Snow now/Snow coming/Typical modes; explicit data-source and limitation explanation. It distinguishes OSM trail geometry, venue facts, Open-Meteo modeled snow, and NOAA SNODAS typical snow. | Separate the venue index from snow-model layers, disclose each source's role, and keep snow estimates distinct from grooming truth. | This page does not possess verified statewide route geometry or a map data contract. A decorative map would be misleading; its job is a Michigan editorial index with precise operator-source links. |
| [Travel Wisconsin — Cross Country Conditions](https://www.travelwisconsin.com/snow-report/cross-country) | Statewide volunteer report page with location search, open/best-condition and activity filters, amenities, map/list access, grooming type and destination-level update times. It identifies 100+ local volunteers; the rendered page showed mixed report ages, including some July entries and newer December reports. | Show per-destination freshness, distinguish not groomed/closed from missing reports, and avoid implying a statewide freshness value. | It is a volunteer condition aggregator. This Michigan guide does not ingest those reports and must continue to send visitors to each named operator rather than infer today's grooming. |

### Design decision from the comparison

Do not copy either product's map-first interface. Their strongest reusable ideas are visible technique filters, neutral discovery, source separation, and explicit recency/unknown semantics. The selected change uses those principles in a distinctly Michigan, operator-first field guide.

## Two closest internal product comparisons

| Existing product | Rendered role and interaction | Boundary for this page |
|---|---|---|
| [Michigan Winter Trails](https://chrisizworski.com/michigan-winter-trails/) | 15 systems and 50 named loops across snowshoe, ski/shared and fat-bike uses; filters by activity, region, effort and winter trailhead type; optional map; detailed winter access and etiquette. | Multi-use winter-route rules and access remain there. This page specializes in Nordic technique, eight named systems and operator grooming handoffs. |
| [Michigan Winter Activities](https://chrisizworski.com/michigan-winter-activities/) | 18 outing types; filters by activity, region, effort and seasonal date; optional map; links to companion live snow, ice and sky tools. | Broad winter-day discovery remains there. This page answers the narrower question of which Nordic system fits a region and classic/skate need, then carries that shortlist to the operator. |

The new page is not a renamed copy of either internal guide: it changes the decision unit from a winter activity/loop to a Nordic trail system and technique; it makes a shareable filter state the completed action; and it adds a classic-track/skate-lane surface explanation.

## Three concepts considered

1. **Nordic field index (selected):** all eight trail systems visible by default, optional region and technique filters, validated shareable URL state, and an accessible classic-track/skate-lane schematic.
2. **Two-trail comparison bench (rejected):** pairwise selector and side-by-side facts. It duplicates the existing comparison table and adds a second task before discovery.
3. **Regional field chapters (rejected):** Southeast, Northern Lower and Upper Peninsula chapters. It repeats existing regional cards and makes cross-region capability comparison slower.

## Implementation rationale

- HTML/CSS remain the primary renderer; the original SVG is a semantic explanatory diagram, not a place image or map.
- The existing browser module owns only validated filter URL state, history restoration and clipboard sharing.
- No paid API, map, geospatial layer, backend, database, new package, live condition feed, or additional runtime is introduced.
- The live XC conditions tool and Michigan Snow Totals remain separate evidence products.
- The manual operator-confirmation and forecast/access checks remain unchanged and fail closed.

## Contrast review

The previous axe artifact contains 93 unique color-contrast incomplete targets repeated across four viewport scans (372 observations total). The new browser review uses those exact 93 selectors, adds any new axe color-contrast incomplete selectors, hides glyph paint without removing backgrounds, screenshots the actual rendered page, samples the underlying PNG pixels across each text line, composites foreground alpha, and applies WCAG AA 4.5:1 or 3:1 for large text. Missing selectors, unmeasurable text and failing ratios block the run. The report is retained with the exact-head screenshots.

## Foundry replay boundary

The Foundry script captures source from the exact baseline commit, records three concepts and six visitor scenarios, and replays the same adapter against baseline and candidate. It is bounded source-behavior evidence only. It does not replace the four-width Chromium review, the same-agent three-hat review, EVS, engineering CI, production smoke, or real visitor outcome measurement.

## Review status

All release judgments remain separate: Foundry replay, rendered behavior, full contrast evidence, exact-head CI, three-hat review, and EVS. No merge is authorized by this record.
