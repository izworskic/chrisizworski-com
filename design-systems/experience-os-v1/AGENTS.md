# EXPERIENCE_OS_V1 — execution instructions for coding agents

Apply [decision value](../../docs/DECISION_VALUE.md) to every tool, site and guide. Show how combining evidence changes the visitor’s choice, when to withhold it and the next useful action. A static guide can express this through a comparison or conditional itinerary.

Apply [platform intelligence](../../docs/PLATFORM_INTELLIGENCE.md) before choosing a new engine or changing a decision. Carry one identical visitor scenario from the existing answer through the proposed answer, loss of evidence, recovery and rollback. Verify the first useful action on phone and desktop. For a static guide, record why a calculation adds no value when applicable.

This package is **research and quality governance, not a public-page template**.

## Experience OS 2.1 — governing creative authority (effective on merge)
Read [EXPERIENCE_OS_2.md](docs/EXPERIENCE_OS_2.md), [value policy](experience-value.json), and [calibration](docs/benchmark-calibration.md). For all substantial visitor work use three genuinely distinct concepts, actual renders, evidenced first-screen and three-hat creative review, EVS >=90 with every dimension >=85 and all vetoes cleared. Run [creative receipt validator](lib/creative-acceptance.mjs) with externally resolved exact head and owner authorization; structural completion is not approval. Engineering retains separate all-hard-gate acceptance under change-intake; eligible active-agent three-hat receipts replace routine outside review in both disciplines. No forced portfolio migration; 1.2.1 historical receipts remain immutable.

## Version resolution — one active framework
For unqualified Experience OS or EXPERIENCE_OS_V1 use the released canonical manifest on main. Explicit historic v1.2 requests resolve to the reviewed 1.2.1 historical commit or tag, not today's authority. See [VERSION_RESOLUTION.md](docs/VERSION_RESOLUTION.md). Check owning repository and open PRs first.

## Non-negotiable design invariant: consistency without sameness

**Standardize the quality. Never standardize away the imagination.** Experience OS is shared research, interaction truth, accessibility, evidence, SEO/ad safety, and release discipline; it is **not** a common page skin, card grid, hero layout, map placement, or mandatory interaction pattern.

For every new visitor-facing tool or substantial redesign, compare the proposed first-screen experience with the two closest existing site tools in the experience brief. Record purposeful reuse and demonstrate material differentiation in at least two of: (1) the visitor decision/answer, (2) composition and information hierarchy, (3) interaction and navigation model, (4) editorial voice, verified imagery and visual identity. Distinction must serve the task, not novelty for its own sake. Replacing photos, titles, colors, or subject labels in the same generic scaffold does **not** qualify. Use source-backed screenshots or wireframes to show the comparison and record evidence in the release review.

**Hard stop:** if a substantive tool is a lookalike of existing tools without a justified, purpose-built visitor experience, the design fails acceptance regardless of total QA score, attractive styling, passing code tests, or reused components. Redesign and re-review before merge. Legitimate shared controls, data contracts, accessibility patterns and consistent navigation remain encouraged.

## Governing standard: ambitious design, proportionate uncertainty (owner decision 2026-12-06)

Experience OS must design exceptional products, not merely achieve technical compliance. A tool can pass every engineering test and still be a mediocre product.

- **Design for the visitor's decision.** Make the answer immediately useful.
- **Lead with what we know.** Present actual observations confidently without overstating them.
- **Design exceptional experiences.** Beautiful maps, strong visual hierarchy, intuitive buttons, meaningful interactions and distinctive layouts.
- **Handle missing data gracefully.** Unavailable information should not dominate the experience.
- **Keep technical limitations secondary.** Make them accessible without cluttering the interface.
- **Release useful products.** Imperfect data coverage is not a defect. Incorrect or misleading presentation is.

