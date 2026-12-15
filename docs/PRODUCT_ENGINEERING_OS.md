# Product Engineering OS

**Canonical system inventory:** [Operating System Registry](OS_REGISTRY.md). Use it to resolve system ownership, versions, activation and dependencies; update affected entries with any OS lifecycle change. Prefer consolidation over another general-purpose OS. Existing task routing, authority and release gates remain unchanged.

**Which process runs a given task:** use the *Start here* table at the top of [AGENTS.md](../AGENTS.md). It points each job to the process and documents that run it, and restates no requirement.

One operating manual for the chrisizworski.com product network, shared by every coding agent (ChatGPT/Codex, Claude, Copilot).

Status: ACTIVE v2.0, 2026-11-30, owner-directed. **Part A** sets the goal and decides what to work on. **Part B** keeps the v1.0 engineering rules, gates and the 46-skill catalog in force unchanged, except where Part A says otherwise. When they conflict about *what to do next*, Part A wins. When they conflict about *how to ship safely*, Part B and AGENTS.md win.

# Part A. Growth OS: getting to $300 a day

## The goal

**First reach $20 a day in site ad revenue.** Grow from there toward $30, $50, $100 and $300 a day. Improve the published inventory first. A working tool that earns another useful visit is more valuable than another URL that serves the same decision.

AdSense site revenue per day = AdSense page views per day × weighted site page RPM / 1,000. Use site estimates for planning and identify finalized payments separately. Search visibility, GA4 views, session depth and ad events are diagnostic signals only.

## Milestones

Check two adjacent, complete, mature 28-day windows. At $20/day the first window totals at least $560. Confirm the level when **both** windows meet it. Apply the same rule at each later milestone. Report the gap against the latest average separately from confirmation. A single strong day cannot establish a milestone. Keep measured figures private.

Keep the original milestone references for reporting. They can advance in parallel. Check current network requirements directly before a proposed application.

| ID | Milestone | Evidence |
| --- | --- | --- |
| M0 | Private measurement coverage | Fresh, complete, reconciled search, usage and earnings records |
| M1 | Page one for existing demand | Priority pages at an average position of 10 or better |
| M2 | 100,000 impressions per 28 days | Comparable Search Console Web windows |
| M3 | Premium ad network | Eligibility and actual approval, subject to the visitor and advertising rules |
| M4 | $50/day after $20/day and $30/day | Confirm each level across both windows |
| M5 | $100/day | Same confirmation rule |
| M6 | $300/day and 1,000,000 impressions per 28 days | Track revenue and discovery independently |

## The weekly loop

Every growth session, by any agent, any size:

1. **Measure.** Use authorized private evidence (see Data). Validate collection date, coverage and publication before using it. Read identity protections first. Label gaps NOT MEASURED and continue bounded work on supported evidence.
2. **Pick.** Run `node scripts/growth-next.cjs` for this week’s needs and the next season. Re-rank eligible unclaimed items in [the growth queue](GROWTH_QUEUE.md) using the rule below. Include useful new evidence. The file order is a starting point.
3. **Claim.** Run `change-intake`, then open a draft PR titled `[G-###] short description` before building. The open PR is the lock.
4. **Ship.** The smallest change that moves the item's metric. One page or tool per PR. All Part B gates apply.
5. **Verify live.** After merge, open the changed page on the live site in a real browser and confirm the change is visible and working. A passing static test is not proof (see Guards).
6. **Record.** Capture the verified deployment date and cohort, update the queue and add one direction-only session handoff. Keep unverified delivery pending.
7. **Review.** Check early harm after 7 days. Compare complete 28-day windows before and after launch, excluding launch day. Check persistence through day 56. Separate the visitor outcome per opportunity from site revenue movement. Account for season, rank, coverage, other releases and changes in yield. Fix harm first. Replicate a win only with evidence. Leave unmeasured results pending.

## The eight plays

| Play | Use when | Typical change | Moves |
| --- | --- | --- | --- |
| **PROTECT** | Anything losing traffic or trust: falling pages (`fallers`), 404s, red deploys, broken links, stale feeds, index drops | Fix it and leave a guard | Everything |
| **SEASON** | A current decision or an upcoming demand window within 90 days (Season calendar) | Refresh dates and answers for this season, title and description phrasing for this year, links in from evergreen pages; land 4 to 6 weeks before the peak | Impressions, CTR |
| **CTR** | Many impressions, fewer clicks than its position should earn (`ctrGaps`) | Title, description and first answer; add timeframe words (tonight, this weekend, today) and the alternate name searchers use; respect pinned titles and name rules | CTR |
| **RANK** | Impressions at an average position of about 5 to 20 (`topImpressions`) | Make it the best answer for its main query: answer first, cover the missing sub-questions, fresh data, internal links from strong pages. No new URL | Position, then CTR |
| **DEPTH** | A strong landing page where visitors leave after one page | Situational handoffs to the next owned decision, carrying place and date (`tool-handoffs`) | Pages per visit |
| **RETURN** | A page people need again and again (daily schedules, live conditions) that gives them no reason to come back | Return contract first (`return-visit-design`), then the smallest return feature that fits: saved places that open straight to their spots (`my-spots-offline`), calendar or feed alerts (`condition-alerts`), share links that reopen the same answer (`share-and-embed`). No push notifications. Measure with `return-metrics` | Visits per visitor |
| **YIELD** | A revenue-per-pageview gain is available: network eligibility, layout | Network application (owner step), placement rules (never split tool cards, no ad-intent links), Auto ads policy | RPM |
| **EXPAND** | Demand no existing page can capture | New page or tool, only with: demand evidence (GSC queries, or a Google Trends estimate from `npm run demand:trends` showing the core query at 10,000+ U.S. searches a day at least in season; autocomplete finds phrasings but is not demand evidence), a realistic ranking path, national or large-region reach (Michigan-only needs a stated reason), no existing page owning the intent, and a 90-day kill rule. Use `opportunity-scout`, then Experience Investment | New impressions |

## Choosing what to work on

**Primary value function (owner direction, 2026-12-15).** Maximize sustained incremental daily revenue from improving existing tools. Fix active breakage, material inaccuracies and irreversible losses first. Honor a specified owner task. For discretionary work, compare the plays together.

1. **Identify a decision.** Name the existing canonical tool, observed friction, smallest useful fix and outcome per opportunity. Examples include locating a ship per eligible lookup, returning to a saved place or completing a relevant second planning task. Check active releases and avoid counting the same benefit twice.
2. **Keep quality independent.** For substantial visitor work apply Experience OS 2.1, EVS >=90, each dimension >=85, all vetoes cleared, rendered evidence and separate engineering acceptance. Small changes keep their proportionate checks. No score excuses lost first answers, slower or inaccessible journeys, unsupported facts, ad interference, forced navigation, artificial reloads, or identity and privacy regressions.
3. **Compare privately against doing nothing.** Use six consecutive 30-day blocks starting now. Include lead time to build and earn search visibility, peak and off-season demand, displacement, downtime and repeat utility. For each block use the lower incremental daily site revenue at the two observed 28-day site volume and page RPM pairs. Discount only upside by evidence-based confidence. Subtract operating and amortized cash cost. Review cumulative means at days 30, 60, 90 and 180. Rank by the lower of the 180-day mean and the best sustained pair (the highest minimum across adjacent blocks). Require positive value, check downside and break ties by lower effort. This counts a delayed spring return, charges for idle months and rejects a one-block windfall. Never add overlapping cases or multiply dollars by a budget share.
4. **Handle missing evidence.** With insufficient revenue or intervention evidence, report dollars NOT MEASURED. Investigate established use over both windows, specific unmet intent and a measurable visitor problem. Include high-CTR tools and timely seasonal needs. Use a bounded improvement to learn. Never price GA4 views or search clicks, assign aggregate revenue to a URL or hold all development for a data repair.
5. **Expand by exception.** Show the unmet decision, why an existing tool cannot cover it and why expansion beats the strongest eligible improvement. Apply the usual EXPAND and ownership rules. Keep other ideas in the backlog. No automatic release.

