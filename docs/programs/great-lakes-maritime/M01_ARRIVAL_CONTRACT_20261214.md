# M-01 — Shared arrival and passage contract: audit and proving case
2026-12-14. Evidence source pinned to 07ea81ab29307b8a26000d349ab15751c12390a0, main verification run 49291714348 successful; both Vercel statuses successful. Main advanced one unrelated Moon Tonight documentation commit to 52ab160feec93d973b8bb47a9a16737baba6fff6, with push run 49293121604 pending at handoff. No production implementation or release.

## Intake
Owner-directed program: which ship, supported arrival window, public viewpoint and honest uncertainty. Product Engineering OS MEASURE/PROPOSE, change-intake and AIS OS; Experience OS applies to future substantial visitor changes, not this source-only audit. M-05 priority 20: private growth snapshot unavailable in this session; NOT MEASURED, retain queue item. M-01 priority 10 selected ahead of M-03 (8), M-02 (7.5), M-09 (6); M-04 initially held by M-01. Four PRs initially (#2305, #2304, #2298, #2288), inspected changed paths with no overlap; #2305 merged subsequently. Existing PROTECT G-034 remains open, ad diagnosis not measured; do not change ads. This is bounded research under the established program, not new expansion authorization.

## Shared capability and boundaries
| Asset | Existing capability | Reuse boundary |
|---|---|---|
| lib/vessel-passage-intelligence.cjs | Descriptive observed reference brackets; split on >180 s gap and >40-knot implied chord | Evidence-quality layer, not confirmed crossings or ETA. |
| lib/river-passage.js; lib/seaway-passage.js | Directional empirical quantiles, approximate channel chainage, interpolated crossings, split-conformal evaluation, raw minimum eight samples | Reuse existing model, not a new engine; preserve published calibration bar and tighter local freshness; interpolated crossings are not independent labels. |
| lib/soo-locks-next.js; lib/duluth-canal.js; scripts/benchmark-great-lakes-passage.cjs | Local candidate functions and offline paired replay with constant-speed comparator | Reuse issue-time/outcome scoring; lock approach, lockage and canal axis are distinct targets. |
| public/assets/mackinac-ship-window.js | Two source-matched fixes, narrow local span geometry, four-minute freshness | Proving case below; preserve source gating and geometry. |
| docs/SAGINAW_RIVER_CARTO_DESK_2026_12_03.md | Archived tracks, public shore decision, not validated live arrival inference | Separate later proving case; never transfer bridge geometry blindly. |
| lib/ais-movement.js; public/assets/ais-movement.js; data/ship-watch-ais-display-policy.json | Shared observed-position and authorization references | Preserve source attribution, report age, approved sources and revocation; no expansion of rights. |

Proposed shared output contract (research, not implemented): locationId and eventTargetId/type; observed source and report time, issue time; local geometry/version and rights/evidence gate; observation-only / supported-window / abstain; UTC start/mid/end only for a supported window; model/version, direction, horizon, reason and evidence class; independently verified public viewpoint. Keep local policy separate from common output shape. No inferred berth occupancy, loading, lock completion, empty-water claim or navigation advice.

## Executed proving case
Exact fetched JS Mackinac engine executed on tests/fixtures/mackinac-noaa-passages.json, NOAA historical AIS subset dated 2025-08-15 (https://noaaocm.blob.core.windows.net/ais/csv2/csv2025/ais-2025-08-15.csv.zst). Issue = current observation + 60s; only prior/current input, later before/after used for scoring. No upstream download, new source rights or live probe.

| Direction | Window minutes | Bracket minutes | Contains bracket | Inputs precede crossing | Stale abstains | Mismatched source abstains |
|---|---:|---:|---|---|---|---|
| Westbound | 11.5717 | 1.1667 | yes | yes | yes | yes |
| Eastbound | 14 | 1.15 | yes | yes | yes | yes |

2/2 for each of the four conditions. Existing selected historical fixtures, not novel holdout, representative accuracy, calibration, prospective validation or production evidence. Reproduce using node --test tests/mackinac-ship-window.test.js (full Node suite not run locally in this session; direct isolated execution of exact fetched module).

Five additional compatibility checks passed: generalized river engine matches legacy Seaway geometry/viewpoint chainage; equal synthetic Iroquois windows with eight samples; abstain on no samples; abstain after viewpoint; descriptive track breaks on four-minute gap. Synthetic checks are not field accuracy. Existing Cuyahoga study (docs/GREAT_LAKES_PASSAGE_INTELLIGENCE_20261124.md) reported 1002 fixes, seven qualified reference intervals and nine low-displacement episodes; no validated crossings. Do not conflate these with Mackinac.

## Value function
Executed exact assess and planProgram functions against pinned portfolio, network registry, hub, rules, research, history and execution. Filesystem-existence callback stubbed because full checkout unavailable; no independent filesystem reconciliation, prior pinned full CI green. No errors from logic under that adapter; advisory-only CLI context, open PRs and growth scope manually checked. 17 geographic locations, 10 integrated waterways, 44 candidates; 12 potential arrival transfer targets, 15 regional-coverage targets, seven missing hub entries. Geographic 8.50/20; integration 2.94/5; known 11.44/25, zero comparable delta; remaining 75 unknown, overall not certified. Commercial NOT MEASURED. Do not award prediction/shared/visitor points from this audit.

## Next action
M-01 research deliverable is reuse map plus executed historical proving case, not a production refactor. After reviewed completion, M-04 can start with Mackinac only: preregister distinct prospective outcomes and direction/lead strata; initial minimum 30 independently matched events (not statistical guarantee), record all opportunities, abstentions and unresolved outcomes; measure false positives only with independently labeled negatives, compare same-distance constant-speed baseline using bracket error bounds and window coverage/width. Freeze model/version and geometry before acquisition; verify rights and local reception first. Saginaw remains separate. No new polling, provider, dependency, route or job. M-08 and M-10 remain blocked on M-04; M-07 requires qualified port; M-06 remains blocked on #2288. M-03 outranks M-04 numerically when M-05 unavailable; re-evaluate growth eligibility at next session rather than automatically executing M-04.

Continuity defect: post-merge review of #2303 identified self-referential exact-head checkpoint mismatch (https://github.com/izworskic/chrisizworski-com/pull/2303#discussion_r4913359385). An unfinished checkpoint committed to the same PR advances its head. Do not relax equality silently; verify ancestry and reconcile intervening diff, or store current head receipt outside the identified commit. Separate scoped repair required; no change to planner or governance here. Completed checkpoint may identify the actual evidence commit, with subsequent ledger-only commits explicitly reconciled in the owning PR. No merge authorization assumed.