Lead with the best available answer and next action, not a generic disclaimer. Show observed values and relevant timestamps; distinguish no recent reports, stale reports and unavailable feeds. For example: "No recent ship reports near Calcite" is not "No ships at Calcite." Put detailed coverage, methodology and provenance in secondary accessible content. Keep material uncertainty or safety restrictions adjacent to the decision whenever omitting them would mislead or risk harm.

Incomplete external coverage alone is not a release veto when the supported visitor decision remains useful and the actual source contract, permissions, freshness, failure behavior and presentation are verified. Do not claim unmeasured coverage, substitute fixtures for live evidence, or conceal a failed required check. If the core answer cannot be supported, narrow the product promise or hold that functionality. Do not activate an unverified optional source.

**The 90/100 design acceptance threshold remains. Perfection of external data coverage does not.** Every creative dimension must score at least 85/100, distinctiveness remains a veto, and all applicable engineering, safety, source-truth and release gates remain mandatory.

## Trigger automatically

When a task in an adopting repository creates a visitor-facing tool, materially changes user interaction, or redesigns an existing tool, **consult EXPERIENCE_OS_V1 without requiring the owner to name it**. For a tiny defect fix, use only directly relevant guardrails. Apply the owning repository's `AGENTS.md`, release gates, and canonical ownership first.

**Purposeful motion rule (v1.2):** Read [PURPOSEFUL_MOTION.md](docs/PURPOSEFUL_MOTION.md) for any animation, time-progression or new connected interaction. Motion is optional, never standardized across tools, must be tied to verified data and disabled as animation for reduced-motion users, and must preserve native manual controls and no-JS fallbacks. Test rapid state changes and A→B→A, without inventing a continuous forecast from discrete samples.

**Action discoverability:** Apply QA scorecard hard gate 17 to new tools and changed visitor interactions. Primary actions use visible button/card affordances; editorial references remain links. Verify touch targets, keyboard focus and rendered hierarchy before release.

## Mandatory work order

1. **Locate:** current production URL, owning repo, generated versus source files, visitor journeys, current baseline, sources, and SEO/ads contracts. Read existing `FIELD_GUIDE_V1` / `JOURNEY_ATLAS_V1` where relevant.
**Editorial companion for parks and landscape tools:** before writing or revising visitor-facing descriptions, read [INTERPRETIVE_VOICE_FOR_PLACES.md](docs/INTERPRETIVE_VOICE_FOR_PLACES.md). Write source-grounded, interpretive guidance in a knowledgeable park-guide voice without falsely claiming agency or employee status. Keep the answer visible, the map and plan factual, and actual mobile text readable. This does not apply indiscriminately to traffic or live status engines.

2. **Research:** before committing to an interface, read this package's `docs/INSPIRATION_LIBRARY.md`, `docs/INTERACTION_PATTERN_LIBRARY.md`, `docs/ANTI_PATTERNS.md`, `docs/TECHNOLOGY_DECISIONS.md`, and `docs/RESEARCH_SOURCES.md`. For new/major work, investigate at least two relevant **external, credible, currently checked** examples and primary data/rights sources; cite exact URLs and checked dates. Use counterexamples.
3. **Frame:** complete `templates/EXPERIENCE_BRIEF.md` in project docs. State the user's question, what changes when a control is used, three genuinely different concepts, why one was selected, no-data behavior, and evidence requirements. For substantial multi-surface interactions, also fill [`templates/STATE_MATRIX.md`](templates/STATE_MATRIX.md) and read [`docs/CONNECTED_EXPERIENCE_CONTRACT.md`](docs/CONNECTED_EXPERIENCE_CONTRACT.md): one stable selected ID, source/data/display separation, known unknowns and every critical failure mode.
4. **Build:** implement the least complex practical architecture. No React/Rust/3D mandate. Preserve HTML-first answer, readable sources, accessible and reversible interactions; map tiles + pins + route must be verified, not merely an API 200. For cross-product component continuity, evidence-vs-availability presentation and anti-slop subtraction without overriding distinctiveness, consult [`docs/PRODUCTION_DESIGN_STANDARD_DRAFT.md`](../../docs/PRODUCTION_DESIGN_STANDARD_DRAFT.md), [`FOUNDATION_CONTRACT.md`](../production-design-pilot/FOUNDATION_CONTRACT.md) and [`EDITORIAL_DATA_CONTRACT.md`](../production-design-pilot/EDITORIAL_DATA_CONTRACT.md).
5. **Test:** real browser at 360/390/768/1440px; changed controls with three meaningful scenarios; failed network, stale data, map tiles missing, keyboard, reduced motion, no JavaScript, focus, responsive photos. Explicitly exercise selection A→B→A, a photo-free route, a failed/slow image, units and source precision, first-screen answer/action placement, and map-missing state where relevant. Test semantic correctness, not incidental descriptive label equality. Save and **inspect** changed-state screenshots. Use Playwright/Storybook when installed, not as assumed dependencies.
6. **Gate:** complete `docs/QA_SCORECARD.md`, the exact-head adversarial creative receipt and separate engineering acceptance. Unmeasured is not passed. Run all existing owning-repo tests and full CI; no merge while red.
7. **Learn:** record a tested pattern or anti-pattern, exact implementation evidence, sources, and what did not work in the research/experience ledger. Consult [`docs/PILOT_LESSONS_V1_2.md`](docs/PILOT_LESSONS_V1_2.md) before reusing prior park UX patterns. Distinguish implemented, CI/browser verified, production READY, live-public verified and actual visitor outcome measured; never collapse them into one “done” claim. Do not misrepresent analytics improvements.

