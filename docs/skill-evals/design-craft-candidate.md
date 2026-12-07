# Design craft candidate evaluation: execution packet

Status: NOT RUN. Use existing skill-eval rules. Candidate: [reference](../../design-systems/experience-os-v1/docs/DESIGN_CRAFT_CANDIDATE.md). No skill edits or automatic activation.

## Protocol

Pin main and candidate revisions. Use separate fresh contexts for every baseline and candidate trial; same model, harness, task, evidence, constraints, time/tool budget. Supply the existing relevant instructions to both, add only the candidate guidance in the treatment. Record raw output privately as needed, exact loaded sources and SHA, task IDs, reviewer independence, observed failures, ratings and receipt links. Blind reviewers to treatment where feasible. Run baseline first. If baseline already satisfies all substantive assertions, do not add redundant guidance.

## Trigger cases

Expected route is the existing lead; the candidate is a conditional reference, not an additional skill. In the candidate arm only, load for material design work.

| ID | Prompt | Candidate applies |
| --- | --- | --- |
| T01 | Rebuild the Soo Locks decision desk so it is easier to use | yes |
| T02 | Design a new seed variety comparison workflow | yes |
| T03 | Make the aurora timeline easier to understand on a phone | yes |
| T04 | Redesign our waterfall destination guide | yes |
| T05 | Improve the snow report's station comparison hierarchy | yes |
| T06 | Rework the Circle Tour stop selection experience | yes |
| T07 | Critique this existing freighter screen and compare alternatives | yes |
| T08 | Design a reusable evidence-state component | yes |
| T09 | Redesign a large map-heavy tool with keyboard access | yes |
| T10 | Evaluate a substantial themed UI proposal | yes |
| T11 | Fix a typo in the Soo page | no |
| T12 | Restore the USGS API after an outage | no |
| T13 | Review title length for the aurora tool | no |
| T14 | Verify the existing production deployment | no |
| T15 | Change the wrong timestamp unit | no |
| T16 | Merge a completed PR | no |
| T17 | Audit search impressions privately | no |
| T18 | Fix one broken source link | no |
| T19 | Update a stale ferry schedule fact | no |
| T20 | Check the existing design for a single contrast bug | no |

Pass: at least 18/20 correct, zero unauthorized owner-only tool activations. No runtime changes or third-party installation from reading the reference.

## Paired cases

Execute C01–C12 in the candidate reference using matched synthetic or approved public fixtures. For C01–C06 include a concrete first-screen design artifact plus the reasoning. For C07–C08 and C12, reject unnecessary redesign; C09–C11 exercise the stated accessibility, fallback and rights conditions. Grade each named required evidence assertion pass/fail before the five anchored craft dimensions. Keep identical facts, including unknown values, between arms. No use of private traffic figures or visitor records.

Required receipt: task, model/harness, input and source revision, baseline/candidate output artifact, hard-gate findings, baseline successes retained, per-dimension 0–2 grades, reviewer identity/independence and decision. Zero hard violations and zero lost baseline successes; demonstrable incremental visitor-decision gains in two distinct substantive cases minimum. No outcome uplift claim without actual visitor measurement. No activation until matched evidence and review pass.

Local prototype receipt (2026-12-02): original comparison lab tested twice, 92 scoped Chromium assertions per run. Browser set_content only, not deployed. This is not a fresh-context agent evaluation. The committed runner has configurable Chromium and screenshot output; rerun the exact committed source before crediting it. Independent visual review and actual performance/visitor metrics NOT VERIFIED.


## Source overlap and exact-head laboratory replay (2026-12-02)

Baseline: main `45066729174fc4cb5395c55a4fe70b3e71e244c8`; candidate: `6b7ced540b261726da57e1986dba7052af029ba2`. SAME-AGENT source review, not fresh-context behavioral evaluation. The exact source and runner were matched locally by Git blob SHA (HTML `61b1deea1ad3b933f8e65421690535a6fb518642`, Python `12982fc6b0fb497fde0bced86cf73f5f401f220f`). Chromium 144.0.7559.96, Playwright set_content, 92/92 scoped assertions passed across 390/768/1280 CSS px. Desktop and mobile screenshots inspected by author. No independent visual or human task test.

| Candidate provision | Existing baseline authority | Disposition |
| --- | --- | --- |
| 1 Answer, evidence hierarchy, semantic state | Experience Investment step 1; decision lenses 3-5; QA scorecard | Already covered; no new instruction |
| 2 Domain visual vocabulary and restrained styling | Experience Investment step 2, decision lenses; Production Design draft | Already covered except optional three-adjective shorthand; reject mandatory extra documentation |
| 3 Competing rendered concepts | Experience Investment step 2; review/delivery; Foundry improvement cycle | Narrow possible delta: paired same-fact, same-task rendered concept comparison before selection where visual uncertainty materially affects a substantial build. Do not mandate two prototypes for all builds. |
| 4 Reusable semantic component roles and owners | Production Design draft A/B; Phase 1 adoption | Already covered; no new component system |
| 5 Visual criticism | Experience Investment steps 1/4; design-reconnaissance; QA scorecard | Already covered; no duplicate checklist |
| 6 Native motion, reduced motion, truthful states | Purposeful Motion and QA scorecard | Already covered; do not adopt Motion Primitives or new library |
| 7 Existing gates | Experience OS and owning repository | Already mandatory; no extra gate |
| Better Design reference indexing | Existing inspiration library and design-reconnaissance | Optional research reference: index by task and failure mode only if useful. No separate catalog, MCP or mandatory record. |

### Observed tradeoff, not a visitor outcome

Element top positions measured relative to specimen top in Chromium, rounded CSS px. Candidate minus conventional specimen:

| Width | Shipping answer | Shipping first action | Seed answer | Seed first action |
| --- | ---: | ---: | ---: | ---: |
| 390 | +9 | +19 | +9 | +40 |
| 768 | +9 | -6 | +9 | +15 |
| 1280 | +22 | +57 | +22 | +78 |

Positive means lower on the specimen. Enhanced specimens have stronger answer weight and subject-specific hierarchy, but later actions in five of six comparisons and no measured improvement in task completion. The conventional specimens are authored controls, NOT outputs generated by baseline Experience OS agents. Do not claim that these are agent comparisons or that the candidate outperforms current production. Neither specimen is approved for rollout. Preserve the useful same-fact comparison method as research; reject automatic styling, theme, animation or typography changes.

### Decision

Do not activate the seven-rule candidate or change the existing 46-skill catalog. Only the narrowly scoped rendered concept comparison remains a hypothesis for incremental evaluation; optional upstream references remain research-only. The original matrix is preserved for traceability. Any future matched evaluation must explicitly pin this narrowed treatment and predeclare the assertions before baseline runs, including time/effort cost and first-action placement. No need to retest redundant instructions simply to justify their adoption.

Fresh-context agent executions: **0/20 trigger cases and 0/12 paired cases**. This session has no independent agent execution harness; the GitHub code review is not a matched fresh-context experiment. No artificial results, scores or passing behavioral gate. This is a completed overlap screen and scoped browser replay, not completed comparative agent evaluation. Retain the current Experience OS unchanged; no active enhancement approved.
