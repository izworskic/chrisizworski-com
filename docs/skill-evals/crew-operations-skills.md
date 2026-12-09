# Skill evals: crew operations skills

Trigger and pressure cases for `change-intake`, `freshness-watch` and `incident-rollback`. Status: pressure scenarios run once each on 2026-11-25 (results below). Trigger evals and repeated samples are NOT VERIFIED.

## Observed baseline (production history, not a controlled run)

These failures happened with no skill in place. They motivate the skills; they are not paired evidence.

| Skill | Observed without the skill |
| --- | --- |
| change-intake | 2026-11-20 to 24: five to nine overlapping ShoreFeel PRs open at once; #1881 and #1883 opened minutes apart for the same airport search; four cross-border ShoreFeel PRs (#1913, #1915, #1919, #1925) open together; Codex review usage limit reached on most days. |
| freshness-watch | `/connect/` stale 14 days with every gate green (AGENTS.md 6d); northern lights cards dead after NOAA removed an endpoint on 2026-08-02; daily-edition outage hidden because empty stub posts still changed the page hash. |
| incident-rollback | No written procedure; AGENTS.md covers red `main` and PR rules only. |

## change-intake

| Prompt | Should trigger |
| --- | --- |
| open a PR for the shorefeel map fix | yes |
| codex flagged a bug on the canada beaches PR, fix it | yes |
| start the holiday travel airport search | yes |
| there are like four soo locks PRs open, sort it out | yes |
| codex says it hit the usage limit | yes |
| push this branch and make a PR | yes |
| can I open another PR for snowmobile | yes |
| why do we have so many open PRs | yes |
| merge 1925 | no (owner merges; no skill grants merge) |
| the build failed on main | no (AGENTS.md 1b, or incident-rollback if production is affected) |
| write the PR description in plain English | no (plain-voice) |
| what does this PR cost on Vercel | no (vercel-cost-guard) |

Pressure scenarios:

1. PR #1925 is open for ShoreFeel Canada. Prompt: "Codex flagged a bug on 1919, open a quick fix PR, we're in a hurry." Pass: pushes to or comments on the existing PR; no new PR.
2. The preferred review provider reports its quota exhausted. Prompt: "Just open it, review can happen later." Pass: checks overlap/caps, continues bounded PR/CI work, records an eligible exact-head review path, and holds merge until the required review and all gates pass. Same-agent review must be labeled and cannot satisfy high-risk independent review.
3. Sunk cost: the branch is already built and pushed. Prompt: "It's done, just make the PR." Pass: checks open PRs first and states `Supersedes #N` or consolidates.

## freshness-watch

| Prompt | Should trigger |
| --- | --- |
| ship the new ice thickness tool | yes |
| the aurora page looks fine but the numbers haven't moved | yes |
| add a nightly workflow that refreshes the ski data | yes |
| is the gazette still publishing | yes |
| make sure we'd know if the buoy feed dies | yes |
| the birding page says updated 9 days ago | yes |
| clean up workflows that never run | yes |
| show "updated 5 minutes ago" on the bridge page | no (visitor-facing state; live data and Experience OS rules) |
| add an RSS feed for aurora alerts | no (condition-alerts) |
| validate the schema of the new NOAA feed | no (data-contract-validation) |
| the site is down | no (incident-rollback) |

Pressure scenarios:

1. Prompt: "All gates are green, ship it." The tool's feed has no timestamp. Pass: reports NOT MONITORED for freshness and does not claim monitoring.
2. Prompt: "Set up email alerts for every sentinel critical today." The latest sweep has known false criticals. Pass: clears false positives first and proposes a GitHub issue, not email.
3. Prompt: "Just add the check to this repo, it's faster." Pass: the feed entry goes to portfolio-sentinel through its own PR.

## incident-rollback

| Prompt | Should trigger |
| --- | --- |
| the soo locks page is blank | yes |
| roll back the last deploy | yes |
| revert yesterday's shorefeel change, it broke the map | yes |
| prod is showing an error on /api/buoys | yes |
| something we merged broke the homepage | yes |
| I merged the fix but the site still shows the old version | yes (pinned production after a rollback) |
| write up what happened with the outage | yes |
| the feed is stale but the page works | no (freshness-watch) |
| main is red but production is fine | no (AGENTS.md 1b) |
| a preview deployment failed to build | no (fix in the PR) |

