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