Stop rules:

- No new tool while the top impression pages are off page one, unless it is a SEASON item or the owner asks for it.
- No work on single-fact pages Google answers inline (frost dates, tomato planting) unless rebuilt to answer a decision.
- No padding, thin city pages, doorway pages or cloned layouts.
- Process is not progress. Skip any paperwork that does not change what ships or how safely it ships.

## Season calendar

Run `node scripts/growth-next.cjs` each week and when local conditions change. Start substantial work **60–90 days before demand** and aim to land it 4–6 weeks early. The [planning windows](../benchmarks/seasonal-investment.json) repeat every year. They are working assumptions about demand. Always verify actual local conditions, schedules and source coverage.

1. **Serve current visitors.** Inspect `weekly.current` and upcoming changes through the next six days. Check the live decision on mobile. Repair incidents first. In the last 14 days of a window, favor small repairs and record what to revisit. A shipped item can appear under `revisit` for a new season without reopening the PR.
2. **Prepare the next decision.** Compare `weekly.prepare` with current demand. Look at `startNow` for windows 60–90 days away. Between 43 and 59 days continue preparation. Finish 28–42 days ahead, then check readiness. An empty list leaves effort available for other evidence. For example, finish fall color while beach comparisons are still in use. Start snow work while people are choosing fall drives.
3. **Recheck timing.** At each review, check local notices, field evidence, recent releases and weekly search and usage. A warm fall or late thaw can change the decision at one location. Let two corroborating weeks change research order. Treat a single spike as a reason to inspect current service. Keep private comparisons private. A confirmed incident, name risk or a stronger supported revenue case takes precedence.
4. **Choose one improvement.** Verify the live owner and open PRs. Preserve the outcome measure from the queue. Reassess at the next weekly review, even within the same month. Continue an active change unless the evidence justifies moving it.

| Discretionary effort | Winter | Gardening | Freighters | Spring | Summer | Fall | Revenue measurement and yield |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| December–January | 40% | 30% | 15% | 5% | 0% | 0% | 10% |
| February | 20% | 35% | 25% | 15% | 0% | 0% | 5% |
| March–April | 5% | 25% | 35% | 30% | 0% | 0% | 5% |
| May | 0% | 25% | 25% | 15% | 30% | 0% | 5% |
| June | 0% | 10% | 25% | 5% | 50% | 5% | 5% |
| July | 0% | 5% | 25% | 0% | 45% | 20% | 5% |
| August | 0% | 5% | 20% | 0% | 30% | 40% | 5% |
| September | 15% | 5% | 20% | 0% | 10% | 45% | 5% |
| October | 30% | 0% | 20% | 0% | 0% | 45% | 5% |
| November | 40% | 15% | 20% | 0% | 0% | 15% | 10% |

These starting shares guide effort across a month. They do not reserve staff, predict revenue or establish eligibility. Review them monthly. For example, `node scripts/growth-next.cjs 2026-12-15 '{"winter":3,"garden":1}'` accounts for effort days already spent this month. The largest shortfall after one more day leads research. With no effort input the largest available share leads. Within a group, the focus window can shift the decision mid-month. Ignore claimed, completed and blocked work. Verify live ownership. Use the full inventory for exceptions and new evidence.

Within an area, compare actual visitor friction, existing authority and differentiation, strength of evidence, implementation lead time and repeat-use potential. A stronger supported site contribution can change the order. If monetary evidence is missing, compare seasonal leads with the recurring-use and search lists. Inspect exact page and query over both periods by device, compare other URLs for that query, then check the live answer. Require persistent loss before treating overlap as harm. Near the end of a season, favor a small repair or reusable improvement. Limit late Christmas work to such cases. Never transfer a peak to future months.

**Winter into spring.** Keep current snow, ice and trail decisions useful while gardeners select varieties and plan seed starts. Prioritize final passages and confirmed winter berths through January. Move spring readiness ahead of layup work in February. Prepare each port separately for a **March 1 readiness target**, including reliable arrivals, saved vessels and source gaps. Start migration, morels, trout, runoff, paddling and Isle Royale preparation in January and February. Use each owning repository. Preserve Chris Izworski's first result, independent coverage, linked bylines and Person identity before and after work. Track completed decisions per opportunity and return use separately from site AdSense earnings, views, coverage and page RPM.

| Window | Demand | Pages |
| --- | --- | --- |
| Dec | White Christmas odds, holiday travel, ski opening, first snow | `/national-tools/white-christmas/` (owning repo `izworskic/national-white-christmas`), `/holiday-travel/`, `/michigan-ski-hills/`, `/michigan-snow-totals/`, `/michigan-first-snow-adventures/` |
| Jan to Feb | Ice, ice caves, frozen lighthouses, snowmobiling, dark-sky aurora | `/michigan-ice/` (generated), `/michigan-ice-caves/`, `/frozen-lighthouses-michigan/`, `/snowmobile/`, `/northern-lights-michigan/` |
| Mar to Apr | Soo Locks opening (about Mar 25), garden planning | `/soo-locks/`, `/michigan-gardening/` |
| May to Aug | Beaches and water, freighters, border travel, launches | `/great-lakes-beaches/`, `/great-lakes-freighter-tracking/`, `/michigan-border-wait-times/`, `/niagara-border-crossing/`, `/national-tools/rocket-launch-live/` |
| Sep to Oct | Fall color, aurora, freighter season | `/fall-color/`, `/northern-lights-michigan/` |
| Nov | Late fall, first snow, Thanksgiving travel | `/michigan-late-fall-adventures/`, `/michigan-first-snow-adventures/`, `/holiday-travel/` |

## Guards: every fix leaves one

When something breaks, or a PR finds a failure, the fix includes a test, check or rule that would have caught it, and the PR names it. Current guards, each from a real failure:

