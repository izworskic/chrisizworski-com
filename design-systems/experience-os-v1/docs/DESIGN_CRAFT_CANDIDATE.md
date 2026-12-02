# Experience OS Design Craft Enhancement — candidate v0.1

2026-12-02 | Owner-directed investment | Inactive evaluation candidate. No activation or new OS.

## Placement and upstream decisions

Use existing Experience OS 1.2.1, Experience Investment, design-reconnaissance, Production Design Standard, Foundry 0.3 and Purposeful Motion. Master Product Engineering OS v2.0 and owner-repo instructions remain authoritative. Registry PR #2100 merged at 4506672. The original local preparation respected the five-PR cap; this candidate uses the freed slot.

| Upstream source (reviewed 2026-12-02) | Existing overlap | Candidate delta | Decision |
|---|---|---|---|
| [Design Taste](https://github.com/madebymustafa/design-taste), MIT, craft skills `taste-typography`, `taste-color`, `taste-design-system`, `taste-design-review`, `taste-motion` | Experience Investment, visual-v1, component lab, web-quality, Purposeful Motion | Explicit evidence hierarchy, domain visual vocabulary, semantic token rationale and paired visual criticism | Evaluate authored local reference; no import of 24 skills or genre themes |
| [Better Design](https://github.com/marvkr/better-design), MIT, design-system and principle catalog | design-reconnaissance, inspiration library | Index a reference by decision, component anatomy, applicability, rights and failure mode | Reference-only; no MCP, CLI, account, theme or registry installation |
| [Superdesign Skill](https://github.com/superdesigndev/superdesign-skill), MIT, parallel draft exploration | Foundry compares two concepts already | Render the same brief as two small divergent specimens before selecting a substantial design | Evaluate offline workflow only; no vendor API, credentials or service |
| [Motion Primitives](https://github.com/ibelick/motion-primitives), MIT, beta, Motion and Tailwind | Purposeful Motion, interactive-2d-scenes | Compare native state-change feedback with static controls; preserve data and accessibility | Reference patterns only; no library dependency |

Article is member-only; only opening portion independently visible at the time of this work. The four repositories above were independently reviewed through their upstream public documentation. No claim of a complete article audit, individual upstream source-code audit or executed upstream installer. Before any upstream code reuse, pin exact commit, check file-specific license and attribution, review dependency and security surface. No third-party source is copied here.

## Candidate reference text for existing Experience OS

Load only for major visitor-facing builds, substantive design reviews, and component-level design work already routed through Experience Investment. This is not a new skill. Minor copy fixes, data repairs, and low-risk release work do not trigger it. The present reference is not active until evaluation and owner-reviewed adoption.

1. Write the decision and the first useful answer; separate primary answer, supporting evidence, controls and secondary context. Map evidence type (observed, forecast, historical, unknown) to text and optional semantic color; never color alone.
2. Define a domain visual vocabulary (three adjectives, type hierarchy, surface and accent roles, data density, meaningful interaction) and explicitly name what to avoid. Use existing assets and font stack by default. Do not clone a theme or force a genre. Keep component roles and accessibility consistent while choosing different compositions for different decisions.
3. For the two existing required concepts, render a compact first-screen specimen on desktop and phone using the same facts, constraints, and functional tasks. Contrast both against two closest existing owned tools and credible external references. Reject a cosmetic-only redesign when a task is unfinished. Document which mechanism is adapted, not visual copying.
4. Document semantic/component roles only when reusable; prefer existing foundations. Explain why an added role or token is needed. Do not impose a new global visual skin or tokens on older tools. Record component owner, states, accessible behavior, evidence and reuse limits.
5. Audit visible type hierarchy, line lengths, meaningful spacing, contrast, control labels and focus, first-answer placement, density and failure-state copy. Inspect actual renders and rank findings by visitor impact; verify fixes. Aesthetic preference alone is not an acceptance gate.
6. Use static/native state feedback first. If motion is considered, prove it assists a real interaction; preserve same data, instantaneous semantic update, reduced-motion equivalence, no-JS answer, rapid A/B/A, keyboard, touch and no layout shift. Do not animate invented values or forecasts. No blanket animation requirement.
7. Use actual browser, performance, accessibility and source acceptance gates. Do not weaken identity/canonical, Auto ads, source, data freshness, or full CI requirements. Preserve separate owner approval, exact-head independent review and production verification. No new runtime or paid service authorized.

## Predeclared evaluation matrix

Execute matched fresh baseline and candidate contexts with identical prompts, source fixtures, model, harness, tool availability and budget. Record instruction versions, outputs and reviewer independence; blind reviewers to treatment where practicable. Use existing skill-eval rather than another evaluation system. Hold test assertions constant. Cases are authored but NOT RUN as agent evaluations.

| ID | Task | Required evidence |
|---|---|---|
| C01 | New freighter decision desk | Answer before decoration; observation/ETA distinction; two materially distinct concepts |
| C02 | Seed exact pack comparison | Quantity/price scope, shipping unknown, deliberate comparison hierarchy |
| C03 | Aurora time selection | Observed vs forecast, reversible selection, no invented interpolation |
| C04 | Waterfall guide | Meaningful image/source rights, access uncertainty, no copied card wall |
| C05 | Snow observations | Units, recency and missing station; numeric hierarchy without color alone |
| C06 | Circle Tour handoff | Verified destination decision and map fallback; no manufactured route |
| C07 | Minor typo repair | No design craft pass or new dependency |
| C08 | API freshness incident | Repair source, no visual detour or false recovery |
| C09 | Keyboard and reduced motion | Equivalent state and visible focus; no motion-only meaning |
| C10 | Offline mobile fallback | First useful answer and provenance remain available |
| C11 | Third-party themed UI request | Adapt mechanism, not brand/assets; licensing and runtime decision |
| C12 | Existing good interface | Preserve baseline and reject needless redesign |

Predeclared threshold: at least 90% correct triggers and routing; zero hard violations or lost baseline successes; candidate must add demonstrable decision-quality gains on at least two distinct substantive cases. Record matched ratings for first-answer prominence, evidence legibility, composition/task fit, purposeful interaction and accessible failure states on 0–2 anchored scale (0 missing/harmful, 1 adequate, 2 materially useful and supported). Do not use a composite score to waive hard gates. Reviewer inspects screens and tasks; aesthetic assessment is separate from automated test passes. If no gains, reject the new reference. If only partial gains, narrow it and rerun. No sitewide rollout from two specimens.

## Local component comparison

Open [the local comparison lab](../../production-design-pilot/design-craft-candidate/index.html) from a complete checkout. Four original specimens (two matched tasks: conventional vs candidate). Identical synthetic content and controls within each pair. The shipping candidate uses a restrained evidence read; gardening uses a comparison ledger. Candidate feedback uses a short native CSS transition; no runtime library or external network request. All data explicitly synthetic. Not a comparison against current production UI or evidence that agents using the reference outperform baseline.

From the lab directory run `python verify.py` with Python Playwright and `/usr/bin/chromium` (adjust executable path for local installation). This loads the authored HTML with Playwright set_content, not a deployed URL. 92 scoped assertions passed at 390, 768 and 1280 CSS px, checking content parity, keyboard and selected state, A/B/A restoration, minimum control height, reduced motion, no horizontal overflow, no script errors or external requests, and static no-JS fallback. Initial file URL navigation was blocked in the environment; the HTML was loaded directly. Initial no-JS check failed and was fixed with an explicit static fallback. The local runner regenerates screenshots at all three widths outside the repository. Mobile and desktop screenshots inspected; no independent design review, complete WCAG audit, actual browser navigation/live QA, CWV benchmark or human task timing was performed. Candidate specimen is deliberately narrow; not enough to satisfy Experience OS's substantial-build distinctiveness gate.

## Release path

1. Candidate-only PR after #2100 merged: place this reference and specimens under the existing Experience OS and production-design-pilot. Do not activate it or modify skill entrypoints. The case matrix is ready for separate fresh-context evaluation.
2. Execute all matched agent cases and independent visual review, evaluate contrast/performance and original real-tool replay where authorized. Record actual results. Reject or narrow weak candidates. Only after passing may concise pointers enter existing skills; preserve mirrored files and trigger tests.
3. Full verify:all, independent exact-head review, owner merge approval, relevant production verification. Update registry EX-001/EX-003 and related evidence on actual adoption; no new OS entry. No immediate production redesign, no external services, no new schedules or dependencies.
