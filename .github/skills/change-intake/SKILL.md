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

Select review effort by risk and demonstrated capability, not provider preference. Codex is not the default, a required vendor, or a fallback timer. Use the least expensive eligible reviewer available at intake or review time; do not spend extra credits or invoke a premium specialist without a documented need and owner authorization for additional spend. Never lower reviewer capability below the tier to save cost. A quota error, outage or delay triggers immediate alternate selection. Continue bounded development and CI; never treat an unavailable review as a passed review.

- Low: bounded, reversible change with unchanged primary answer, sources, engine, permissions, protected search/identity surfaces, ads, data contracts and release controls. Examples: a typo or isolated nonfunctional style fix. Full applicable deterministic checks plus a structured exact-head same-agent review are eligible only under explicit owner authorization (a reviewed owner-approved standing rule or PR-specific authorization). Label SAME-AGENT; never independent. Without that authorization, use an independent reviewer. An existing stricter owning-repository or OS gate prevails.
- Moderate: meaningful product behavior or interface change without high-risk effects, including a new interaction or ordinary tool enhancement, visible factual or safety copy, a single page's title, description, canonical or schema, and ad placement on one page. Require an independent capable agent in a separate review session or qualified human, plus applicable browser and acceptance evidence. No provider-specific default.
- High: consequential architecture, shared engines or templates, new or changed source contracts, scientific or geographic models, predictions, routes, dependencies, build or runtime configuration, sitewide search, identity or ad code, or material persistent-data integrity. Require a genuinely independent technically qualified reviewer and relevant source/domain validation.
- Critical: authentication, secrets, access control, sensitive data, destructive migrations, safety-critical decisions, required CI checks, and changes to release or review governance itself. Require rigorous independent review and relevant security, safety or governance evidence. Never substitute self-review. If an eligible reviewer is unavailable, hold merge, not development.

Classify the complete cumulative diff at intake and again at release, using the highest applicable risk. Unknown scope or consequence escalates; file count, a docs-only label, an owner request for speed, and a low-cost reviewer do not lower risk. Preserve independent Experience OS creative acceptance and separate engineering acceptance when required.

Independence: reviewers must not have authored or substantially directed the implementation; a separate perspective in the builder's session is not independence. A fresh-context agent started by the author counts only when it receives the complete unfiltered diff and governing documents, a neutral prompt with no expected verdict, and no access to the author's reasoning; record its full findings and label it AUTHOR-STARTED (`"independence":"author-started"` in the marker). Agents commit and comment through the owner's GitHub account, so that account proves neither reviewer independence nor owner authorization. Record the reviewer's provider, model and session, and record owner authorization as the owner's own words with date and surface.

Exact-head receipt: record PR, repository, full SHA, risk and rationale, reviewer identity, provider/model/session or human role, independence, inspected complete diff, assumptions and failure cases, security/privacy/source/SEO/ads impact as applicable, tests and actual evidence, findings and resolution, and limitations. A test passing is not itself a review. Reconcile every new head. A delta review may carry forward explicitly identified unchanged evidence from a prior accepted head only after an eligible reviewer examines the cumulative diff, the intervening changes and dependency/contract effects and attests to the current head. Changed risk, material behavior or invalidated evidence requires renewed relevant review and tests; never accept a stale receipt automatically. Fix blocking findings and verify the fix. Findings from any reviewer, including an unrequested automatic review, must be fixed or explicitly dispositioned with evidence; one reviewer's clean result never cancels another's finding.

For the read-only execution advisory, post the receipt as a PR conversation comment with this marker: `<!-- engineering-review:v1 {"repo":"owner/repo","pr":42,"head":"40-character SHA","risk":"moderate","independence":"independent","verdict":"no-blocking-findings"} -->`. Use `"verdict":"blocking-findings"` when findings remain. `independence` is one of `independent`, `author-started` or `same-agent`; `pr` is a number and `head` the full lowercase SHA. A marker in an HTML comment on this PR that does not conform (missing or malformed repo, pr or head, or unparseable) holds the advisory until corrected; plain mentions of the marker name are ignored. Include the substantive receipt in the comment or a linked evidence record. Several reviewers may each post one. The marker only locates candidates; declared risk and independence are self-reported, and the release operator must authenticate the reviewer, provenance, scope, findings, independence, owner authorization and exact head, and check the comment's edit history. It is not approval and cannot override unresolved findings from any reviewer.

Automatic reviews configured outside this repository, such as Codex automatic PR review, are external settings. This policy neither requires nor disables them; turning them off to save credits is the owner's choice in that provider's settings.

All existing mandatory CI, browser, data/source, creator identity, ads, cost, privacy and production verification requirements remain. Preserve overlap and PR caps. No automatic merge or direct main push. Explicit owner merge authorization remains mandatory. Track review attempts, repeated rounds, time to eligible review, confirmed defects and escaped regressions in existing private working records when available; never invent savings or commit private usage/cost figures. No new paid service, scheduled job or dashboard.

When a receipt is missing or insufficient, report review NOT VERIFIED and keep the PR open. Select another eligible reviewer immediately if the first is unavailable; never relabel a same-agent review as independent.

## 4. Shape of a change

- One tool, one purpose, one PR. Related fixes for the same tool go into that PR.
- Push once per review round. Each push builds a preview and can reset review.
- Research-only work stays Markdown under `docs/` so it skips the Vercel build. Scripts, data and tests go in a separate PR only when implementation was requested.

## 5. Limits

Owner-confirmed defaults (2026-11-25; review selection revised by the owner 2026-12-08):

- Open PRs per tool: 1.
- Open agent PRs across the repository: 5.
- Review selection: immediate risk-appropriate alternate when unavailable; no mandatory fallback timer.

## Output

The first line of every PR body: `Intake: checked N open PRs; overlaps: none`, or the overlapping numbers and what you did about each.

## Boundaries

This skill never closes, merges or force-pushes someone else's PR; it asks. AGENTS.md, Experience OS, owning-repository rules and the full gate still apply to the change itself. Do not auto-merge.

## Historical context

The November 25, 2026 provider-specific freeze was superseded by the owner on November 29. The December 8, 2026 revision (PR #2193) removed provider preference and the fallback timer. Overlap limits remain. Historical review availability is not evidence of current status.

## Sources

GitHub Agentic Workflows (github/gh-aw, MIT) rate-limiting controls: concurrency groups, per-user run caps and a daily AI credit ceiling. Reference only: none of them caps open PRs, and they govern only agents run as gh-aw workflows.
