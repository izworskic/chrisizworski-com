# Execution reliability candidate — Product Engineering OS

2026-12-02 | SKILL GOVERNANCE / IMPLEMENT | Existing Product Engineering OS v2.0, change-intake, Foundry and Sentinel remain authoritative. Candidate advisory only; no new OS, automatic activation, GitHub workflow, paid API, scheduler, dependency, route, data change or release authority.

## Smallest durable unit

Use the existing PR as the durable execution record, not a second task tracker. Before a handoff, inspect the live PR, exact head, branch, base, current checks and review. Record the returned compact JSON as an explicitly dated checkpoint in the existing PR conversation only when there is a meaningful state change (not every poll). Keep objective links and the next action; never post raw API responses, private analytics, visitor information, tokens or agent traces. A later agent must re-read live evidence; a checkpoint is historical, not authority. No pre-PR atomic task claim or distributed lock is implemented; keep the existing one-PR-per-tool/five-open-PR rule and intake overlap review. Concurrent intake remains a residual risk.

```sh
node scripts/inspect-execution.mjs --pr 2101
node --test tests/execution-reliability.test.js
```

Optional offline fixture: `--snapshot FILE` uses the same evaluator and is explicitly labeled untrusted. Live mode needs an already authorized GitHub CLI session and performs GET-only calls for this repository. No shell evaluation, mutation, merge, workflow dispatch, local state storage, external telemetry or credential printing. CLI unavailable, pagination bound exceeded, malformed evidence, ambiguous duplicate checks, stale head or changed main => conservative hold. `mergeAuthorized` is ALWAYS false, even when core checks and review appear green. The report is an advisory, not a replacement for any owner/repository gate. Extra check applicability and explicit review receipt, risk/independence, source/browser/ads/SEO constraints, owner approval and deployment/production verification remain manual. Skipped optional checks need scope review. A closed or merged PR does not prove deployment or acceptance. Review receipts from any provider require manual verification. The advisory locates structured exact-head `engineering-review:v1` receipts from any reviewer and routes qualifying ones to REVIEW_RECEIPT_NEEDS_VERIFICATION, listing each reviewer with its self-declared risk and independence. An exact-head receipt reporting findings blocks (REVIEW_REQUIRED) even when the Codex summary is clean; earlier-head receipts are ignored for location but earlier findings are surfaced; malformed markers are reported; quoted examples for other repositories or PRs are ignored. It never authenticates a comment, marks review passed, resolves findings, or authorizes merge. Codex is not required solely because its summary is absent, and a running automatic Codex review is noted, not awaited.

## Scope and research references

