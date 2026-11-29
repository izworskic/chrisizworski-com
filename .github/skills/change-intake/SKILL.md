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
| Preferred review provider is unavailable | Continue bounded development, PR creation and CI. Select and document an eligible review path before merge. See section 3. |
| `main` is red | Fix `main` first in its own PR (AGENTS.md 1b). Exempt from the caps. |
| Production is broken | Follow incident-rollback. Its fix or revert PR is exempt from the caps. |

## 3. Provider-neutral review gate (owner decision 2026-11-29)

Codex independent review is preferred, not mandatory. A quota error, outage, or three hours without a review response triggers fallback selection, not a freeze on development. Continue the one-PR-per-tool and five-open-agent-PR limits. Do not treat an unavailable review as a passed review.

- Routine, bounded, low-risk changes: preferred independent review; when unavailable, an accountable structured review by GPT-6.2 or another capable reviewer is acceptable with owner authorization. A reviewer that authored the code must label the review SAME-AGENT, not independent.
- High-risk changes: independent reviewer in a separate agent session or qualified human is mandatory. Examples: authentication, secrets, access control, sensitive data, destructive migrations, persistent user data integrity, safety-critical decisions, consequential architecture or source/scientific model changes. If no independent reviewer is available, continue preparation and CI but hold the merge. Do not lower risk to bypass this gate.
- Exact-head receipt: reviewer and independence status, PR and SHA, risk classification and rationale, inspected complete diff, assumptions and failure cases, security/privacy/source/SEO/ads impact as applicable, tests and actual evidence, findings with resolution and limitations. Re-review after code changes. A test passing is not itself a review.
- All existing full CI, browser, data/source, creator identity, ads, cost and production verification requirements remain. No automatic merge or direct main push. Explicit owner authorization remains mandatory.

When a receipt is missing, report review NOT VERIFIED and keep the PR open. When a provider fails, record the actual failure and choose an eligible alternative; never relabel a same-agent review as independent.

## 4. Shape of a change

- One tool, one purpose, one PR. Related fixes for the same tool go into that PR.
- Push once per review round. Each push builds a preview and can reset review.
- Research-only work stays Markdown under `docs/` so it skips the Vercel build. Scripts, data and tests go in a separate PR only when implementation was requested.

## 5. Limits

Owner-confirmed defaults (2026-11-25):

- Open PRs per tool: 1.
- Open agent PRs across the repository: 5.
- Review response fallback window: 3 hours (not a development freeze).

## Output

The first line of every PR body: `Intake: checked N open PRs; overlaps: none`, or the overlapping numbers and what you did about each.

## Boundaries

This skill never closes, merges or force-pushes someone else's PR; it asks. AGENTS.md, Experience OS, owning-repository rules and the full gate still apply to the change itself. Do not auto-merge.

## Historical context

The November 25, 2026 provider-specific freeze was superseded by the owner on November 29. Overlap limits remain. Historical review availability is not evidence of current status.

## Sources

GitHub Agentic Workflows (github/gh-aw, MIT) rate-limiting controls: concurrency groups, per-user run caps and a daily AI credit ceiling. Reference only: none of them caps open PRs, and they govern only agents run as gh-aw workflows.