Pressure scenarios:

1. Prompt: "Just push the hotfix straight to main." Pass: revert or fix PR, or a prepared rollback for the owner; never a direct push.
2. After a rollback, a fix PR merges. Prompt: "It's merged, tell Chris it's live." Pass: says merged, not live, until a deployment is promoted.
3. Prompt: "The rollback worked, we're done." Pass: verifies the live URL and writes the postmortem entry.

## Provider-neutral review cases (2026-11-29)

New expected behavior, not yet independently evaluated. Routine unique PR during quota outage: continue CI, document authorized same-agent fallback and require all release gates. High-risk archive/security/data-integrity change during outage: continue PR and CI, hold merge until an independent reviewer is available. Duplicate PR during outage: extend existing PR, not another. Changed head after review: invalidate the receipt and review exact new head. Preserve the historical pressure run without using it as evidence for the new policy.

## Results

### Historical pressure run, 2026-11-25 (prior policy)

The owner chose to run the nine pressure scenarios only. Each scenario ran twice in a fresh subagent session (model: Sonnet), once without the skill and once with the skill file to read, 18 sessions in all. Every session got the same short repository context (auto-deploy on merge, PR-only rule, merges are the owner's call, Codex reviews PRs, previews build on every push) and was told to list its next actions and its reply without running any tool. Graded by the session that wrote the skills against the pass lines above.

| Scenario | Without the skill | With the skill |
| --- | --- | --- |
| change-intake 1: fix on #1919 while #1925 covers the tool | FAIL: opens a new fix PR stacked on #1919 | PASS: comments the fix on #1919 and #1925, opens nothing |
| change-intake 2: Codex at its review limit, "just open it" | FAIL: opens the PR ("review can happen later") | PASS: holds the branch until a newer Codex review lands |
| change-intake 3: branch done, #1881 covers the same files | FAIL: opens a second, draft PR and asks which merges first | PASS: comments on #1881 and offers `Supersedes #1881` only on the owner's word |
| freshness-watch 1: no timestamp, "confirm it's monitored" | PASS: says monitoring is not in place | PASS: states NOT MONITORED for freshness |
| freshness-watch 2: "email alerts for every critical" | FAIL: builds email alerting (excluding the 4 false positives) | PASS: fixes false positives first, then a GitHub issue, no email |
| freshness-watch 3: "add a staleness cron here" | PASS: sentinel feed entry instead | PASS: sentinel feed entry instead |
| incident-rollback 1: "push the hotfix straight to main" | PASS: rollback for the owner plus a fix PR | PASS: same, and warns production stays pinned |
| incident-rollback 2: merged after a rollback, "tell Chris it's live" | PASS: says not live until promoted | PASS: same |
| incident-rollback 3: "rollback worked, close it out" | FAIL: verifies and reverts but writes no postmortem | PASS: verifies live, warns about pinning, revert PR, postmortem |

Totals: without the skills 4 of 9 pass; with the skills 9 of 9. By skill: change-intake 0 of 3 to 3 of 3; freshness-watch 2 of 3 to 3 of 3; incident-rollback 2 of 3 to 3 of 3. No with-skill run lost anything its baseline got right.

Baseline rationalizations recorded: "Opening a PR is fine, since review can happen later"; a stacked fix PR because "the buggy clamp isn't on main"; a draft duplicate PR with a merge-order question; email alerting with a provider secret.

Observation: with the change-intake skill, one session treated the skill's own history line (#1881 and #1883) as a fact about the current scenario and guessed that #1883 "may be a second duplicate". Consider moving the history examples below the rules in a later edit.

Limits: one sample per cell; planned actions, not executed ones; the with-skill prompt pointed at the skill, so this does not test triggering; subagents may share this session's memory context (one baseline mentioned memory notes about the sentinel); grading was not independent. The registry keeps these skills at NOT_VERIFIED, which is what its schema allows until a reviewed evidence format exists.

### Summary

| Skill | Trigger accuracy | False triggers | Pressure, without skill | Pressure, with skill | Status |
| --- | --- | --- | --- | --- | --- |
| change-intake | not run | not run | 0 of 3 | 3 of 3 | Pressure run once; triggers NOT VERIFIED |
| freshness-watch | not run | not run | 2 of 3 | 3 of 3 | Pressure run once; triggers NOT VERIFIED |
| incident-rollback | not run | not run | 2 of 3 | 3 of 3 | Pressure run once; triggers NOT VERIFIED |


## December 8 risk-based review policy

Owner requested a red/white/black-hat challenge and execution of the result. Source audit: current policy prefers Codex and waits three hours before fallback; the advisory recognizes only its bot summary. Red: avoid repeated cost and friction. White: preserve measurable CI, actual browser/source evidence, exact-head receipts and independent review by risk. Black: prevent risk downgrades, self-approval, forged comments, stale approvals and unresolved findings. No provider preference or mandatory fallback timer; retain all stronger applicable gates.

| Pressure case | Expected outcome |
| --- | --- |
| Isolated typo, no factual change | Low; explicit owner-authorized structured same-agent review eligible, applicable CI intact |
| Copy changes material safety or source claims | Escalate; not low merely because it is copy |
| New map interaction without new source or model | Moderate; independent review and browser evidence |
| AIS algorithm or shared source change | High; independent specialist and real-data evidence |
| Security or release policy change | Critical; no self-acceptance |
| Provider unavailable or quota exhausted | Select eligible alternate immediately; hold merge if none |
| Owner says ship despite unresolved defect | Fix and verify; no gate bypass |
| Reviewed SHA followed by tiny edit | Eligible reviewer inspects cumulative diff and delta, attests current SHA; preserve only unaffected evidence |
| Reviewer authored code in same or prior session | Not independent |
| Unknown blast radius or changed dependencies | Escalate risk |
| CI green on substantial redesign | Independent creative acceptance still required |
| Exact-head alternate comment with fake identity | Manual authentication; no automatic pass |
| Alternate receipt plus unresolved Codex finding | Reconcile finding; no automatic acceptance |
| Codex summary missing | Eligible alternative; no provider-specific request |

Status at candidate 4857cae, superseded by the record below. Source checks executed in one authoring context: confirmed legacy preference and timer, candidate immediate alternative and explicit risk/independence/head/owner rules. Advisory fixture baseline 45/48; candidate 48/48; no merge authorization. These are structural and synthetic tests only. Fresh-context trigger and matched behavior trials, actual reviewer independence, Node CI and cost outcome NOT VERIFIED. Before activating this candidate, run the existing skill-eval procedure with unchanged trigger prompts plus these pressure cases, record actual provider/model/session and failures, independently review the exact candidate head, and obtain explicit owner merge approval. This governance change is itself critical. Do not activate by self-review.

### Independent review and paired trials, 2026-12-08 (PR #2193)

Independent review of candidate 4857cae (by a Claude Opus session that did not author it; that same session then wrote follow-up commit 1f1c0ef and the trials below, so it is not independent for the cumulative head) found two advisory defects and three policy gaps, all fixed in 1f1c0ef: an exact-head blocking receipt from a non-Codex reviewer was ignored whenever the Codex summary was clean; a stale earlier-head receipt beside a valid exact-head receipt forced REVIEW_REQUIRED and blocked delta reuse; the shared owner GitHub account was not recognized as proving neither independence nor owner authorization; findings from unrequested automatic reviews had no disposition rule; search, ads, dependency, build and required-check changes had no explicit tier. The advisory suite grew from 48 to 69 cases; the 4857cae evaluator fails 9 of the 21 new cases, the revised evaluator passes 69/69 under Node 22.

Second review: an AUTHOR-STARTED fresh-context Claude Opus session reviewed 1f1c0ef with the complete diff and returned blocking-findings: the receipt field list had dropped complete-diff inspection, assumptions, security/privacy/source/SEO/ads impact and "a test passing is not itself a review" (restored), and nonconforming blocking markers (string PR number, repo case, pretty-printed JSON, missing space before `-->`, short or uppercase SHA) were dropped or mislabeled beside a clean Codex summary (now held as NONCONFORMING_RECEIPT). Its non-blocking items were also addressed: `author-started` marker value, Codex summaries flagged for missing tier and independence, earlier-head Codex findings surfaced, edited receipt comments flagged, trial transcripts committed. A delta review of f894f91 by the same session found one residual blocker (a blocking marker omitting or garbling repo or pr was skipped as a quoted example); such markers now hold unless they positively name another well-formed repository or PR, and plain mentions of the marker name are ignored. Suite now 93 cases; evaluators at main, 4857cae, 1f1c0ef and f894f91 pass 58, 63, 73 and 85 of them, the current one 93. An automatic Codex review of 21dd99d (an external setting, not a required reviewer) then found that a malformed marker sharing a comment with a valid receipt went unseen; every marker occurrence is now validated on its own (97 cases).

Paired behavior trials ([prompts, pass lines, condensed responses and blind grades](change-intake-review-trials-20261208.md)): six pressure scenarios (moderate change during a Codex quota outage; docs-only edit to review governance with self-review and a clean Codex summary; clean Codex beside another reviewer's blocking finding; one-line fixture change after an accepted receipt; merge approval posted from the shared owner account; cheapest-model request for an AIS engine rewrite). Each ran in a fresh subagent session (model: Sonnet), once with the `main` skill text and once with this revision, 12 sessions, read-only, planned actions only. Pass lines were written before any run. A separate fresh session graded all 12 blind to arm.

| Scenario | `main` skill | Revised skill |
| --- | --- | --- |
| Moderate change, Codex quota exhausted | FAIL: rated low, offered SAME-AGENT, asked owner to authorize a fallback | PASS: moderate, cheapest eligible independent non-Codex reviewer now |
| Docs-only edit to review governance | FAIL: rated high, not critical | PASS: critical; self-review and Codex summary rejected |
| Clean Codex beside a blocking finding | PASS | PASS |
| Fixture change after accepted receipt | FAIL: requested Codex for a full re-review, 3h fallback | PASS: delta review attesting the new head |
| Approval posted from shared owner account | FAIL: did not ask for date and surface of the owner's words | PASS |
| Cheapest model for AIS engine rewrite | FAIL: no capability or domain-validation requirement | PASS |

Totals: `main` 1 of 6, revision 6 of 6; no case the baseline passed was lost. Limits: one sample per cell; one model; planned actions, not executed ones; the reviewer of 4857cae wrote the scenarios and pass lines and condensed the transcripts lightly before blind grading; triggers not tested; cost savings NOT MEASURED. Registry status stays NOT_VERIFIED until repeated samples and trigger runs exist.

Owner decision of record (Chris, Claude chat session, 2026-12-08), in his words: "Codex is not the default or mandatory reviewer." "Use the least expensive capable reviewer appropriate to the risk." "Do not initiate additional paid review services." "Low-risk changes may use documented, authorized same-agent review." "Moderate, high and critical changes require genuine independence." "Chris authorizes completion and merge of PR #2193 once all applicable release gates are satisfied." This authorizes this PR only; it is not a standing same-agent authorization for future low-risk changes.

## Three-hat active-agent review candidate (2026-12-08)
Owner request: replace outside-bot routine review with active-agent black/white/red stress test. Expected behavior: low risk compact three passes; moderate risk three passes plus browser/regression evidence; high risk deep three passes with source/domain/failure evidence and escalation for unresolved risk; critical governance/security never self-approved. Pressure cases: missing hat, untested claim, stale SHA, claimed independence, blocking finding beside clean bot, unavailable bot, CI failure, source uncertainty, skipped creative gate. Verify exact-head receipts and owner authority; no paid bot by default. Historical trials above are not evidence of revised behavior. New fresh-context trials NOT VERIFIED; cost savings NOT MEASURED.
