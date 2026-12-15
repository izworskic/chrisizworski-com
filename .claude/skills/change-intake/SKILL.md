---
name: change-intake
description: "Use when starting or opening a PR, resolving overlapping changes, or a review provider is unavailable. Preserve one PR per tool and choose a risk-appropriate review path without blocking development on one provider."
---

# Change intake: one open change per tool

Run this skill before any other work on a change. Check the current open PRs and review status. Every push to a PR also builds a Vercel preview unless the change is Markdown only.

## 1. Look before you start

1. Name the tool: its folder or route, and its id in `benchmarks/tool-network-registry.json` if it has one.
2. List open PRs and the files each one changes. Agent sessions often cannot use GitHub GraphQL; the REST form works:

   ```
   gh api "repos/izworskic/chrisizworski-com/pulls?state=open&per_page=100" -q '.[] | [.number, .head.ref, .title] | @tsv'
   gh api "repos/izworskic/chrisizworski-com/pulls/NUMBER/files?per_page=100" -q '.[].filename'
   ```

3. An open PR overlaps yours when it changes a file in the same tool folder, the same engine, data file or test, or names the same tool in its title.

## 2. Decide

| Situation | Action |
| --- | --- |
| An open PR already covers this tool | Push to that branch if your session owns it; otherwise comment the proposal on it. Do not open a second PR. |
| Your change replaces an open PR | Write `Supersedes #N` in the new PR body and ask in the same body for #N to be closed. Never leave both open without that line. |
| The repository is at the open agent PR cap | Do not open another. Extend, consolidate or report instead. |
| A review provider is unavailable or too costly | Continue bounded development, PR creation and CI. Immediately select and document an eligible review path before merge. See section 3. |
| `main` is red | Fix `main` first in its own PR (AGENTS.md 1b). Exempt from the caps. |
| Production is broken | Follow incident-rollback. Its fix or revert PR is exempt from the caps. |

## 3. Provider-neutral review gate (owner decisions 2026-11-29 and 2026-12-08)

The owner directs the active agent (ChatGPT, Codex, Claude, Gemini or equivalent) to perform a structured three-hat stress test itself by default. No outside bot, paid review request, review timer or separate model is required for ordinary engineering review. This is a same-agent review, never independent. Do not spend additional credits without explicit owner authorization. A qualified separate reviewer is an escalation, not a routine gate.

Classify the complete cumulative diff at intake and release using the highest applicable risk. Unknown consequence escalates; do not downgrade for speed, cost or file count.
- Low: bounded reversible repair without changed primary answers, sources, permissions or protected surfaces. Compact three-hat review and applicable deterministic checks.
- Moderate: meaningful interaction, product behavior or single-page protected changes. Three-hat review plus applicable browser, regression and acceptance evidence.
- High: shared engines, architecture, source contracts, scientific/geographic models, predictions, dependencies, build/runtime config, sitewide protected surfaces or persistent-data integrity. Deep three-hat review, actual source/domain evidence, adversarial failure and rollback tests; escalate to qualified human or independent specialist when the active agent cannot substantiate domain competence, evidence or material residual risk. Do not infer source rights or safety from a test pass.
- Critical: authentication, secrets, access control, sensitive data, destructive migrations, safety-critical decisions, required CI checks and release/review governance. Three-hat review is mandatory; independent review is also required except under the standing Visual Discovery policy below. Require genuine independent qualified review under the existing stronger gate; a qualified human or a separate qualified agent is eligible, no particular bot or paid provider is required. Hold merge, not development. Owner decision 2026-12-13: independent review is required only for authentication, secrets, access control, sensitive data and destructive migrations; for every other critical change the SAME-AGENT three-hat note in the PR is the review, never labeled independent. Exact-head receipt paperwork is not a merge gate; the green CI run on the PR head is the receipt (AGENTS.md section 0b).

**Standing Visual Discovery review policy (owner decision 2026-12-09):** For the Visual Discovery capability only, including its initial adoption and this narrowly scoped review-policy amendment, a substantive in-session review with distinct white, red and black hats plus a documented adversarial governance stress test satisfies the critical-governance review requirement without an outside reviewer. Record the full exact-head receipt as SAME-AGENT, including the governance attack scenarios, evidence, findings, resolutions and limitations. The owner, not the reviewing agent, authorizes this exception and release. This does not apply to unrelated critical changes, authentication, secrets, access control, sensitive data, destructive migrations, safety-critical decisions, required CI changes that weaken a gate, or any broader review-policy change. Escalate unresolved material risks, insufficient evidence or competence, and stricter owning-repo requirements. All applicable CI, rendered acceptance, source/rights, creative, security, privacy, SEO, ads, owner authorization and production gates remain unchanged. Do not relabel review as independent, lower risk to obtain eligibility, bypass a mandatory validator, or treat this policy as automatic release approval.

**Three-hat stress test (three-hat-v1):** inspect the complete cumulative diff, governing instructions, contracts and actual evidence at the pinned head. Perform distinct passes in order and record substantive findings, not three labels on a single impression.
1. White hat (verification): compare requirements against implementation; inspect data provenance, correctness, tests, UI and protected contracts as applicable. Distinguish observed facts, assumptions and untested claims.
2. Black hat (adversarial): actively seek defects, edge cases, misuse, stale/missing data, privacy/security issues, regressions, misleading output and failure/recovery paths. Attempt the highest-value falsification with real or deterministic evidence; never attack live systems without authorization.
3. Red hat (user and operational impact): challenge usability, trust, accessibility, maintenance burden, cost, release/rollback friction and disproportionate process; test the affected visitor journey when applicable. Record material residual concerns.
Resolve findings with evidence. A blocking finding or missing required evidence prevents merge; rerun affected checks and review the final head. Use a compact pass for low risk, deeper targeted tests for moderate/high; do not launch multiple paid reviews, duplicate CI, or create another workflow just to simulate perspectives.