| Reference | Adaptation | Not adopted |
|---|---|---|
| [Factory](https://github.com/addyosmani/factory) | GitHub as durable work context, explicit handoff | Separate worker system or autonomous merge |
| [Software Factory Reliability](https://github.com/sjarmak/software-factory-reliability) | Fault cases for interruption, stale evidence, cancellation, conflicts | New monitoring service |
| [DoorDash orchestrator](https://github.com/doordash-oss/agentic-orchestrator), [Symphony](https://github.com/openai/symphony) | Deterministic next-action classification | Agent fleet, Linear migration, execution daemon |
| [Dark Factory](https://github.com/DUBSOpenHub/dark-factory) | Independent evaluator-owned holdouts as future scoped research | Hidden production mutation, weaker release rules |
| [gh-aw](https://github.com/github/gh-aw), [Codex Action](https://github.com/openai/codex-action) | Evaluate existing approved agent execution paths | New credentials, paid provider calls or agent workflow |

These are original local implementations of general methods, not vendored upstream code. Existing CI already cancels obsolete runs; existing Foundry records source-bound before/after proof, and Sentinel owns production incidents. Do not duplicate those systems. Existing `npm test` glob includes the new tests; no separate scheduled CI.

## Evaluation and limits

28 synthetic fault/decision cases passed in the authoring JavaScript isolate using the exact evaluator and case definitions written into the candidate. Node runner, exact live CLI with gh, independent review, full repository CI, fresh-context agent effectiveness and actual interruption recovery remain NOT VERIFIED until separately observed. Fixtures include stale/changed revisions, missing/skipped core checks, failing/timed-out/cancelled CI, duplicate checks, spoofed provider, stale/missing reviews, unresolved findings, draft/conflict/closed/merged, malformed data. This is not an atomic claim system, independent security audit, or proof of time savings. The core required check names are specific to the current central repository's normal PRs; other repositories and exceptional workflows require separate adoption. No auto-merge. If main has changed or the check set differs, hold for human reconciliation rather than weakening requirements.

Next scoped investment: verify advisory against real historical and open PR receipts; complete Node CI and independent review; pilot a voluntary checkpoint on one ordinary change and recover it in another fresh context. Measure manual continuation count, repeat inspections, false-ready claims, time and actual costs against baseline. Only then decide whether to integrate a pointer into existing OS entrypoints and OS Registry. Do not make a new mandatory skill without the existing paired behavioral gate.

Fresh-context evaluation feasibility: the repository has historical Phase 1 results, a skill maturity registry and normal CI, but the current connector exposes no general fresh-context agent execution action; Codex PR reviews are not a trial harness. The GitHub workflow inventory has no configured Codex Action/gh-aw evaluation runner. Do not infer API availability from ChatGPT subscription. Independent holdout tests for science and visitor tools should be designed with separate evaluator custody and synthetic/public fixtures; no actual independent agent results or Sentinel changes claimed. Cross-repo integration requires separate owning-repo review.

## Real receipt replay — initial finding

The exact initial evaluator was executed in a JavaScript isolate against actual GitHub API snapshots for merged PR #2101 and open PR #2096. Both had historical base SHAs, so the initial evaluator returned UNKNOWN even though the read itself was stable. This was a classification defect, not evidence of a failed release. The revised evaluator distinguishes open BASE_DRIFT (manual reconciliation) from merged POST_MERGE (verify deployment), while a changing snapshot still fails closed. Two regression cases added; all 30 synthetic cases passed in the same authoring isolate. Live CLI and independent review remain unverified; do not infer savings or actual resume success from these tests.

### Corrected replay and final safety refinements

Re-executed the corrected evaluator (blob f43c0adde5153a780fb20e90eb2ce94301455f23) using live API snapshots: #2101 => POST_MERGE, merge 264a5a61f2a561991050dd32fad96d382801c0ad; #2096 => BASE_DRIFT (historical base versus current main); both mergeAuthorized=false. No PR changed as a result. Final candidate additionally rejects draft, branch, mergeability or merge-commit changes during collection; CLI rejects non-main targets and returns exit 2 for BASE_DRIFT. All 33 synthetic cases pass in the authoring isolate. Exact final Node CLI execution and independent review are still pending; these records are replay evidence, not a production release receipt.


## December 8 review cost candidate

The original evaluator recognized only the Codex bot summary. The revised advisory identifies alternate exact-head receipt candidates without certifying them. Existing CI, ambiguity, stale-head, unresolved findings and manual gate rules remain. In the authoring JavaScript isolate, the original evaluator passed 45/48 assertions against the expanded fixture suite; the candidate passed 48/48. Every case still returns mergeAuthorized=false. The new cases include spoofed links, stale heads, self-review at moderate/critical risk, unresolved findings, duplicate receipts, pending Codex, and low-risk owner authorization. These are synthetic source-level tests, not independent behavioral evaluations or actual provider/cost measurements. Node CI, exact-head independent review, fresh-context paired trials and owner activation remain pending. No paid automation added. (Status at 4857cae; see the updates below.)

Independent review update (2026-12-08): the reviewing session found that an exact-head blocking receipt from a non-Codex reviewer was ignored when the Codex summary was clean, and that an earlier-head receipt blocked location of a valid exact-head receipt. Both are fixed; the suite is now 69 cases (the earlier evaluator fails 9 of the 21 new ones), all passing under Node 22 with mergeAuthorized=false in every case.

Second independent review update (2026-12-08): nonconforming markers that name this PR (string PR number, repo case, multi-line JSON, terminator spacing, short or uppercase SHA, unparseable JSON) now hold at REVIEW_REQUIRED as NONCONFORMING_RECEIPT instead of being dropped beside a clean Codex summary. `author-started` is an accepted independence value. A clean Codex summary is flagged for its missing tier and independence and no longer hides listed alternate receipts; earlier-head Codex findings and edited receipt comments are surfaced. A later delta fix also holds markers that omit or garble repo or pr unless they positively name another well-formed repository or PR, and ignores plain mentions of the marker name. 93 cases pass; mergeAuthorized is false in every case.
