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
