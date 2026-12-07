# Experience release scorecard — 100 points, evidence or "not measured"

Grade each category from 0–5 only after observing real behavior. Weighted contribution = (category score / 5) × weight.

| Area | Weight | A five means |
| --- | ---: | --- |
| The visitor can answer the real decision | 25 | Direct answer + next action, clear alternatives, three journeys work |
| Distinct editorial/visual composition | 15 | Real sense of place or event; purposeful hierarchy; no generic repeated template |
| Interaction has causal utility | 15 | Meaningful input → changed output; map, cards, chart, detail synchronized and reversible |
| Truth, provenance, status and access | 15 | Source/issue/checked timestamps; verified rights/access; unknown/stale safe and explicit |
| Visual execution and photography | 10 | Appropriate compact hero, exact-source image, readable typography and contrast |
| Mobile, keyboard and accessibility | 10 | Tested 360/390/768/desktop, touch, focus, no-JS, reduced motion and assistive labels |
| Performance and resilience | 5 | Measured versus baseline; no heavy first-answer dependency, live/API/map failure fallback |
| Integration and site integrity | 5 | No unexpected ad, person schema, canonical, internal-nav or owning-repo regression |

**Release expectation:** >=90/100 **AND** every category >=4/5 **AND** all hard gates passed. **Distinctiveness is a separate veto, not compensable by a high score:** compare the proposed first screen and primary interaction to the two closest existing tools; record evidence of at least two meaningful, user-justified differences in decision, hierarchy, interaction or editorial/visual character. A reused shell with merely different photos, colors, headings or topic is a **FAIL**; do not merge until reworked. Reuse shared QA, accessibility, data/source, map and SEO conventions freely. No assumed grade: unrun browser checks = **NOT MEASURED**, not a pass. In v1.2 a green syntax test or screenshot alone cannot prove interaction, live-public deployment or real user benefit.

## Ambitious design and proportionate uncertainty

Apply the [governing standard](../AGENTS.md#governing-standard-ambitious-design-proportionate-uncertainty-owner-decision-2026-12-06) within existing score weights. Inspect actual first screens and changed states: available observations lead with the useful answer and action; valid empty, stale and unavailable states are distinct, concise and retain useful alternatives; detailed limitations are secondary unless essential to the decision or safety. Review visual craft, purposeful hierarchy, map legibility, clear button affordances and distinctive interactions, not just passing tests. Incomplete external coverage alone does not fail acceptance when the verified product promise remains useful and truthful. Unrun checks, unsupported claims, missing permissions, misleading empty states and unsafe omissions still fail or remain NOT MEASURED. Record the actual evidence; no score or hard gate is waived.

## V1.2.1 machine-checkable review supplement

For substantial releases, record the source categories, time budgets, failure journeys, screenshots and release evidence in a [V1.2 release record](V1_2_OPERATING_KIT.md); run `scripts/verify-experience-os-v1.2.mjs` and central `--check-site` when applicable. This is an **additional structural QA gate** that cannot replace scorecard observation, original owner CI, real source verification, licensed-image inspection or independent public smoke.

For a new central-site canonical verify the actual **visible Tools card ↔ JSON-LD ItemList count/order/entity ↔ sitemap ↔ registry relation**. For provider maps/imagery, verify both mocked failure paths and **live loaded tiles/photographs** after release, not merely an HTTP 200 or a fixture. A short-time visitor recommendation must fit the **full official published duration** or prominently disclose that it could overrun; do not optimize to the minimum.

## Non-negotiable hard gates

1. Source truth: live, observed, forecast, estimated, simulation and editorial labels distinguished; stale data cannot silently produce "good/open/safe".
2. Exact destinations, parking and routes verified against authoritative sources; when uncertain, say so, do not imply safe/allowed access.
3. Images: original real-place match, license, permission, linked credit, crops and deep-scroll load tested. AI-generated destination imagery cannot pretend to be real photography.
4. Useful static HTML answer and official links with JavaScript disabled; clear loading/empty/error state.
5. Maps actually render underlying tiles across zoom levels with markers and controls and attribution, with usable list/OSM fallback; a line on a blank map **fails**.
6. Interaction not hover-only or drag-only: keyboard and single-pointer alternative, no loss of focus, no unannounced hidden control; appropriate accessible targets and reduced motion.
7. Test 360px, 390px, 768px, desktop and a low/slow device scenario; no horizontal scrolling/overlap/green-on-green CTA.
8. Verify no unapproved AdSense, tracking, Redis, canonical/Person, indexing, map-key or source/ownership changes.
9. Owning repo full tests and CI green, actual rendered review done; **never merge while red**.
10. Evidence of result (test output, screenshots, PR details) recorded, with production smoke status truthfully stated.
11. **Connected state (v1.2):** selected ID, detail, card, map or explicit unmapped state, optional photograph/credit, source qualifier and native control agree after initial load, alternate and reversal. Test no-JS and keyboard equivalents where meaningful.
12. **Media resilience (v1.2):** slow/error/no-photo states preserve meaningful answer; prior async image loads cannot replace the new selection. Inspect actual crops and credit links at four viewport widths.
13. **Units and narrative truth (v1.2):** conversion changes display only; authoritative values/ranking stay fixed. Descriptive labels can include legitimate safety caveats; tests do not demand their removal.
14. **Release evidence (v1.2):** distinguish passing PR checks, merged commit, READY deploy matching the SHA, independently observed canonical HTML and later visitor outcome measurements. Mark unknown stages NOT VERIFIED rather than calling them green.
15. **Distinctiveness veto (v1.2):** attach a short side-by-side comparison to the two closest existing site tools, identifying purposeful shared pieces and at least two substantive visitor-serving differences in decision, hierarchy, interaction or editorial/visual identity. Generic clones fail regardless of other grades; unreviewed or missing comparison is NOT MEASURED and not mergeable.

16. **Purposeful motion (v1.2):** when motion is used, it communicates a genuine source-backed state change, not a generic decorative effect; the selected time/place and verified evidence remain synchronized. Reduced-motion, manual controls, rapid scrub/race, unknown data, keyboard, mobile and no-JS fallbacks must pass. No extra dependency without measured justification. See [motion contract](PURPOSEFUL_MOTION.md). Absence of motion is **not** a defect.

17. **Action discoverability (owner-approved):** Primary visitor actions must have unmistakable button or selectable-card affordances, not bare inline hypertext. Use native buttons for state changes and real anchors styled as buttons for navigation; keep editorial citations as links. Provide visible focus, selected and disabled states where applicable, meaningful labels, minimum 44 CSS px primary touch targets, and no clipping at 360/390/768/1440px. Inspect rendered first-screen action hierarchy and exercise keyboard activation and selection reversal. Missing evidence is NOT MEASURED; a hidden or ambiguous primary action fails acceptance. Apply within existing decision, interaction and accessibility scores without changing weights or imposing a common skin.

## Three mandatory scenario examples

- **Destination explorer:** choose two real trailheads; map/cards/featured detail all reflect the same place, with directions **only when independently verified**; unavailable route geometry explicitly says so. Tiles fail → source-linked alternative remains. A→B→A and a slow/failed photo must not show the wrong place.
- **Time-based engine:** switch dates or times; forecast and confidence actually change; stale observation is clearly expired, timezone shown.
- **Live tracker:** select a ship/flight/lock event; recorded last-seen, forecast/ETA and unknown status stay distinct; no invented live position.

## Measurement record

Use `templates/RELEASE_REVIEW.md`. Include per-area grades and links to screenshots/test logs. Where no browser or measured result is available, explicitly report **incomplete**; do not force the project to a fictional 100/100.