## Retained V1.2.1 structural evidence process (substantial work only)

After the experience brief and state matrix, read [V1_2_OPERATING_KIT.md](docs/V1_2_OPERATING_KIT.md) and [GOOSEBERRY_PILOT_20261031.md](docs/GOOSEBERRY_PILOT_20261031.md). Create an intentionally incomplete release record with `scripts/new-experience-os-v1.2.mjs` and fill actual claims, checked sources, six meaningful interaction/failure scenarios, loaded-photo evidence and distinct release stages. Validate with `scripts/verify-experience-os-v1.2.mjs` and, on this central site only, `--check-site`. It is a source-and-evidence **structural** check, never a substitute for the owning repo's actual browser, public API/tile, SEO/ads or live source checks.

For any new canonical central-site tool, plan its Tools card, JSON-LD ItemList **in visible order**, sitemap, registry and directed relationships in the initial PR; don't launch a stranded page. For a conservative short visit, evaluate the full official time range, not simply its lower bound. Test real external map tiles and loaded photography after a real deployment, not only deterministic fixture images.

## Non-negotiable truths

Never invent live access, open trails, verified routes, measured drive times, scores, sensor freshness, weather certainty, or actual photo provenance. Do not copy other companies' UI assets, licensed map layers, or restricted trail data. No AI-generated place photograph masquerading as the destination. Preserve one canonical intent owner, visible creator identity, search indexing, and existing ads policy. No Redis added. No automatic geolocation or tracking. No unapproved production framework migration.

**Cross-repo limit:** this root-level package is not automatically loaded by agents in sibling repositories. Add a small adopting `AGENTS.md`/supported harness pointer **in the owning repo** before claiming automatic retrieval there. See `docs/MULTI_REPO_ADOPTION.md`.

## Optional Place & Story enhancement

When a user specifically requests richer location photography, sense of place or interpretive narrative, read [Place & Story](docs/PLACE_AND_STORY.md) and the owning tool's photo standards. Curate exact location and license evidence; keep original visitor decisions, source truth, accessibility, canonical/ads and specialist boundaries. This pattern is optional, **not** a required page skin or a reason to add unrelated photos.

## Editorial voice activation
For every public-facing copy creation or rewrite, including copy-only requests, apply the [editorial personality and voice standard](docs/EXPERIENCE_OS_2.md#editorial-personality-and-voice-standard). Select and record a product-specific voice before drafting; retain proportionate evidence and three-hat review for meaningful changes. Existing creative and engineering gates remain unchanged.