Record reviewer identity, model/session and whether the reviewer authored or directed the change. Same-agent review remains SAME-AGENT even when the three passes are distinct. Independent review, when required, must be qualified and must not have authored or substantially directed implementation. An author-started fresh-context review counts only when it gets the complete unfiltered diff and governing documents, neutral prompt and no author reasoning; label AUTHOR-STARTED. The shared owner GitHub account proves neither reviewer independence nor owner authorization. Preserve independent Experience OS creative/editorial acceptance and actual domain/source validation; Experience OS and AIS OS engineering acceptance use this risk policy. Stricter independently owned repository gates still prevail until separately reconciled. Owner merge authorization is separate from review.

Exact-head receipt: record PR, repository, full SHA, risk and rationale, reviewer identity, provider/model/session or human role, independence, inspected complete diff, assumptions and failure cases, security/privacy/source/SEO/ads impact as applicable, tests and actual evidence, findings and resolution, and limitations. A test passing is not itself a review. Reconcile every new head. A delta review may carry forward explicitly identified unchanged evidence from a prior accepted head only after an eligible reviewer examines the cumulative diff, the intervening changes and dependency/contract effects and attests to the current head. Changed risk, material behavior or invalidated evidence requires renewed relevant review and tests; never accept a stale receipt automatically. Fix blocking findings and verify the fix. Findings from any reviewer, including an unrequested automatic review, must be fixed or explicitly dispositioned with evidence; one reviewer's clean result never cancels another's finding.

For the read-only execution advisory, post the receipt as a PR conversation comment with this marker: `<!-- engineering-review:v1 {"repo":"owner/repo","pr":42,"head":"40-character SHA","risk":"moderate","independence":"independent","verdict":"no-blocking-findings"} -->`. Use `"verdict":"blocking-findings"` when findings remain. For new same-agent receipts add `"method":"three-hat-v1"` and include separate white, black and red findings, evidence, resolutions and limitations in the substantive receipt; the method field alone proves nothing. `independence` is one of `independent`, `author-started` or `same-agent`; `pr` is a number and `head` the full lowercase SHA. A marker in an HTML comment on this PR that does not conform (missing or malformed repo, pr or head, or unparseable) holds the advisory until corrected; plain mentions of the marker name are ignored. Include the substantive receipt in the comment or a linked evidence record. Several reviewers may each post one. The marker only locates candidates; declared risk and independence are self-reported, and the release operator must authenticate the reviewer, provenance, scope, findings, independence, owner authorization and exact head, and check the comment's edit history. It is not approval and cannot override unresolved findings from any reviewer.

Automatic reviews configured outside this repository, such as Codex automatic PR review, are external settings. This policy neither requires nor disables them; turning them off to save credits is the owner's choice in that provider's settings.

All existing mandatory CI, browser, data/source, creator identity, ads, cost, privacy and production verification requirements remain. Preserve overlap and PR caps. No automatic merge or direct main push. Explicit owner merge authorization remains mandatory. Track review attempts, repeated rounds, time to eligible review, confirmed defects and escaped regressions in existing private working records when available; never invent savings or commit private usage/cost figures. No new paid service, scheduled job or dashboard.

When a receipt is missing or insufficient, report review NOT VERIFIED and keep the PR open. Complete the missing three-hat evidence yourself where eligible; escalate only for critical cases outside the standing Visual Discovery policy, unresolved high-risk cases or stricter gates. Never relabel a same-agent review as independent.

## 4. Shape of a change

- One tool, one purpose, one PR. Related fixes for the same tool go into that PR.
- Push once per review round. Each push builds a preview and can reset review.
- Research-only work stays Markdown under `docs/` so it skips the Vercel build. Scripts, data and tests go in a separate PR only when implementation was requested.

## 5. Limits

Owner-confirmed defaults (2026-11-25; review selection revised by the owner 2026-12-08):

- Open PRs per tool: 1.
- Open agent PRs across the repository: 5.
- Review selection: active-agent three-hat default, risk-based escalation, no mandatory outside bot or fallback timer.

## Output

The first line of every PR body: `Intake: checked N open PRs; overlaps: none`, or the overlapping numbers and what you did about each.

## Boundaries

This skill never closes, merges or force-pushes someone else's PR; it asks. AGENTS.md, Experience OS, owning-repository rules and the full gate still apply to the change itself. Do not auto-merge.

## Historical context

The November 25, 2026 provider-specific freeze was superseded by the owner on November 29. The December 8, 2026 revision (PR #2193) removed provider preference and the fallback timer. Overlap limits remain. Historical review availability is not evidence of current status.

## Sources

GitHub Agentic Workflows (github/gh-aw, MIT) rate-limiting controls: concurrency groups, per-user run caps and a daily AI credit ceiling. Reference only: none of them caps open PRs, and they govern only agents run as gh-aw workflows.

**Experience OS creative acceptance:** Active-agent white/black/red three-hat review is the default for eligible low/moderate/high creative risk; independent escalation for critical risk, unresolved material uncertainty, insufficient evidence/competence or stricter owning-repo requirements. Separate creative and engineering judgments may share the agent and evidence. Same-agent first-screen assessment is not blind. Keep applicable EVS/vetoes, real browser/source evidence, exact-head receipts, CI and owner merge authorization; critical governance cannot approve itself; the owner-authorized Visual Discovery review policy above changes reviewer eligibility only.
