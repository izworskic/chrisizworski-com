# Experience OS 2.0 learning ledger
## Round 001 — structural red team (2026-12-06)
Baseline validator revision: 9a8b821b2d45be3477b22759725f4345512bd5a6.
Evidence kind: automated synthetic receipt attacks. Executed baseline validator logic with its original machine policy in a JS isolate (file loading replaced by injected identical policy). This is not human usability or product quality evidence.

| ID | Attack | Baseline observed | Correction | Retest |
|---|---|---|---|---|
| RT-001 | Three identical scenarios | STRUCTURALLY_COMPLETE | Require distinct normalized scenarios | Pending exact-head CI |
| RT-002 | Same reviewer both disciplines | STRUCTURALLY_COMPLETE | Require independent distinct reviewer IDs | Pending |
| RT-003 | Case/whitespace alias of builder | STRUCTURALLY_COMPLETE | Normalize identity strings | Pending |
| RT-004 | Repeated concept ID | STRUCTURALLY_COMPLETE | Unique nonempty concept IDs | Pending |
| RT-005 | Malformed screens object | THREW TypeError | Treat non-array collections as missing; fail closed | Pending |
| RT-006 | Five repeated answers | STRUCTURALLY_COMPLETE | Reject duplicated normalized answers | Pending |
| RT-007 | Self-asserted owner authorization | STRUCTURALLY_COMPLETE | Require external release-operator context, not record flag | Pending |
| RT-008 | Stale but internally consistent head | STRUCTURALLY_COMPLETE | Match externally resolved SHA | Pending |

Additional attack cases: malformed references/concepts, nested policy mutation, missing external context, unqualified URLs, engineering self-review, invalid numeric scores, every veto at EVS 100, low utility or ordinary craft despite excellent other dimensions. Positive controls include no-map tools and incomplete coverage or minimal features with otherwise acceptable evidence. None of these synthetic cases is an actual product score.

Residual limitation: reviewer names, external authorization context and evidence URLs can still be lied about by an untrusted operator; structural checker cannot authenticate independent identity, evidence provenance, visitor outcomes or authority. Exact-head external verification by a separate authorized release operator remains essential. Repeated answers may be a conservative false-positive; test real reviewer responses and refine only through logged calibration. No mass redesign, actual revenue impact, human usability or independent review established.

## Subsequent rounds
Append dated receipts for exact-head test results, real browser mutants, blind comparisons, independent review, human testing, commercial measurement and corrective experiments. Never replace baseline failures with passing retest results.

## Round 002 — local retest and experiment instrumentation (2026-12-06)
Retested patched validator and test cases at 130b97ec4dc96f07252003ed3c64c7500db7675e: 47/47 passed in an isolated JS execution using injected identical policy, a fixture-only URL parser and assertion shim. This is a scoped logic retest, not a native Node or exact-head CI receipt. The initial harness attempts failed due to module syntax and missing URL global; corrected harness then ran all cases. RT-001–008 are RETESTED in this scope, native CI pending. Paired results analysis at 89703ab0e5e8dd739a0129c69ccd133d7bcf9566: 4/4 synthetic aggregation checks passed in an isolated JS execution with assertion shim. No scores or preferences from real people or independent reviewers.

Browser stress instrumentation added: candidate control plus six planted mutants (dominant missing-data panel, buried map, hidden actions, broken mobile, misleading certainty, decorative clutter), 390/1440px first and full screens, opaque randomized labels and SHA-256 evidence. Fixtures block external requests and use a deliberate unavailable feed. Actual browser execution pending; no creative detection rate measured. The artifact contains both reviewer packet and coordinator-only mapping; a coordinator must provide only reviewer files, not the ZIP with answers, to independent reviewers. The unmodified candidate is a control, not presumed excellent. The wider matched 1.2.1 redesign comparison remains unbuilt.

## Round 003/004 — rendered evidence and external review
Frozen comparison 740ec55ab8570ee74e9d1b65a658735bbce514b6, run 47726682114, artifact 16019093916: 12/12 matched combinations and 36/36 screenshot hashes verified; all nine workflows and Vercel green at that head. Same-agent analysis: on 390px reported state baseline/legacy/challenger map tops 948/661/514 px; ship answer section tops 228/214/1679 px. Moving the map forward buried the other co-primary task. Blocked image occupied blank space. These are synthetic matched states, not real visitor preference or causal OS effect.
Independent Codex review of 740ec55ab8 returned four P2 findings (PR #2173): exact threshold arithmetic error (EVS 90 falsely held), same-document fragment aliases counted as distinct references, control score disagreement hidden by challenger agreement, and browser-launch failure leaving servers listening. Corrections implemented: integer hundredths with explicit max two decimal input precision, canonical HTTPS document URLs without fragment, separate per-variant medians and conservative maximum, and cleanup scope entered before server/browser setup. Regression tests added for first three. Native exact-head retest and independent re-review pending; do not close findings until re-reviewed.
## Round 005 — fourth decision-led synthesis
Owner authorized 2026-12-06. Keep previous three variants unchanged. A fourth local-only transform combines a compact observation band with actual ship answer/refresh/details, adjacent geographic exploration, native directions and a failure-collapsing historical photo. Detailed source counts, timestamp and forecast are discoverable; material ship uncertainty remains visible. No live ship claims from fixtures. Original photo inspected via Wikimedia Commons: Matt Bower, July 2007, CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:Michigan_Limestone_and_Chemical_quarry.jpg . Actual photo delivery and map evidence recorded separately from matched blocked-resource runs. New 4x2x2 comparison requires 16 combinations, captures first/full/changed screenshots, checks co-primary task positions, touch targets, status disclosure, connected selection and photo collapse. No new production route, provider, paid infrastructure or change to frozen challenger. No blind or human preference measured. Require actual render inspection before selecting any design.
