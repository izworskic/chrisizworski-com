# Experience release scorecard — 2.0 visitor value and separate engineering evidence

Use [EXPERIENCE_OS_2.md](EXPERIENCE_OS_2.md) and the machine-readable value policy. Historical 1.2.1 grades are not converted. The only active creative weights are:

| Dimension | Weight | Evidence |
| --- | ---: | --- |
| Utility (U) | 25 | Useful decision and completed visitor action |
| Decision clarity (D) | 20 | Immediate comprehension and proportionate uncertainty |
| Visual and emotional quality (V) | 20 | Actual rendered craft and meaningful identity |
| Interaction (I) | 15 | Causal, accessible, reversible behavior |
| Communication (C) | 10 | Cognitive efficiency and clear language |
| Return value and distinctiveness (R) | 10 | Meaningful differentiated value and reason to return |

Each score 0–100; weighted EVS >=90, each >=85; no rounding up, all applicable vetoes cleared, adversarial creative and separate risk-tiered engineering acceptance under change-intake (three-hat default, independent escalation as required). NOT MEASURED remains ungraded. No points for engineering effort or test count. All 17 hard gates below remain mandatory and noncompensable; never merge while red. No approval from structural checks alone.

## Ambitious design and proportionate uncertainty

Apply the [governing standard](../AGENTS.md#governing-standard-ambitious-design-proportionate-uncertainty-owner-decision-2026-12-06) within the 2.0 creative dimensions. Inspect actual first screens and changed states: available observations lead with the useful answer and action; valid empty, stale and unavailable states are distinct, concise and retain useful alternatives; detailed limitations are secondary unless essential to the decision or safety. Review visual craft, purposeful hierarchy, map legibility, clear button affordances and distinctive interactions, not just passing tests. Incomplete external coverage alone does not fail acceptance when the verified product promise remains useful and truthful. Unrun checks, unsupported claims, missing permissions, misleading empty states and unsafe omissions still fail or remain NOT MEASURED. Record the actual evidence; no score or hard gate is waived.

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

17. **Action discoverability (owner-approved):** Primary visitor actions must have unmistakable button or selectable-card affordances, not bare inline hypertext. Use native buttons for state changes and real anchors styled as buttons for navigation; keep editorial citations as links. Provide visible focus, selected and disabled states where applicable, meaningful labels, minimum 44 CSS px primary touch targets, and no clipping at 360/390/768/1440px. Inspect rendered first-screen action hierarchy and exercise keyboard activation and selection reversal. Missing evidence is NOT MEASURED; a hidden or ambiguous primary action fails acceptance. Apply within the applicable creative dimensions and separate engineering accessibility gate or imposing a common skin.

When assessing ad placement or exclusion changes, compare the same task under [empty, delayed, filled and overlay states](ADVERTISING_REVIEW.md). A blocked control or displaced first answer requires repair.

## Three mandatory scenario examples

- **Destination explorer:** choose two real trailheads; map/cards/featured detail all reflect the same place, with directions **only when independently verified**; unavailable route geometry explicitly says so. Tiles fail → source-linked alternative remains. A→B→A and a slow/failed photo must not show the wrong place.
- **Time-based engine:** switch dates or times; forecast and confidence actually change; stale observation is clearly expired, timezone shown.
- **Live tracker:** select a ship/flight/lock event; recorded last-seen, forecast/ETA and unknown status stay distinct; no invented live position.

## Measurement record

Use `templates/RELEASE_REVIEW.md`. Include per-area grades and links to screenshots/test logs. Where no browser or measured result is available, explicitly report **incomplete**; do not force the project to a fictional 100/100.
