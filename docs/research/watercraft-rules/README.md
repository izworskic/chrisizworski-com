# Interstate watercraft rules research, 2026-11-30

Intake: checked two open hub PRs (#2071 reservoir feasibility and #2075 snow totals retention); neither overlaps. IMPLEMENT, data-contract-validation. Owner requested a bounded nonproduction implementation. No registry node, public page, route, API, dependency, scheduler, source polling, SEO/Person, ads, or deployment configuration changes. Existing PR previews may build. No automatic merge. This is a fixture-driven checklist evaluator, not a live permit or inspection service.

## Run

`node --test tests/interstate-watercraft-rules.test.js`

Only MT, ID, WY, user-supplied entry and watershed facts, and a small set of vessel categories are supported. Each evaluation returns individual actions and explicit unknowns; it can never establish launch clearance. A date after or before the snapshot only exercises candidate boundaries, not authority coverage. No route geometry, station hours, fees, automated evidence fetch, current waterbody classification, or completeness is established. No user data is stored. A reviewed-fixture label is a synthetic replay input, not a proof of a live source.

## Authority ledger

- MT direct official summary: https://fwp.mt.gov/conservation/aquatic-invasive-species/rules (retrieved in web review 2026-11-30). Separate inspection source https://fwp.mt.gov/conservation/aquatic-invasive-species/watercraft-inspection-stations. ID/WY receipts can conditionally meet ordinary entry obligations; separate Flathead/Continental Divide rules remain. Seal applicability is supplied, not inferred. No fixed expiration is assumed for ordinary receipts; honor a documented expiry and invalidate later water contact. Alberta is outside the scoped replay.
- ID direct official release: https://agri.idaho.gov/pressrelease/watercraft-inspection-stations-open-for-2026-season-in-idaho/ (retrieved 2026-11-30). Out-of-state inspection and decontamination language, no foreign reciprocity assumed; sticker coverage for resident craft not modeled.
- ID local authority: https://invasivespecies.idaho.gov/snake-river-access describes Broken Bridge to Hansen Bridge; general https://invasivespecies.idaho.gov/watercraft-inspection-stations describes Broken Bridge to Pillar Falls. Common region and disputed region are manually classified for replay only. No GIS validation. Do not infer closure or an exemption from mismatched scope.
- WY agency https://wgfd.wyo.gov/Regulations/Boating/Aquatic-Invasive-Species direct web fetch 403, indexed notice indicates effective 2026-11-01. Older FAQ https://wgfd.wyo.gov/watercraft-inspection-information conflicts with revised Chapter 62 section 4(b) paddleboard/inflatable exemptions. State rule registrar https://rules.wyo.gov/ reachable as search interface, exact filed packet not directly retrieved. Secondary transcription https://app.midpage.ai/laws/wy-rules/a040/p0001/c62-8c47eb gives filed identifier 040.0001.62.08212026, section 10 effective November 1, sections 4,5,9. Candidate logic tests seasonal rules, revised exemptions and receipts, but all Wyoming prelaunch and decal conclusions remain unknown. No old-version model and no third-party approved-program list established. Obtain filed rule through registrar and agency confirmation before promoting; do not bypass 403. Posted station instructions take priority. No fee assertions.
- Source rights for automated redistribution, source fingerprints, direct machine retrieval, future effective dates and geographic scope NOT VERIFIED. Demand NOT MEASURED. No competitor superiority established.

## Acceptance boundary

Regression cases are synthetic, not live acceptance. Required independent exact-head review, full repository CI and owner merge approval remain; no browser gate applicable to this offline prototype. Before any public decision: verify current primary sources and permissions; model rule version/receipt status and waterbody scope independently; compare actual trip checklists against authoritative human review and existing Expect to Inspect; verify route station intersection and actual dates/hours. No production release requested. Olympic monitoring remains separate.