| Rule | Learned from | Guard |
| --- | --- | --- |
| A red deployment status on main is an incident, never "outside scope" | A second Vercel project rebuilt the hub and failed every main push for days (Nov 2026) | `scripts/ignore-docs-build.mjs` skips any project that is not the hub |
| Retiring a tool removes every link to it | Three retired tools stayed linked for three months and returned 404 | Retired-link scan in `tests/first-snow-handoffs.test.js` |
| Visitor-facing changes are checked on the rendered live page after merge | A later script rewrote the Niagara hero and erased a new link that static tests passed (#2070, #2072) | Regression in `tests/border-static.test.js`; live check in the weekly loop |
| Tests assert properties, not literal dates | Date pins broke legitimate edits | Property checks in the winter sprint tests |
| A change to a file in the live snapshot is declared | #2070 failed four checks on an undeclared shared script | `intentionalChanges` in `scripts/verify-source.mjs` |
| Agents do not push to another agent's branch without owner approval | Nov 30 coordination | Comment on the PR instead |

## Satellite source lifecycle (PROTECT)

Use the existing freshness-watch and data-contract-validation methods for any satellite-dependent tool, and when a mission, archive or product is retired. This is a capability of Product Engineering OS, not another independent operating system.

- Inventory exact product IDs and owning repositories before changing sources. Distinguish contextual imagery, derived scientific observations and calibrated prediction inputs. Do not update generated mirrors independently of their owners.
- Record operational, announced-retirement, archive-only and replacement status; conservative date coverage and product availability; the official source evidence, its date, and the impacted tool routes. Maintain the monitoring inventory in [Portfolio Sentinel satellite lifecycle registry](https://github.com/izworskic/portfolio-sentinel/blob/main/satellite-lifecycle.js) after its reviewed release (initial candidate PR #87). Do not duplicate a competing inventory here.
- Keep valid historical observations and original provenance. Never request a retired source for current observations; never quietly relabel a substitute product as equivalent. Missing imagery is unavailable, not evidence of absence of snow, ice, smoke or color.
- Require exact layer/product contracts and real dated data checks for each primary and alternate source, including format, resolution/zoom, relevant geography, and archive versus recent boundaries. Advertised catalogue dates and successful image responses are not verified observation times or valid pixels. Verify scientific equivalence and predictive accuracy independently before changing a numerical model; release a qualified imagery-only replacement separately when possible.
- Reuse the existing Sentinel sweep and incident ledger. Register stable product IDs and affected owners, classify delayed catalogue dates, missing layers, transport/format failures, archives, and deferred checks separately; do not close an incident on unverified recovery. No additional schedule or paid service.
- Release each owning tool through its existing CI, review, browser and public verification gates. Source selection and requested date must be visible, with working alternatives. Retain canonical URLs, ads, creator identity and model safety. Record the production receipts and update the registry release mapping.

Initial qualification: [NASA source catalogue and dated imagery checks](https://github.com/izworskic/chrisizworski-com/actions/runs/47718336236). NOAA-21 primary and NOAA-20 alternative for operational true-color and NDSI imagery; Terra and Suomi NPP archive-only for current-use policy; Aqua remains a qualified alternative only within actual advertised availability. Michigan numerical fall-color research remains separate and unvalidated. Do not claim Sentinel activation until its PR is merged and the production sweep is read back.

## Data: read it, never commit it

- **Private archive.** For authorized investment work, follow the private Commercial Intelligence instructions. Start with health, then the matching revenue report. Review identity first, sustained milestones and the existing-tool shortlist. Use the private comparison for evidence-backed cases. The search queue is for research. Respect freshness, missing coverage and the difference between site and URL evidence. Keep all inputs and results private.

- **Read.** An agent with `GROWTH_AGENT_TOKEN` in its environment reads `GET https://chrisizworski.com/api/growth-command-center?view=agent` with `Authorization: Bearer $GROWTH_AGENT_TOKEN`, under the authorization rules in AGENTS.md *Private growth data for agents*. Today that means an owner-authorized measurement task; the owner may extend it to every growth task by changing AGENTS.md. It reads the stored daily snapshot and never calls Google. Map its fields to plays: `fallers` to PROTECT, `ctrGaps` to CTR, `topImpressions` to RANK and SEASON, `topEarners` to PROTECT and DEPTH, `risers` to more of what worked.
- **Monthly reports by email (works today, no setup).** Google already emails the owner a monthly Search Console performance report, an AdSense earnings snapshot, a GA4 performance report, and indexing alerts as they happen. A Claude session with the owner's Gmail connector reads them (owner permission, 2026-11-30). They cover sitewide totals and top pages only; per-page daily ranking still needs the agent summary.
- **Never commit figures.** Clicks, impressions, CTR, position, earnings, RPM, pageviews, sessions and users stay in the private session, as AGENTS.md *Private growth data for agents* requires. The repository gets page paths and directions: rising, falling, flat, top earner, CTR gap, NOT MEASURED. Never print, log or commit the token.
- **Owner setup for M0** (details in `ops/growth-command-center/AUTO_INGESTION.md`):
  1. Generate a random token on your own computer and add it as `GROWTH_AGENT_TOKEN` to the hub's Vercel project, Production, marked Sensitive.
  2. Add the same value to the Codex environment for this repository, with internet access allowed for `chrisizworski.com`, GET only.
  3. Add it to the Claude Code environment used for this repository, with network access to `chrisizworski.com`.
  4. Connect GA4 and AdSense with the variables listed in the ingestion guide.
  5. Check: after the next daily collection, an agent request returns 200 with `stale: false` and all three sources connected.

## Two agents, one queue

ChatGPT/Codex and Claude work from the same entry point (AGENTS.md, then this document), the same queue and the same rules.

- Use the highest-value eligible unclaimed improvement after re-ranking. Check open PRs first; an item with an open `[G-###]` PR is taken.
- Never push to another agent's branch without the owner's approval. Comment on its PR with the fix instead.
- Either agent may review the other's PR under Part B's provider-neutral review. The PR's author fixes its failing checks unless the owner says otherwise.
- Merge only when the owner says merge, after checks pass; then verify live.
- End every session with the queue row and one session-log line, so the other agent can pick up cold.

## PR record for growth work

Add this to the PR body. It replaces the long operating record for small growth changes; substantial work still uses Part B's record.

```text
Growth item: G-### (PLAY)
Pages:
Visitor outcome and denominator, revenue mechanism, evidence limits, review dates from deployment
Evidence: summary fields used, as direction only, or NOT MEASURED
Guard left behind:
Live check after merge:
Identity/search line (Part B checkpoint):
```

# Part B. Engineering rules (v1.0, still in force)

v1.0 status: ACTIVE since 2026-11-25 as the routing and evidence index. Coordination layer linked from central agent entrypoints, not another skill, replacement framework, or runtime. Existing AGENTS.md, owner instructions, skill-eval, Experience OS and release gates remain authoritative. Scope: 46 distinct skills in the expanded catalog and maturity registry (135 mirror files, 46/46 dedicated case coverage, 20 overlap groups). Framework orchestration and design-reference evaluations passed 120 fresh-context paired runs on 2026-11-25; individual per-skill behavioral suites remain NOT_VERIFIED until separately run.

## Mission

Create original, useful, trusted digital products for real visitor decisions. Deliver production-level design and accurate intelligence together. Favor computed and sourced answers over generated filler. Standardize the quality. Never standardize away the imagination.

## 1. One entry, existing authorities

| Layer | Authoritative source | Responsibility |
| --- | --- | --- |
| Product Engineering OS (this document) | Proposed routing and evidence index | Decide which process and capabilities a task actually needs. Do not invent another release rubric. |
| Repository governance | [AGENTS.md](../AGENTS.md), [CLAUDE.md](../CLAUDE.md), [.github/copilot-instructions.md](../.github/copilot-instructions.md) and the actual owning repo | Ownership, user intent, protected contracts, scope and approval |
| Experience OS | [Experience OS instructions](../design-systems/experience-os-v1/AGENTS.md) | Visitor task, research, design, accessibility and acceptance; resolve current canonical version |
| Experience Investment | [Skill](../.agents/skills/experience-investment/SKILL.md) | Choose which investment and compare three credible concepts |
| Python Intelligence OS | [README](../design-systems/python-intelligence-os-v1/README.md) | Scientific and analytical engineering, model/source validation, smallest capable stack |
| Experience Foundry | [README](../experience-foundry/README.md), [improvement cycle](../experience-foundry/docs/IMPROVEMENT_CYCLE.md) | Implement the selected existing-tool improvement and demonstrate it with replay |
| Production Design Standard | [Candidate standard](PRODUCTION_DESIGN_STANDARD_DRAFT.md), [reference lab](../design-systems/production-design-pilot/README.md) | Proposed art direction, reusable component contracts, visual continuity, anti-slop and visual evidence |
| Search and business | [Search Strategy](SEARCH_STRATEGY.md), [retention](RETENTION_SKILLS.md), cost guard | Useful search-visible answers, comparable measurement, return value, protected ads and bounded cost |
| Creator identity and branded search | [AGENTS.md](../AGENTS.md#2-never-weaken-the-name), [Name SERP Moat](NAME_SERP_MOAT.md), [name-SERP governance](../benchmarks/name-serp-governance.json), [growth playbook](../MILLION_IMPRESSIONS_PLAYBOOK.md) | Protect the primary brand result and canonical Person, reinforce genuine authorship and distinct controlled origins, measure branded outcomes separately |

Field Guide V1 and Journey Atlas V1 are approved patterns where their visitor jobs fit, not default skins. Use the network registry and actual source ownership to avoid competing routes or editing an extracted mirror. Independent repositories require separately reviewed adoption; this document grants no cross-repo authority.

Order of precedence: explicit permitted owner scope and existing owner/repository hard constraints; authoritative source truth, rights and privacy; applicable existing OS/release gates; relevant specialist method; candidate guidance only for authorized evaluation. Never let a visual, SEO, analytics or retention objective override factual accuracy, accessibility, approved ad placement or source/ownership constraints.

## 2. Start every task by routing it, not loading everything

Record one sentence: visitor/owner goal, actual tool/owning repo, task mode and smallest useful outcome. Run change-intake before starting work or opening a PR; extend an existing authorized change rather than duplicating it. Resolve the current main and open PRs; verify the owner-defined main gate before implementation. A red main is repaired first in its own authorized scope. Unknown CI remains NOT VERIFIED. Open a draft after targeted preparation; do not mark it release-ready or merge without required checks.

| Mode | Use | Skip |
| --- | --- | --- |
| FIX | Relevant guardrails, targeted regression and owning-repo full gate for changes | Full research cycle for tiny fixes |
| REVIEW | Inspect current source and actual rendered behavior if available; rank improvements; Experience Investment REVIEW if substantial | Production source mutations when review only |
| PROPOSE | Define decision and compare feasible designs, sources, scope, cost and acceptance | Creating a live route without implementation request |
| IMPLEMENT | Review or propose first; choose relevant methods, implement in owner repo and verify | Stopping with a plan; irrelevant capabilities |
| MEASURE | Applicable search, performance, science or return metrics with actual comparable evidence; growth figures stay in the private session | Invented outcomes, unnecessary production edits, figures in the repo |
| SKILL GOVERNANCE | skill-eval, inventory, lint, paired behavioral evaluation | Activation by declaration or wholesale skill rewrites |
| RELEASE | Existing exact-head CI and owner release contract; explicit merge approval required | New design scope, red-gate bypass, conflating merge with deployment |

For substantial new visitor tools or reworks, Experience Investment and Experience OS lead; return-visit-design is the existing additional lens. For substantial existing-tool investment, use Foundry improve/assess/prove; small changes use the lighter proof in **Proportionality** below. For analytical work, follow Python Intelligence OS, even when the correct implementation is JavaScript or precomputed data. For a credible C++ or WASM computational challenger, evaluate `cpp-wasm-engineering` as a supporting candidate; benchmark before migration and retain domain-science authority. Significant changed interfaces require Playwright; add relevant web-quality checks. Plain-voice is for copy, not a factual rewrite. A request for "all skills" means screen the catalog for relevance, not execute every skill. Explicit-only tools remain explicit-only. Candidate intelligence skills may inform research but must not be claimed validated or adopted without their existing behavioral gates.

### Proportionality: size the process to the change

Hard gates never shrink. Owner CI (`verify:all`), freshness, name-SERP/creator identity, ads, source truth, privacy and change-intake apply to every change. Design and proof effort scales with the size and risk of the change; do not duplicate equivalent deterministic verification or evidence.

- **Small**: one tool, one section or control, no new data engine, model or external source, no new route, and the tool's primary answer is unchanged. Examples: a fix, a copy change, or a status band or control built from existing or official data. Use targeted tests that fail before and pass after, an inspected render on phone and desktop including the no-JS or failure state, full owner CI, and one PR paragraph naming the visitor question and what changed. A Foundry run, three opportunities and two concepts are optional.
- **Substantial**: a new interaction mode, a redesign of a primary journey, a new or changed engine, model or source, a change to the tool's primary answer, a rework spanning several sections, or anything the owner calls an investment. Use the full loop: Foundry for existing tools, Experience Investment for new tools and reworks, and Experience OS scoring.
- **When unsure**, start small and escalate the moment the change crosses a substantial line. Do not run the substantial process to look thorough; paperwork is not proof.

### Decision routing

- Is the next new tool undecided? Opportunity-scout first, using the network registry scoring; search-demand supplies demand evidence. For a chosen tool whose visitor decision is unclear, Experience Investment leads, not animation or layout.
- Which existing page or tool deserves the next fix? Use Part A: pick from `docs/GROWTH_QUEUE.md`, using the private growth summary where AGENTS.md authorizes it. Without fresh authorized evidence, mark affected metrics NOT MEASURED.
- Is the answer scientifically wrong or missing? Fix the engine or source contract first, select the matching intelligence skill and compare an actual baseline.
- Is the answer correct but hard to use? Select experience/design methods, reuse verified components, inspect the first phone screen and prove the changed journey.
- Is there meaningful changing state that would bring someone back? Apply the return contract. "No return contract" is valid. No push notifications of any kind.
- Is ML actually necessary? Try deterministic or statistical baseline first; keep any approved model experiment bounded/offline. Never assume a connector grants local credentials or deployment permission.
- Is the issue only visual, copy, metadata, a broken control or cost? Choose the narrow method and preserve other contracts.
- Is a specialist external capability explicitly requested? Verify authorized target, runtime, connection and permissions; if absent, mark NOT VERIFIED and use supported local alternatives. Do not invoke REA, Penpot, Stitch or third-party CLI/MCP automatically.

### Provider-neutral review (owner decisions 2026-11-29 and 2026-12-08)

The change-intake skill is authoritative for risk-tiered review and exact-head receipts. Select the least expensive capable eligible reviewer for the cumulative change, not a preferred vendor. Codex and other premium specialists are escalation resources, not mandatory defaults. Do not invoke a separate bot solely for ordinary review; escalate only when required. Continue bounded development, PR creation and CI. The active agent performs white/black/red three-hat SAME-AGENT review by default for low, moderate and high risk, with proportionate tests and actual source/domain evidence. Escalate unresolved high risk or insufficient expertise/evidence. Critical risk requires genuine independent qualified review except for the owner-authorized standing Visual Discovery policy (2026-12-09) in change-intake section 3: substantive in-session white/red/black review plus documented governance stress testing satisfies the review requirement for that capability only. Critical governance changes cannot approve themselves; explicit owner authorization and all other gates remain required. Owner decision 2026-12-13: independent review is required only for authentication, secrets, access control, sensitive data and destructive migrations; for every other change, whatever its risk label, the SAME-AGENT three-hat note in the PR is the review (AGENTS.md section 0b). Findings from any reviewer, including unrequested automatic reviews, must be fixed or dispositioned. The shared owner GitHub account proves neither reviewer independence nor owner authorization. Delta reviews must explicitly attest to the current head and unchanged evidence, never silently reuse stale approval. Preserve adversarial creative acceptance (not a second routine outside engineering reviewer) and all mandatory CI, browser, freshness, source, identity, ads, privacy and production gates. No direct main push or auto-merge. Active from the reviewed merge of PR #2193; the November 25 provider-specific freeze remains superseded.

### Lean release evidence (central repository)

Use the existing PR as the single release record. Before a draft PR, run relevant local regression/preflight checks where available. The existing exact-head `Agent branch verification` workflow is the authoritative `verify:all` run; do not require a second full local run just to reproduce green CI. All existing check names, test coverage, protected surfaces and branch protection remain in place; which of them block a merge and which only report is defined in AGENTS.md section 0b, *Merge gates (owner decision 2026-12-13)*. Link the full CI run, applicable browser/source/creative proof, risk-tiered engineering receipt, owner authorization and matching production evidence rather than rewriting them. Scope-specific or owning-repository stricter gates prevail. Never reuse an old green result for a changed head without the applicable current-head checks and accepted delta review.

Resume from the first missing or failed requirement. Read the existing PR once, then use `node scripts/inspect-execution.mjs --pr NUMBER --brief` (or the equivalent authorized GitHub API evidence when gh is unavailable). The advisory is not approval. Use `--api` only with an existing authorized GitHub token; no new credential or paid service. Inspect failed job logs, relevant diff or receipt rather than successful logs or whole-repository output; no repetitive polling, new PR or reviewer solely because a check is running. If an unchanged check is pending, yield to the existing CI/release mechanism and report only meaningful state changes. On a new revision, changed base or inconsistent evidence re-read and verify the current state; missing, failed, skipped-required or ambiguous evidence never becomes a pass. A transient infrastructure failure may be retried once at the same head; investigate repeat failures instead of blind reruns.

Sentinel remains the operational watchdog, not a routine second build loop. Link existing exact contract/owner coverage when reused; check the actual visitor route and data semantics. Do not register duplicate probes, force a new full sweep for unchanged coverage, or treat an old sweep as proof of a changed feed. New/changed coverage still uses the existing owning-repo review and actual production probe until a validated contract discovery mechanism is separately adopted. After merge use the existing changed-route production audit and Sentinel evidence where applicable, supplement only missing scope. Distinguish deployment, changed-route behavior and monitored freshness; do not claim completion when applicable evidence is absent. No new scheduler or service.

## 3. One execution loop

1. Locate: authoritative source, canonical, generated outputs, open PRs, existing engines/components, source age, main verification and scope.
2. Diagnose: visitor question, first useful answer, observed friction, baseline and uncertainty; distinguish bug, design debt, source failure and opportunity.
3. Route: select only necessary skills from the catalog. State why and name material near misses rejected. Candidate methods require evaluation, and explicit capabilities require permission.
4. Design: compare three credible concepts for substantial work. For substantial current-tool investments examine at least three opportunities under Foundry. Record purpose-driven differences from two related site tools. Choose the least complex technology that solves the problem; compare existing HTML/CSS/JS, backend, Python, Rust, C++ and Java as required by Experience Investment.
5. Build: reuse authoritative engines and tested components, change smallest coherent scope. Do not clone layouts or introduce dependencies, APIs, paid services, new build steps, cron, Redis or unapproved infrastructure. Maintain useful static answers, source links, privacy, SEO/Person and Auto ads. Evaluate candidate design guidance only within its approved pilot until activated.
6. Prove: same before/after scenario or holdout, targeted tests, actual render, failure states, full owner CI. For substantial work, Foundry replay must demonstrate at least one gain with preservation; structural evidence is not behavioral proof. Inspect browser screenshots rather than counting them. Experience OS 2.0 adversarial EVS >=90/100, every dimension >=85/100, all creative vetoes, and separate engineering acceptance including all existing hard gates remain authoritative for substantial releases.
7. Release and learn: separate committed, PR open, full checks passed, merged, matching deployment READY, live verified and measured visitor outcome. Do not infer any stage from another. Open PR, no auto-merge. Capture proven reusable component or lesson; do not claim traffic, revenue or retention uplift without comparable evidence.

### Permanent search and creator-identity checkpoint

Apply the existing authoritative name-SERP and search governance to **every** product investment, including a small fix, a shared engine change or a release with no SEO intent. This is an explicit routing/evidence checkpoint, not a new skill, duplicate scorecard, title policy, or activation of this candidate framework.

- **Before:** resolve the canonical intent owner and generated source, inspect protected name surfaces and the actual affected page(s), read AGENTS.md section 2 and NAME_SERP_MOAT.md. For growth work read the growth playbook and session log. Record title, H1, canonical, indexability, defined Person and author/creator/publisher relationships, visible creator credit and relevant identity links. Use actual source/production evidence and state any gaps. Preserve existing approved query-first title exceptions; follow the current growth ledger's ship-and-observe mode, not obsolete experiment freeze lists.
- **During:** preserve or strengthen genuine Chris Izworski authorship, the canonical Person `https://chrisizworski.com/#person`, the primary branded homepage and the primary identity surface `/chris-izworski/`. Keep subject-first answers, useful crawlable content, verified source attribution and truthful links to relevant Projects/Works. Prefer the exact creator name in the title when the owning policy permits and length fits; do not force the name into intent-first H1s or weaken approved titles. Never use a product homepage as Person sameAs merely because its creator owns it; do not manufacture profiles, doorway pages or link networks. Changes to protected files require the existing explicit owner approval label, not this manual.
- **Before release:** compare before and after for all materially affected public pages and generated outputs, including shared templates. Record evidence of no regression or an explicitly approved change in the existing PR/release review. Run the existing creator-entity, name-SERP protection, search governance, canonical/freshness and full owning-repo gates; inspect output and production after deployment. Unknown evidence remains NOT VERIFIED. Independent repos must be checked under their own contracts; do not infer coverage from a central green check.
- **Private figures:** Search Console, GA4 and AdSense figures never go into commits, PRs, issues, docs or skill files; this repository is public. PR records cite page paths and direction (rising, falling, flat, top earner, CTR gap) or NOT MEASURED. See AGENTS.md, Private growth data for agents.
- **Measure separately:** non-branded demand/CTR and revenue are not branded rank evidence. Use comparable 28-day GSC windows and query segmentation where available. For exact-name and close-name SERP observations, use the existing monthly and material-entity-change protocol, distinct controlled-origin/account counting, and top-10/20/30 classifications in name-SERP governance. Preserve credible earned results. Same-root pages and subdomains support the entity but do not add independent moat slots. Report actual snapshots and gaps, not guarantees; do not infer branded rank from CI, metadata, traffic growth or deployment.
- **Owner goals:** primary homepage position 1, controlled independent top-ten target 8 (floor 7), favorable earned target 2 where high-quality authority exists, attributable occupancy targets 15/20 and 20/30. Use the governance JSON as authoritative if targets change. Do not trade product usefulness, factual accuracy or approved search ownership for name repetition.

For each Wave Two release and later portfolio investment, add a short identity/search evidence line in the existing PR record. A no-change result is valid if verified. A separate name-SERP repair, identity surface update or external profile action requires its own appropriate scope and approval.

## 4. Shared craftsmanship: one platform, many products

Four candidate families from the Production Design Standard:
- Live intelligence: freighters, locks, aurora, weather and ice. Lead with dated evidence and the next useful action; preserve distinctions among observation, forecast, inference, simulation and unknown.
- Geographic discovery: waterfalls, beaches, rivers, parks and adventure. Recognizable geography, accurate real photographs, map/list continuity, verified access and useful fallbacks.
- Planning: gardens, holiday travel and journeys. Useful input, explicit tradeoffs, source-backed actionable plan, meaningful saved state where justified.
- Interpretation: locks, bridges, landscapes and physical mechanisms. Source-grounded narrative, explanatory diagrams and meaningful optional motion.

Share semantic type roles, spacing, focus, source/time/status vocabulary, selection behavior, map symbols, controls and failure treatments. Do not enforce one hero, palette, page order, card grid, map placement or graphic treatment. The draft Design Laboratory reuses existing ship icon code and candidate tokens outside public/; Snow Totals Visual V1 remains an approved pilot only, not global CSS. Real photos require actual provenance and permission. Keep copy factual, plainspoken and interpretive where appropriate. No fake scores, generic marketing language, repetitive boxes or distracting decoration. Subtract redundant interface elements without removing protected indexed facts or useful content.

Eight standard responsibilities already mapped to existing authorities (not eight new skills): visual design and art direction (Experience OS candidate); interaction and geography (Experience OS and existing Google Maps standard); editorial voice (plain-voice and interpretive guidance); data presentation (source contracts and visual-data-storytelling candidate); scientific engineering (Python Intelligence OS); performance and accessibility (web quality and Playwright); evidence and release (Foundry and owning-repo gates). These should eventually share the proven component library, not duplicate rules in each skill.

## 5. Skill catalog: 51 documented capabilities (including AIS OS, C++/WASM and front-end engineering candidates)

The linked SKILL.md is the actual method. This index describes routing and expected output, not a substitute for reading it. Candidate means independent behavioral validation is pending; documented or available does not mean proven. Do not infer maturity from a file's presence. For a major multidisciplinary review, web-quality-audit coordinates only the necessary specialists; performance owns resource/load budgets, core-web-vitals owns LCP/INP/CLS measurement, accessibility owns accessible interaction, SEO owns index integrity, and best-practices owns browser security/privacy/resilience. Search-demand owns query demand evidence; opportunity-scout owns new-tool selection; Experience Investment owns design of the selected tool. Photo-sourcing owns photo provenance and rights; custom-basemap owns basemap presentation and hosting decisions, while geospatial-intelligence owns spatial correctness. Visual-data-storytelling owns quantitative charts (Observable Plot by default), not mechanism diagrams. Freshness-watch owns ongoing feed monitoring, data-contract-validation owns ingestion validity, and incident-rollback owns production recovery. Share-and-embed owns external sharing and embeds; tool-handoffs owns internal registry-backed next decisions; my-spots-offline owns local saved state. Answer-feedback owns answer-success instrumentation; return-metrics owns repeat-visit measurement. AIS OS owns the maritime lifecycle and activation evidence; movement-intelligence owns general trajectory analysis, freshness-watch owns ongoing monitoring, and Experience OS owns substantial visitor design. These boundaries select one lead for each job, with narrow supporting methods as needed. Mirror copies remain governed by skill-lint; experience-investment, penpot-design and rea are explicitly exempt from a Copilot folder copy (Copilot can reference the Codex files through its instructions).

### Experience and research (9)

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [experience-investment](../.agents/skills/experience-investment/SKILL.md) | Substantial visitor tool, UX review or redesign | Visitor job, three real concepts, design/technology choice, evidence | Automatic for major visitor work |
| [design-reconnaissance](../.agents/skills/design-reconnaissance/SKILL.md) | Compare external design approaches | Dated observations and original alternatives | When relevant; external tools opt-in |
| [editorial-diagrams](../.agents/skills/editorial-diagrams/SKILL.md) | Explain real physical mechanisms | Accessible sourced diagram and static equivalent | When relevant |
| [interactive-2d-scenes](../.agents/skills/interactive-2d-scenes/SKILL.md) | Motion genuinely teaches or changes an answer | Smallest capable rendering stack and fallback | When relevant |
| [penpot-design](../.agents/skills/penpot-design/SKILL.md) | Explicit Penpot request | Verified editable design and review | Explicit owner request only |
| [stitch-concept-review](../.agents/skills/stitch-concept-review/SKILL.md) | Explicit Google Stitch request | Concept comparison, including local alternative | Explicit owner request only |
| [rea](../.agents/skills/rea/SKILL.md) | Explicit authorized reverse engineering target | Reproducible observations, not copied code/assets | Explicit owner request only |
| [photo-sourcing](../.agents/skills/photo-sourcing/SKILL.md) | Real-place photos for a tool, unknown photo source or license, photo QA | Credit record, place confirmation and license verdict per photo | When a page needs or reviews real-place photos |
| [custom-basemap](../.agents/skills/custom-basemap/SKILL.md) | Tool maps that look stock or depend on third-party tiles | Regional extract, host decision with range test, shared style and one pilot | When building or redesigning a tool map |

### Scientific and analytical intelligence (12)

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [environmental-intelligence](../.agents/skills/environmental-intelligence/SKILL.md) | Weather, ice, wind or shoreline calculations | Source and units ledger, held-out comparison | Candidate; evaluate first |
| [shoreline-microclimate-validation](../.agents/skills/shoreline-microclimate-validation/SKILL.md) | Shoreline wind exposure, waterbody geometry and beach-air microclimate claims | Source/time ledger, geometry review, explicit abstention and held-out paired validation before numeric correction | Candidate; [trigger/paired eval](skill-evals/shoreline-microclimate-validation.md) required |
| [ais-os](../.agents/skills/ais-os/SKILL.md) | Ship/freighter watch, AIS activation, coverage, source or passage data | [AIS lifecycle](AIS_OS.md), shared adapter reuse, bounded rights/coverage, claim-scoped release and monitoring | Candidate; [trigger/paired eval](skill-evals/ais-os.md) required; domain method, not a replacement for incident, design or release leads |
| [movement-intelligence](../.agents/skills/movement-intelligence/SKILL.md) | Time-stamped tracks or AIS movement | Validated trajectory, observed/inferred/forecast separation | Candidate; evaluate first |
| [calibrated-prediction](../.agents/skills/calibrated-prediction/SKILL.md) | Forecasts, dates, ETAs, probabilities | Out-of-time validation, naive baseline and uncertainty | Candidate; evaluate first |
| [cpp-wasm-engineering](../.agents/skills/cpp-wasm-engineering/SKILL.md) | C++ or WASM engine, credible CPU-bound challenger, native library or performance investigation | Comparative profiling, numerical and memory validation, smallest-capable-stack decision and rollback | Candidate; [trigger/paired eval](skill-evals/cpp-wasm-engineering.md) required before activation; no new runtime by default |
| [geospatial-intelligence](../.agents/skills/geospatial-intelligence/SKILL.md) | Geometry, proximity, boundaries, spatial joins | Spatially validated output, access caveats | Candidate; evaluate first |
| [journey-optimization](../.agents/skills/journey-optimization/SKILL.md) | Feasible routes and time windows | Constraints, comparison and infeasible fallback | Candidate; evaluate first |
| [hydrological-intelligence](../.agents/skills/hydrological-intelligence/SKILL.md) | Reach, watershed, stage and flow relationships | Gauge provenance and reach validation | Candidate; evaluate first |
| [engine-property-testing](../.agents/skills/engine-property-testing/SKILL.md) | Engine invariants and boundary cases | Seeded reproducible counterexamples | Candidate; evaluate first |
| [data-contract-validation](../.agents/skills/data-contract-validation/SKILL.md) | Source schemas, ingestion, missingness and freshness | Versioned contracts and failure fixtures | Candidate; evaluate first |
| [visual-data-storytelling](../.agents/skills/visual-data-storytelling/SKILL.md) | Scientific charts, history and uncertainty | Legible truthful charts (Observable Plot by default) and accessible equivalent | Candidate; evaluate first |
| [historical-data-intelligence](../.agents/skills/historical-data-intelligence/SKILL.md) | Archives, seasonal baselines, backtests | Versioned joins, coverage and reproducible comparisons | Candidate; evaluate first |
| [public-data-scout](../.agents/skills/public-data-scout/SKILL.md) | New external data feed | Primary-source ledger, rights and failure handling | When relevant |

### Hugging Face and machine learning (2)

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [ml-justification](../.agents/skills/ml-justification/SKILL.md) | Proposed model, embeddings, semantic search, forecast challenger or browser inference | Offline three-way comparison against no-model baselines and a go or no-go | Bounded, opt-in |
| [hf-hub-research](../.agents/skills/hf-hub-research/SKILL.md) | Hub model, dataset, license or revision research; recurring read-only research scripts | Source ledger and an ACCEPT, EXPERIMENT, REJECT or NOT VERIFIED verdict | Bounded, opt-in |

### Visitor retention (6)

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [return-visit-design](../.agents/skills/return-visit-design/SKILL.md) | Substantial new tool/rework or return problem | Return contract, or no meaningful return job | Automatic inside major Experience Investment |
| [condition-alerts](../.agents/skills/condition-alerts/SKILL.md) | Supported changing condition or dated event | Existing cached calendar/feed, no subscribers or push | Only after valid return contract |
| [my-spots-offline](../.agents/skills/my-spots-offline/SKILL.md) | Useful saved places or low-signal use | Local storage, clear controls and timestamped cache | Only after valid return contract |
| [computed-windows](../.agents/skills/computed-windows/SKILL.md) | Astronomical/light windows | Validated local-time calculations | When relevant; calendar only if justified |
| [return-metrics](../.agents/skills/return-metrics/SKILL.md) | Measure return contract | Comparable GA4 evidence or NOT MEASURED | When relevant; read-only |
| [answer-feedback](../.agents/skills/answer-feedback/SKILL.md) | Whether visitors got their answer after a tool ships or changes | One-tap GA4 event and a read-back with sample size, or NOT MEASURED | When answer-success instrumentation is justified at launch or redesign; return-metrics owns return measurement |

### Web and browser quality (8)

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [frontend-engineering](../.agents/skills/frontend-engineering/SKILL.md) | Browser architecture, UI implementation, interactive state and technology fit | Smallest justified stack, explicit state/fallback, rendered and measured proof | Candidate supporting method; [trigger/paired eval](skill-evals/frontend-engineering.md) required; existing specialist and Experience OS lead retained |
| [web-quality-audit](../.agents/skills/web-quality-audit/SKILL.md) | Cross-disciplinary audit or major release | Evidence-backed defect priorities | When relevant |
| [web-quality-performance](../.agents/skills/web-quality-performance/SKILL.md) | Load, images, JS and requests | Controlled performance comparison | When relevant |
| [web-quality-core-web-vitals](../.agents/skills/web-quality-core-web-vitals/SKILL.md) | LCP, INP, CLS | Lab vs field metrics separated | When relevant |
| [web-quality-accessibility](../.agents/skills/web-quality-accessibility/SKILL.md) | Changed map, form or interface | Automated plus manual accessibility review | When relevant |
| [web-quality-seo](../.agents/skills/web-quality-seo/SKILL.md) | Metadata, canonical, schema, indexed answers | Search integrity and comparable evidence | When relevant |
| [web-quality-best-practices](../.agents/skills/web-quality-best-practices/SKILL.md) | Storage, embeds, third-party scripts, resilience | Failure, privacy and dependency review | When relevant |
| [playwright-browser-qa](../.agents/skills/playwright-browser-qa/SKILL.md) | Changed interaction, map or major visual redesign | Actual responsive/keyboard/failure evidence and regression tests | Automatic for substantial interface work |
| [agent-browser-qa](../.agents/skills/agent-browser-qa/SKILL.md) | Authorized iterative browser diagnosis | Observed state, snapshots, console and network | Opt-in investigation; not regression replacement |

### Agent governance and editorial (3)

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [skill-eval](../.agents/skills/skill-eval/SKILL.md) | Skill creation, edits, audit or suspected misrouting | Fresh-context trigger/paired evidence | Required for skill changes; not a substitute for CI |
| [plain-voice](../.agents/skills/plain-voice/SKILL.md) | Visible copy or generated-sounding text | Human readable copy, unchanged facts and pinned fields | When relevant |
| [vercel-cost-guard](../.agents/skills/vercel-cost-guard/SKILL.md) | Functions, cron, middleware, rewrites, caching, images or build cost | Actual usage and incremental cost record | When relevant |

### Network operations (4)

Added 2026-11-25 for running the agent crew and keeping shipped tools alive. Cases in [crew operations skill evals](skill-evals/crew-operations-skills.md); behavioral evaluation pending.

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [change-intake](../.agents/skills/change-intake/SKILL.md) | Opening or starting any PR, overlapping PRs, review-provider outage | Intake line; extend or supersede overlapping work; select eligible exact-head review path | Before any PR in this repository |
| [freshness-watch](../.agents/skills/freshness-watch/SKILL.md) | Live feeds, crons, scheduled commits, silently stale data | Freshness contract and portfolio-sentinel entry, or NOT MONITORED | When a live or scheduled-data tool ships or changes |
| [incident-rollback](../.agents/skills/incident-rollback/SKILL.md) | Production broken after a deploy, rollback or revert requests | Prepared rollback or revert, live verification, postmortem entry | When production is affected; owner runs rollback and merge |
| [tool-handoffs](../.agents/skills/tool-handoffs/SKILL.md) | Cross-tool links, shared place IDs, carrying place and date between tools | Registry-backed handoffs with state parameters and a measurement plan | When a tool should send visitors to another tool; one tool per PR |

### Search and discovery (4)

Added 2026-11-25 for choosing what to build and helping visitors find and pass on tools. Cases and pressure results in [skill evals](skill-evals/) (one file per skill); behavioral evaluation pending.

| Skill | Select when | Required output | Routing |
| --- | --- | --- | --- |
| [search-demand](../.agents/skills/search-demand/SKILL.md) | Choosing pages or tools from Search Console evidence, sizing new-tool demand with Google Trends, 404s, sitemap errors | Ranked evidence table with actions, Trends daily-search estimates against the 10k/day bar, or NOT MEASURED | When search demand, 404s or sitemap health is in question; read-only |
| [opportunity-scout](../.agents/skills/opportunity-scout/SKILL.md) | Choosing the next tool or vetting a new tool idea | Existing-answer check, then three briefs scored using the registry bestFitScoring or a rejection | Before experience-investment on any new tool |
| [share-and-embed](../.agents/skills/share-and-embed/SKILL.md) | Share links with state, Open Graph images, embeddable widgets | Stateful links, static share images, noindex embed with ads exception | When external sharing or embedding is useful; not internal handoffs |
| [search-image-preview](../.agents/skills/search-image-preview/SKILL.md) | Large Google Search or Discover thumbnails for approved public canonicals | Representative image, page-only metadata, noindex controls and measurement plan | Candidate; [fresh-context evaluation](skill-evals/search-image-preview.md) pending, not a new mandatory gate |

## 6. Practical routing recipes (examples, not mandatory packs)

| Task | Lead and select as justified | Do not automatically select |
| --- | --- | --- |
| Duluth map visual continuity | Experience Investment, OS, existing Seaway glyphs, Playwright; source contract if actual type data missing | New AIS feed, arrival model, uniform four-port page layout |
| Freighter arrival intelligence | Python OS, movement and calibrated prediction candidate evals, data contracts, Foundry, applicable UI/browser checks | ML or new map stack without benefit |
| Beach Real Feel accuracy | Environmental/property/data candidates, Python OS, held-out shore observations, Foundry, relevant UI checks | Weather design alone, unvalidated model claims |
| Beach map usability | Experience Investment for substantial rework, custom-basemap only if replacing stock tiles, Playwright, geospatial only if coverage calculation changes | New scientific formula for a pinch-zoom defect |
| Garden decision planner | Experience Investment, relevant environmental/history methods, return contract, saved spots only if useful, plain-voice and Playwright | Mandatory ML, badges or alert prompts |
| Waterfall explorer | Experience Investment, design reconnaissance, geospatial if needed, photo-sourcing for real-place provenance/rights, plain-voice | Generated place photos, generic weather dashboard |
| Ice-cover history | Historical and visual storytelling candidates, source/units and chart acceptance | Decorative maps, false live readings |
| SEO correction | web-quality-seo, affected pinned tests and full gate | Experience redesign, ads changes, unnecessary science work |
| Skill audit | skill-eval, directory/mirror/reference inventory, overlapping triggers, evidence registry | Production changes, unrequested external tools |

## 7. One operating record

Reuse the existing Experience Brief, Foundry record and release review where applicable; link them instead of duplicating them. For a small fix, one concise PR paragraph is sufficient. For substantial work, fill this routing summary before implementation and complete the evidence at review:

```text
Task / mode / owner / canonical:
Visitor decision and observed friction:
Baseline SHA and existing PR / main status:
Selected capabilities and reasons:
Rejected near misses / explicit-only permissions:
Relevant existing components and engines:
Three credible concepts / selected design and technology:
Three opportunities (Foundry when applicable):
Source and data contract / uncertainty / failure path:
Protected facts, SEO, creator identity/name-SERP evidence, ads, privacy, cost, scope:
Before/after scenarios and evidence locations:
Targeted tests / browser and screenshot review / full CI:
Release state / measured outcomes as direction only, or NOT MEASURED:
Next meaningful investment / reusable lesson:
```

Do not use this record to claim any absent result. A skill evaluation is not scientific proof. A test screenshot is not inspected visual quality. A preview is not production. A measurement gap is not a zero.

## 8. Maturity and activation

- Existing documented method: available for its stated scope, evaluation may be unknown.
- Candidate: specific test cases and pilot needed; ten specialist intelligence skills are explicitly in this category per existing docs.
- Evaluated: fresh-context baseline and with-guidance evidence, no regression, recorded actual trigger results.
- Proven pattern: evaluated method plus successful owning-tool implementation and relevant browser/scientific/CI evidence. Measured visitor impact remains separate.
- Deprecated: duplicate/ineffective method, removal only after review of consumers, mirrors and historical references.

This PR retains all earlier design work and [production design evaluations](skill-evals/production-design-standard.md). [Product Engineering OS evaluation](skill-evals/product-engineering-os.md) defines 32 routing and pressure cases across the 46-skill catalog, private growth data boundary and permanent creator-identity checkpoint. Before activating either candidate, run the existing skill-eval baseline and paired trials, enumerate all actual skill directories, check mirror/reference parity, reconcile current main and run full CI. If no meaningful behavior changes, keep existing guidance and do not add another instruction layer. If proven, add a short pointer in existing central agent entrypoints and Experience Investment as needed, not copies of this manual in every skill. Test separately in each independently owned repository before claiming adoption. Preserve all existing hard gates.

Recommended first product pilot: Duluth vessel symbol consistency (landed as PR #1918), followed by contrasting non-maritime pilots such as Snow Totals evidence-state adoption (PR #1921) versus waterfall discovery. Reference the lab, inspect actual screens and prove the changed visitor journey. Use approved components only after review. Broader adoption and visual-regression baselines follow actual results, not wholesale reskinning.

## 9. Current status

Consolidates the research, design reference, component lab and 46-skill repository audit into one active navigation and task-routing index. Verified as of 2026-11-25: 46-skill catalog and 135-mirror SHA-1 parity; dedicated evaluation suites and 20 overlap-boundary groups covering all 46 skills; settled owner decisions for `change-intake` (`1 / 5 / 3h`; the 3h review window was superseded on 2026-11-29 and removed on 2026-12-08), `custom-basemap` (GitHub Pages dedicated static map-assets repo) and `search-demand` (existing native read-only GSC pipeline + private stored snapshot, no BigQuery); 120 fresh-context paired P1.1/P1.2 evaluations (`orchestration-routing` Baseline `29/32` -> Candidate `32/32` with `+3` gains and `0` regressions; `design-trigger` `20/20` vs `20/20`; `design-paired` `8/8` vs `8/8` with production component-owner specificity lift); hosted seven-state component lab browser execution and visual review (Phase 5); visual comparator self-test; concise P1.5 entry pointers in `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md` and `design-systems/experience-os-v1/AGENTS.md`; and full local 60-step `npm run verify:all`. Individual per-skill 20-prompt suites, unconfigured local Python Playwright without Chromium, and independent repo adoption remain NOT VERIFIED. No public pages, ads, data, infrastructure, or runtime dependencies modified. No automatic merge or release.
