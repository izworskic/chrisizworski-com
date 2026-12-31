## Start here: where each job starts (2026-12-03, v3)

**Product principle for every tool, website and guide (owner direction, 2026-12-17).** Start with [the decision a person needs to make](docs/DECISION_VALUE.md). Combine useful evidence from current conditions, history and real constraints in any mix. Show what becomes possible, what changes the answer and what to do next. Prove the improvement against the strongest alternative before ranking investments by revenue or scoring the design. Apply this to existing work as well as new builds.

**Shared intelligence and regression protection.** For every new tool or change to a source, calculation, shared API or visitor decision, follow [platform intelligence](docs/PLATFORM_INTELLIGENCE.md) during intake. Trace affected consumers, replay the current answer and test missing evidence before sharing logic. Keep the current path available and migrate one consumer at a time. Include the comparison and rollback in the existing PR.

**Development priorities (owner direction, 2026-12-15).** When choosing discretionary work, run `node scripts/growth-next.cjs` and improve existing tools first. Every week of the year, check current decisions alongside work needed 60–90 days ahead under the [season calendar](docs/PRODUCT_ENGINEERING_OS.md#season-calendar). Rank by [sustained incremental daily site revenue](docs/PRODUCT_ENGINEERING_OS.md#choosing-what-to-work-on). Start with a durable $20/day, then grow beyond it. Keep urgent fixes and explicit owner requests in scope. Preserve all Experience OS, identity, evidence and release requirements. Keep figures private. A pageview or geography score alone cannot select the next build.

**Every new tool and every existing-tool improvement.** Before choosing sources or design, consult the [outdoor source catalog](docs/outdoor-sources/README.md). Run `node docs/outdoor-sources/lookup.cjs "visitor decision"` (add `--tool <registry-id>` for existing tools), or read the catalog directly. Record the useful source IDs or why current data suffice in the existing plan. Check gaps and contribute reusable discoveries. A match never authorizes a feed. For separate owners, consult this central resource and keep implementation in the owning repository.

**New visitor tools and substantial redesigns.** Follow the [tool design workflow](docs/TOOL_DESIGN_WORKFLOW.md) within Experience OS. Use private search evidence and topic research to choose the question, interview the owner on unresolved choices, write the spec, test interactive HTML, then implement and verify one piece at a time. Preserve lessons and restart the design when the premise fails.

**Experience OS 2.1 activation:** On every new visitor tool, substantial redesign or meaningful interaction, resolve `design-systems/experience-os-v1/manifest.json` on `main` and read `design-systems/experience-os-v1/docs/EXPERIENCE_OS_2.md` before choosing a design. Follow its three credible concepts, measured visitor decisions, adversarial creative acceptance (EVS >=90, each dimension >=85), vetoes and separate engineering gates. Do not use the retired 1.2.1 score as a second creative vote. Small repairs stay proportionate; no portfolio-wide redesign, automatic merge or unmeasured benefit claim. Report the resolved version and evidence; do not assume separate repositories or chats loaded these instructions.

Many folders here call themselves an OS. This table is **navigation only**: for each job it names where to start reading and whose process runs it. It does not restate, shorten or replace any requirement. Each linked document says in full what it requires, and every gate in Part B *Proportionality*, `change-intake` and this file still applies. Inventory: [`docs/OS_REGISTRY.md`](docs/OS_REGISTRY.md). Detailed routing: Part B sections 2 and 6 of [`docs/PRODUCT_ENGINEERING_OS.md`](docs/PRODUCT_ENGINEERING_OS.md).

**Search Console, GA4 and AdSense.** For an owner-authorized analytics or growth task, use [the private archive](#private-growth-data-for-agents). Start with `izworskic/portfolio-analytics` → `health/latest.json` on `main`.

**First, for every job that changes the repository:** run the `change-intake` skill before any other work (it covers a red `main`, open PRs on the same tool and the PR caps); check who owns the code (section 0 below); then size the change with Part B *Proportionality* (Small or Substantial).

**Michigan Outdoor Intelligence Program.** For outdoor decisions spanning activities, run `node scripts/michigan-outdoor-program.cjs --next` and read [the short handoff](docs/programs/michigan-outdoor-intelligence/OPERATIONS.md). Reuse the owning tool, current outdoor source catalog and existing review process. This research queue is advisory.

**Great Lakes Maritime Intelligence Program:** Start with `node scripts/maritime-program.cjs --next` (compact objective, benchmark, next work, alternatives and unfinished claims). Read [OPERATIONS.md](docs/programs/great-lakes-maritime/OPERATIONS.md) for the short workflow; open [charter](docs/programs/great-lakes-maritime/CHARTER.md), [inventory](docs/programs/great-lakes-maritime/portfolio.json), [value function](docs/programs/great-lakes-maritime/VALUE_FUNCTION.md) or [roadmap](docs/programs/great-lakes-maritime/ROADMAP.md) only when the chosen task needs details. Use the existing change-intake, Product Engineering OS, AIS OS and Experience OS as applicable, once. Resume the same owning PR, record evidence and next action at meaningful handoff, preserve all ideas. Program reports are advisory, not new gates or release authority.

**AIS OS automatic routing (candidate v1.0):** For AIS, live vessel maps, freighter or ship watches, port arrivals, passage/lock/bridge intelligence, provider coverage, activation or stale/missing ships, load [AIS OS](.agents/skills/ais-os/SKILL.md) and [its lifecycle](docs/AIS_OS.md) as the domain workflow before making vessel-data decisions. Use existing lead skills for change intake, incidents, substantial visitor design and release. Resume existing evidence and PRs, reuse the shared AIS stack, and never treat a healthy HTTP response as proof of local reception. Candidate implementation requires skill-eval acceptance; cross-repo adoption is not automatic.

**Front-end engineering (candidate):** For browser architecture, interactive maps/charts, responsive UI, client state, animation or performance work, see [frontend-engineering](.agents/skills/frontend-engineering/SKILL.md) as a proposed supporting method under the existing lead. Its [trigger and paired evaluations](docs/skill-evals/frontend-engineering.md) must pass before automatic operational adoption; existing Experience OS, Technology Fit Review and specialist gates remain authoritative. Not for copy-only SEO, source-only analysis, backend-only or release-only tasks.

### Build, improve or continue a visitor tool

Route the requested visitor outcome even when the owner never mentions an OS. After change intake and ownership checks, use the matching row below to **start work**. In the existing intake sentence, name the visitor's decision, task mode, size and first evidence to inspect. Put subsequent evidence in the existing brief, operating record or PR.

- **“Build a ship watch for this port.”** Use IMPLEMENT for a build request. Check the new-tool row and Part A stop rules first, including whether an existing tool already answers the question. Load [AIS OS](.agents/skills/ais-os/SKILL.md) for the vessel data and activation workstream. If the investment qualifies, open [Experience Investment](.agents/skills/experience-investment/SKILL.md) and follow the [Experience OS work order](design-systems/experience-os-v1/AGENTS.md) before choosing the interface. Carry the brief through implementation, scoring and verification. A request for ideas or a review alone stays in PROPOSE or REVIEW.
- **“Make this watch help me decide where to stand.”** Inspect the existing visitor journey on phone and desktop. If the primary answer or interaction mode changes, use Experience Investment, Experience OS and [Foundry](experience-foundry/README.md). Use the same visitor scenario for the baseline and the improved tool through improve, assess and prove. For example, can someone choose a public viewpoint from the available vessel evidence?
- **“Fix the camera button label.”** Apply Part B proportionality. A bounded control or copy fix with the same primary answer takes the Small route and its relevant tests and render checks. For stale feeds, incidents or wrong answers, start with the corresponding row below.
- **“Continue the build” or “finish it.”** Recover the identified tool, owning branch or PR, accepted brief and last verified evidence. Resume at its first unfinished step, including CI or review when implementation is complete. If the active context identifies multiple plausible tools, resolve the target before editing. Merge still requires the owner's explicit authorization.

| The job | Start with | Then read |
| --- | --- | --- |
| A live page, API or tool broke after a deploy | `incident-rollback` skill | Part A *Guards* |
| AIS source, live vessel map, freighter watch, passage/arrival evidence or activation | `ais-os` domain skill; incident/freshness or Experience Investment lead when applicable | `docs/AIS_OS.md`; existing owning-repo, source, geographic, Experience OS and release gates |
| A page loads but its live data stopped updating | `freshness-watch` skill | Part A PROTECT play |
| `main` is red (CI, or a failed deployment) | AGENTS section 1b, in its own authorized scope | Part A *Guards* (a red deployment is an incident) |
| Choosing what to work on for traffic or revenue | The October 9 handoff note below (read the playbook and session log first), then Part A *The weekly loop* and `docs/GROWTH_QUEUE.md` | The Ship step follows the rows below for its size |
| A new tool, whether proposed, chosen or requested by name | Part A stop rules and EXPAND, then `opportunity-scout`, then the `experience-investment` skill (PROPOSE for a proposal) | `search-demand`; Experience OS 2.0 `AGENTS.md` work order; section 1c registration; Python Intelligence OS for any engine |
| A new page or guide that is not a tool | Part A EXPAND criteria | The *Search strategy operating system* section below (new canonical URLs) |
| Refreshing, redesigning or substantially improving an existing tool | `experience-investment` skill, which hands existing-tool execution to Experience Foundry `improve`, `assess`, `prove` | Experience OS 2.0 `AGENTS.md`; section 6 *Additive by default* |
| Analytical work: forecast, model, GIS, simulation, data reconciliation | Python Intelligence OS `AGENTS.md` | Part B section 6 recipes (examples, not mandatory packs) |
| A measured CPU bottleneck, C++ or WebAssembly engine, or credible native-library challenger | Python Intelligence OS for scientific work; evaluate `cpp-wasm-engineering` candidate with technology fit | Product Engineering OS catalog and [candidate evaluation](docs/skill-evals/cpp-wasm-engineering.md); no activation or migration without evidence |
| An answer that is numerically wrong | Part B *Decision routing*: fix the engine or source contract first, select the matching intelligence skill and compare an actual baseline | Python Intelligence OS when the fix is substantial analytical work |
| A Small change | Part B *Proportionality*, Small, as written there | Playwright for any interactive or map change; the *Search strategy operating system* section below for any search-facing change |
| Reviewing a pull request | `change-intake` skill, section 3 (risk-tiered, provider-neutral review; exact-head receipt; no default or mandatory Codex review) | Part B *Provider-neutral review* |
| Design review or proposal, no build | Part B section 2, REVIEW or PROPOSE mode | `experience-investment` REVIEW or PROPOSE for substantial work |
| Merging or releasing, once the owner says merge | Part B section 2, RELEASE mode | Part A *Two agents, one queue* (merge only on the owner's word, then verify live) |
| Measuring results | Part B section 2, MEASURE mode | *Private growth data for agents* below |
| Writing or editing an agent skill | `skill-eval` skill | *Skill lint* section below |
| Changing an OS or governance document | `docs/OS_REGISTRY.md` section 3 | Update the registry in the same PR when a system changes |
| Field Guide V1, Journey Atlas V1 | Their `AGENTS.md`, used inside the lead process when the visitor job fits | They never replace the lead process |
| Visual V1 | A Snow Totals pilot, not a default skin | CLAUDE.md |
| Penpot, REA, Stitch, Agent Browser | Explicit owner request only | Their skill files, and workflow docs where they exist |

A task with two parts follows one row per part, for example Python Intelligence OS for a new tool's forecast engine and `experience-investment` for its visitor design. "Use every skill" means screen the catalog for relevance (Part B section 2), not run every skill.

## Product Engineering OS: task routing and 46-skill index (2026-11-25)

Start every task by routing it through [`docs/PRODUCT_ENGINEERING_OS.md`](docs/PRODUCT_ENGINEERING_OS.md): record one intake sentence (`change-intake` before opening a PR), select the narrowest task mode (`FIX`, `REVIEW`, `PROPOSE`, `IMPLEMENT`, `MEASURE`, `SKILL GOVERNANCE`, `RELEASE`) and single lead skill from the 46-skill catalog, apply the permanent creator-identity/name-SERP checkpoint, and preserve all existing `AGENTS.md`, Experience OS, Python Intelligence OS, Experience Foundry and owning-repo hard gates. Do not auto-merge.

## Visual Discovery (owner-requested capability)

For every new indexable public tool, substantial redesign, explicit preview-image request or seasonal search conversion investment, route the preview deliverable through [Visual Discovery](docs/VISUAL_DISCOVERY.md), Experience OS and Commercial Intelligence. Reuse share-and-embed and search-image-preview for their scoped work. Existing ownership, maturity, evidence, change-intake and release gates apply; no blanket redesign, extra paid review or automatic merge.

**Standing Visual Discovery review policy (owner decision 2026-12-09):** For the Visual Discovery capability only, including its initial adoption and this narrowly scoped review-policy amendment, a substantive in-session review with distinct white, red and black hats plus a documented adversarial governance stress test satisfies the critical-governance review requirement without an outside reviewer. Record the full exact-head receipt as SAME-AGENT, including the governance attack scenarios, evidence, findings, resolutions and limitations. The owner, not the reviewing agent, authorizes this exception and release. This does not apply to unrelated critical changes, authentication, secrets, access control, sensitive data, destructive migrations, safety-critical decisions, required CI changes that weaken a gate, or any broader review-policy change. Escalate unresolved material risks, insufficient evidence or competence, and stricter owning-repo requirements. All applicable CI, rendered acceptance, source/rights, creative, security, privacy, SEO, ads, owner authorization and production gates remain unchanged. Do not relabel review as independent, lower risk to obtain eligibility, bypass a mandatory validator, or treat this policy as automatic release approval. See [change-intake section 3](.agents/skills/change-intake/SKILL.md#3-provider-neutral-review-gate-owner-decisions-2026-11-29-and-2026-12-08).

## Private growth data for agents

**One source for all agents.** For owner-authorized measurement and investment work, use the GitHub connector to read `izworskic/portfolio-analytics` on `main`. Start with [health/latest.json](https://github.com/izworskic/portfolio-analytics/blob/main/health/latest.json). Use the same revision throughout. Follow [the private instructions](https://github.com/izworskic/portfolio-analytics/blob/main/AGENTS.md). Read-only repository access is enough. Never ask Chris for a Google credential, a dashboard token or a CSV to perform this read.

1. Check `generated_at` against UTC now. Current reports must be 0 to 26 hours old and `source_availability.collection_date_pacific` must be today's Pacific date. Use `agent_reports` to find the requested source and period.
2. Read the matching file below. For weekly, comparison and revenue files require `health_generated_at` to match health's `generated_at`. For individual days verify the recorded source, date and coverage against health. Check the requested dates and the report's own status. If the connector cannot open the private repository, report that precise access limitation. Do not switch to email, web search, an old snapshot or guesses.
3. Report actual dates. Label provisional results and identify missing, limited, failed and low-volume days. Keep unavailable periods **NOT MEASURED**. An older failed backfill outside a complete window does not invalidate that window. A missing row does not establish zero.

| Owner question | Private file | What to read |
| --- | --- | --- |
| Search Console clicks, impressions or CTR | `agent/gsc.json` | Site totals for Web search. Use site rows for totals. |
| GA4 views or sessions | `agent/ga4.json` | Check hostname coverage. Never sum daily unique users. |
| AdSense earnings, page views or RPM | `agent/adsense.json` | Site estimates in USD. Never infer earnings for a particular URL. |
| Advertising and Experience OS | `intelligence/advertising.json` | Require the private health index and matching timestamps. Use direct eligible page rows only. See [visitor task review](design-systems/experience-os-v1/docs/ADVERTISING_REVIEW.md). |
| All three over comparable 28-day periods | `intelligence/latest.json` | `sources.<source>.current28.site` and `prior28.site`. Require complete windows. |
| Revenue goals and investment priorities | `intelligence/revenue.json` | Read `first_priority` before `investment.milestones` and `next_action`. Protect name visibility. |
| Page or query detail for specific dates | `data/<source>/YYYY-MM/YYYY-MM-DD.json` | Use GSC pages, queries or page_queries and GA4 pages or landing. Check detail coverage separately. |

For the last seven days use `windows.latest_current7` and `latest_prior7`. For yesterday select only the matching daily row. For a mature week use `mature_current7` and `mature_prior7`. Check the window status before using totals. The collectors handle provider access. Agent reads never require a live Google request. This guidance supersedes older setup notes and session logs. Existing merge authorization rules still apply.

The owner's Search Console, GA4 and AdSense data is private, and this repository is public. **Hard rule:** clicks, impressions, CTR, average position, earnings, RPM, AdSense pageviews and GA4 views, sessions or users never go into commits, PR titles or bodies, PR and issue comments, issues, docs (including `docs/GROWTH_SESSION_LOG.md`), skill files, benchmark files or test fixtures presented as real, whether exact, rounded, as ranges or as percent changes. Cite page paths and direction only: rising, falling, flat, top earner, CTR gap, NOT MEASURED. Figures may be shown to the owner only in the private working session. This overrides any older instruction in the growth playbook, the session log or a skill to record these figures in the repository; historical entries already committed are left as they are.

## Specialist intelligence skills (2026-11-24, draft evaluation pending)

Ten narrowly scoped candidate skills in `.agents/skills`, `.claude/skills` and `.github/skills`: `environmental-intelligence`, `movement-intelligence`, `calibrated-prediction`, `geospatial-intelligence`, `journey-optimization`, `hydrological-intelligence`, `engine-property-testing`, `data-contract-validation`, `visual-data-storytelling`, `historical-data-intelligence`. See [specialist intelligence skills](docs/SPECIALIST_INTELLIGENCE_SKILLS.md). Apply only the relevant method to an authorized task; no mandatory ten-skill pass, new dependencies, production infrastructure or new routes. Python Intelligence OS, Experience OS/Foundry, owning-repo source/QA and Auto ads rules remain authoritative. Skill evaluation cases exist; behavioral validation must be completed before acceptance. No auto-merge.

## Agent tooling skills: skill-eval, plain-voice, vercel-cost-guard (2026-11-24)

Three single-purpose skills in `.agents/skills`, `.claude/skills` and `.github/skills`. `skill-eval`: trigger evals and with-skill versus baseline runs before any new skill or skill edit; cases live in `docs/skill-evals/`. `plain-voice`: remove generated-sounding patterns from visible copy without changing any fact, number, source or pinned title. `vercel-cost-guard`: every PR that adds a route, cron, rewrite, middleware, build step or scheduled commit states what it adds to builds, functions and billed features. Sources: anthropics/skills skill-creator (Apache-2.0), obra/superpowers writing-skills (MIT), blader/humanizer (MIT), vercel-labs/agent-skills vercel-optimize (MIT), referenced, not vendored. Do not auto-merge.
## Crew operations skills: change-intake, freshness-watch, incident-rollback (2026-11-25)

Three single-purpose skills in `.agents/skills`, `.claude/skills` and `.github/skills`. `change-intake`: before opening or starting any PR, check open PRs; one open PR per tool, extend or supersede instead of duplicating, and preserve the owner-confirmed caps of 1 per tool and 5 open agent PRs. The provider-neutral review rule in change-intake section 3 (owner decision 2026-12-08, active from the owner-authorized merge of PR #2193) has no vendor preference and no mandatory fallback wait: choose review by cumulative risk and capability, default to active-agent white/black/red three-hat review for low, moderate and high risk with tier-appropriate evidence; escalate unresolved high risk and require genuine independence for critical risk except the standing Visual Discovery policy in change-intake section 3, and keep all applicable exact-head gates. See change-intake section 3; all other gates and owner merge approval remain. `freshness-watch`: every live or scheduled-data tool declares its data age contract and is covered by the existing `izworskic/portfolio-sentinel` feed registry; probe data, not page bytes. Reuse an existing verified contract only if the endpoint, semantics, cadence, freshness rules and affected owner are actually covered; no duplicate registration or sweep for unchanged coverage. New or changed coverage still needs the Sentinel repository's own reviewed change until a reviewed discovery mechanism is active. `incident-rollback`: confirm on the live site, prepare Vercel Instant Rollback or a revert PR for the owner, remember that production stays pinned after a rollback until a deployment is promoted, and log a postmortem in `docs/INCIDENTS.md`. Cases in `docs/skill-evals/crew-operations-skills.md`; behavioral evaluation NOT VERIFIED. They add no route, function, cron or dependency. Do not auto-merge.

## Skills expansion: waves 2 to 4 (2026-11-25)

New: `photo-sourcing`, `custom-basemap` (Experience and research), `search-demand`, `opportunity-scout`, `share-and-embed` (Search and discovery), `tool-handoffs` (Network operations), `answer-feedback` (Visitor retention). Rebuilt: the six `web-quality-*` skills and `visual-data-storytelling`. Folded: eight Hugging Face skills into `ml-justification` and `hf-hub-research` (and `hf-visual-evidence` into `photo-sourcing`). Use the routing boundaries in `docs/PRODUCT_ENGINEERING_OS.md` section 5 to select a single lead per job, not a blanket skill pass. `opportunity-scout` uses the tool network registry's `bestFitScoring`; `tool-handoffs` rolls out one tool per PR. Build log and pressure results in `docs/skill-evals/skills-expansion-progress.md`. Pressure tests only; trigger evals and behavioral evidence NOT VERIFIED. No route, function, cron, dependency or Vercel setting. Do not auto-merge.

## Retention skills: reasons to come back (2026-11-24)

Five single-purpose skills in `.agents/skills`, `.claude/skills` and `.github/skills`: `return-visit-design` (the return contract, run inside Experience Investment for new tools and substantial reworks), `condition-alerts` (subscribed `.ics` and RSS/Atom feeds with no subscriber storage and no new Vercel function), `my-spots-offline` (saved places, since-your-last-visit line and offline last-known reading, on device only), `computed-windows` (dark hours, moon, twilight and golden hour from Astronomy Engine or suncalc) and `return-metrics` (returning-visitor share from the existing GA4 read path). See `docs/RETENTION_SKILLS.md`. **No push notifications of any kind (ntfy, web push, SMS, email lists): owner decision 2026-11-24, permanent. Do not add or propose them.** They add no dependency, route or page by themselves and never override Experience OS, Foundry, source rules, Auto ads or the full gate. Do not auto-merge.

## Skill lint: every skill is checked in CI (2026-11-24)

`tests/skill-lint.test.js` runs inside `npm test` and covers every folder under `.agents/skills`, `.claude/skills` and `.github/skills` automatically. Each skill needs frontmatter that opens with `name:` matching its folder, a one-line description of at most 1,024 characters that says when to use it ("Use when ..."), no literal `\n` outside code, no en or em dashes, and identical copies in all three folders. `experience-investment`, `penpot-design` and `rea` are Codex and Claude Code only, listed in `NOT_IN_COPILOT`. A commit that changes only skill Markdown, `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md` or `docs/*.md` skips the Vercel build (`scripts/ignore-docs-build.mjs`); adding a test or any other file still builds.

## HUGGING_FACE_CAPABILITIES — opt-in agent skills (2026-11-22)

Two scoped Hugging Face skills live in `.agents/skills/`, `.claude/skills/` and `.github/skills/`: `ml-justification` (whether a model beats no-model baselines, including embeddings, semantic search, forecast challengers and browser inference) and `hf-hub-research` (read-only Hub, dataset, license and revision research). On 2026-11-25 they replaced the eight skills listed in `docs/HUGGING_FACE_CAPABILITY_ADOPTION_20261122.md`; photo QA moved to `photo-sourcing`.

These are **on-demand research and engineering guides**, never blanket instructions to install an HF CLI, model weights, cloud jobs, paid endpoints, production inference or MCP. The first Adventure Finder work is an **offline relevance benchmark only**, not a page or filter change. Every eventual adoption must validate source rights, mobile/download costs, a baseline improvement, owner repo, Experience OS/Foundry/Python OS, browser QA and complete CI. Preserve all canonical/Person, Auto ads and source-ground-truth rules; never auto-merge.

## AGENT_BROWSER_QA: opt-in AI-led browser investigation (2026-11-22)

Use `.agents/skills/agent-browser-qa/SKILL.md` (Codex), `.claude/skills/agent-browser-qa/SKILL.md` (Claude Code), or `.github/skills/agent-browser-qa/SKILL.md` (Copilot) with `docs/AGENT_BROWSER_WORKFLOW.md` when Agent Browser is requested or permitted for real-browser investigation. Use `node scripts/setup-agent-browser.mjs` to install a pinned CLI and Chrome in a permitted Node.js 24+ environment, or run the manual/path-scoped `.github/workflows/agent-browser-qa.yml` GitHub Actions job for real-browser evidence. The optional, read-only `scripts/agent-browser-smoke.mjs` captures mobile/desktop browser evidence for owned/local pages; `--dry-run` does not execute a browser. Before interactive usage, load the installed CLI's `node scripts/agent-browser.mjs skills get core`. Keep Playwright for repeatable tests, Lighthouse/axe-core for measured audits, Experience OS/Foundry and owning-repository release rules. No default CLI install, MCP connection, paid browser infrastructure, browser session in ChatGPT, production dependency, AdSense/SEO change or auto-merge. Report unavailable browser tests as NOT VERIFIED.

## Web Quality skills and measured browser checks (2026-11-22)

Six adapted skills (web-quality-audit, web-quality-performance, web-quality-core-web-vitals, web-quality-accessibility, web-quality-seo, web-quality-best-practices) provide scoped quality research for Codex, Claude Code and Copilot. Read `docs/WEB_QUALITY_PILOT.md`. For significant visitor-facing changes, use the relevant mode with existing Experience OS, Playwright and owning-repo tests; distinguish field metrics from Lighthouse lab and acknowledge missing checks. The path-scoped QA pilot is opt-in and does not add production dependencies, paid APIs, Redis, or change ads/SEO. Run `npm run verify:all` before release, and do not auto-merge.

## Opt-in specialist skills for diagrams, design and data (2026-11-22)

Five complementary, narrowly scoped skills are available under `.agents/skills/`, `.claude/skills/` and `.github/skills/`: `editorial-diagrams`, `design-reconnaissance`, `interactive-2d-scenes`, `public-data-scout` and `stitch-concept-review`. See [the agent capability library](docs/AGENT_CAPABILITY_LIBRARY.md). Use only the relevant skill when the owner requests it or its specific method is needed inside an already authorized implementation. Stitch and third-party CLI/MCP integrations are always opt-in. These skills do not override Experience OS, Experience Investment, Foundry, source verification, owning-repository tests, SEO, Auto ads or CI. Loading them does not authorize installing dependencies, accessing private sites, publishing or merging.

## PLAYWRIGHT_BROWSER_QA: real-browser verification (2026-11-21)

For an explicit Playwright request, an interactive tool or map change, or a substantial visual redesign requiring real-browser acceptance, use `.agents/skills/playwright-browser-qa/SKILL.md` (Codex), `.claude/skills/playwright-browser-qa/SKILL.md` (Claude Code), or `.github/skills/playwright-browser-qa/SKILL.md` (Copilot), with `docs/PLAYWRIGHT_BROWSER_QA_WORKFLOW.md`. Use the official Playwright CLI for agent-led exploration and existing Playwright tests for reproducible assertions. Review actual mobile and desktop states, console/network errors, map tiles and fallbacks, keyboard access, and changed-state behavior. Browser evidence complements, but never replaces, Experience OS, Foundry, source ownership, accessibility, ads, canonical/Person, and the full CI gate. The skill does not install Playwright, register MCP, change production dependencies or grant permission to mutate live visitor data. If the execution environment lacks a browser, explicitly report that the browser gate was not run. Do not merge automatically.



## Cross-repository agent adoption inventory (2026-11-21)

For governance checks across independently owned tool repositories, run the read-only inventory at `scripts/audit-agent-adoption.mjs` and consult `docs/CROSS_REPO_AGENT_ADOPTION_AUDIT.md`. It checks checked-in agent entrypoints for references to the central Experience OS and Experience Investment sources; it does not prove those instructions were actually loaded or used. Unknown access is never a passing state. The scheduled audit reports findings only. Change an owning repository only through its own reviewed PR after reading its local AGENTS.md and tests. Do not copy central framework code or auto-merge sibling changes.

## EXPERIENCE_INVESTMENT - purpose-built new tools and redesigns (2026-11-19)

For a new substantial visitor-facing tool proposal, a major UI/design review, or an implementation request to refresh an existing tool, first use the repository skill at [.agents/skills/experience-investment/SKILL.md](.agents/skills/experience-investment/SKILL.md) (Codex) or [.claude/skills/experience-investment/SKILL.md](.claude/skills/experience-investment/SKILL.md) (Claude Code). Follow its shared decision lenses and review/delivery contract. Trigger automatically for significant new work; skip the full exercise for minor fixes. Pick visual form and technology from the specific visitor decision. The Michigan Snow Totals Visual V1 pilot is an example, **not** a site-wide page skin. Compare three materially different options and reject cloned layouts with only new colors, images or labels. When asked to implement, review then actually implement and verify; when asked for a proposal or review only, do not edit production.

Experience OS 2.0, Foundry, owning-repository rules, real-browser QA, source facts, accessibility, ads, canonical/Person and full CI remain authoritative. This skill introduces no public route or deployment dependency. Penpot stays explicitly opt-in; do not invoke it without a Penpot request. Extracted independent tool repos must adopt the skill separately.

## REA investigation skill: explicit owner request only (2026-11-21)

For a specific owner-authorized reverse-engineering investigation, use `.agents/skills/rea/SKILL.md` (Codex) or `.claude/skills/rea/SKILL.md` (Claude Code), together with `docs/REA_DEVELOPMENT_WORKFLOW.md`. REA is **not** part of automatic Experience OS, Experience Investment, Foundry, Penpot, review, or CI workflows. Loading the skill does not install the runtime. Do not register an REA MCP server, run setup, or install a dependency by default. The pinned one-off CLI is permitted only for the explicitly named, authorized target and supported operation. Independent tool repos require their own adoption.

## Penpot design: on-demand only

Only when Penpot is explicitly requested, use `.agents/skills/penpot-design/SKILL.md` (Codex) or `.claude/skills/penpot-design/SKILL.md` (Claude Code) and `docs/PENPOT_DESIGN_WORKFLOW.md`. The repository MCP URL is not a verified connection. Preserve owning-repository rules, Experience OS, Foundry, ads, SEO and CI gates. Never invoke Penpot automatically.

## EXPERIENCE_FOUNDRY — tool improvement cycle 0.3 (2026-11-08)

When asked to improve tools with **Experience Foundry**, read [`experience-foundry/README.md`](experience-foundry/README.md) and [`experience-foundry/docs/IMPROVEMENT_CYCLE.md`](experience-foundry/docs/IMPROVEMENT_CYCLE.md). For an existing tool, default to `improve`, not a planning-only packet: capture its authoritative source baseline, diagnose the unfinished visitor task, investigate three opportunities, compare three credible concepts, implement the selected improvement, and use `prove` to replay the same visitor scenarios before and after. `assess` reports the next unresolved action and rejects stale proof. **A generated packet, documentation, source link or green existing tests alone is not a demonstrated tool improvement.** The agent is responsible for research, credible design review and actual implementation; the CLI does not invent designs or prove visual originality.

Use `discover` for registry overlap and `plan` for preliminary research. `init`, `validate` and `build` remain available for noindex recipe previews; never force a recipe on a custom product. Replay adapters are reviewed local Node code, not sandboxed programs. Include all relevant source dependencies and do not claim broader journey coverage than the adapter exercises. Preserve existing evidence/rights/expiry safeguards, Experience OS 2.0, owning-repo boundaries, canonical/Person and ads. Run `tests/experience-foundry*.test.js`, dedicated browser acceptance and full repository CI. Distinguish demonstrated local behavior, browser/visual acceptance, deployment, public verification and measured visitor outcomes. Never auto-publish or claim outcome uplift from passing tests.

## CIRCLE TOUR — independent tool-network integration (2026-11-08)

When adding or releasing a new tool with possible Lake Superior geographic coverage, run `node scripts/experience-foundry.mjs connections --owner YOUR_REGISTRY_ID` and `node scripts/build-circle-tour-network.mjs --audit`. Only a reviewed, production-verified, explicit `circleTour` registry-node approval can cause automatic publication on the next site build. No geography-only guess becomes a live link. The Circle Tour bridge reads a generated static catalog, does not modify specialist tools or copy their engines, and leaves the original itinerary functional when catalog fetch fails. Changes to specialist code, ads, canonical URLs or extracted tool repositories require their own owner-approved work. See `docs/CIRCLE_TOUR_INTEGRATION_ARCHITECTURE_2026_11_08.md`; CI checks the artifact on every Circle Tour benchmark.

## PYTHON_INTELLIGENCE_OS_V1 — reusable scientific/analytical intelligence (2026-11-03)

**Automatic adoption:** Before substantial Python enhancements, forecasting, GIS analysis, simulation, optimization, data reconciliation, or other numerical-intelligence work anywhere in this tool network, read `design-systems/python-intelligence-os-v1/AGENTS.md`, `README.md` and `docs/QUALITY_GATES.md`. Compare Python against keeping existing JavaScript and using precomputed data; Python is not mandatory. Reject unlicensed, unvalidated, stale or unsafe models regardless of apparent visitor value. Existing Experience OS v1.2 governs visitor-facing experience; owning-repository science, deployment and complete CI rules remain authoritative. **Standardize the quality. Never standardize away the imagination.**

The first implementation is in the owning `izworskic/phenology-michigan` repository, not the mirrored main site. The Python OS package is a reusable governance system, not a new production route. See `design-systems/python-intelligence-os-v1/docs/PHENOLOGY_PILOT.md`.

## EXPERIENCE_OS_V1 — automatic experience research for visitor-facing work (2026-10-31)

**Version resolution for any bot:** “Experience OS”, “EXPERIENCE_OS_V1”, “v1.2” and “use Experience OS v1.2” refer to **one** canonical package at `design-systems/experience-os-v1/` on `main`. Unqualified requests use the active released main manifest (2.1.0 after reviewed policy merge); an explicit historical v1.2 request resolves to a verified immutable 1.2.1 revision, not a stale development branch. Read [canonical version resolution](design-systems/experience-os-v1/docs/VERSION_RESOLUTION.md); check in-flight PRs and owning-repo instructions before making changes. This root instruction does not automatically apply in independent tool repositories.

For **any new interactive visitor tool, substantial UI redesign, or new meaningful interaction**, automatically read [`design-systems/experience-os-v1/AGENTS.md`](design-systems/experience-os-v1/AGENTS.md) and its research, inspiration, patterns, technology decisions, lifecycle and QA scorecard **without waiting for the owner to remember a template name**. Write an evidence-backed experience brief and compare at least two approaches before a major build. Reuse `FIELD_GUIDE_V1` and `JOURNEY_ATLAS_V1` when applicable; preserve distinctive layouts and choose technologies only for proven user value. **Non-negotiable design acceptance: Standardize the quality. Never standardize away the imagination.** For substantial builds, require the [distinctiveness hard gate](design-systems/experience-os-v1/docs/QA_SCORECARD.md): show how the visitor decision, first-screen hierarchy, interaction, and editorial/visual identity differ materially from comparable existing tools. A generic cloned layout fails review even if the other QA checks are green. Verify real mobile/desktop browser behavior and capture transferable lessons. This is **not** a React/Rust/3D mandate.

**Priority and scope:** existing authoritative owning-repository instructions, safety, accessibility, map/data, ad, canonical/Person and CI rules still take precedence. Tiny fixes do not require a full new design brief. Independent extracted tool repositories do not inherit these instructions; see [cross-repository adoption](design-systems/experience-os-v1/docs/MULTI_REPO_ADOPTION.md) and add a pointer there by reviewed change. This package creates no production URL.

**V1.2.1 operational addition:** For substantial experience work, also read [V1.2 operating kit](design-systems/experience-os-v1/docs/V1_2_OPERATING_KIT.md), review [Gooseberry pilot lessons](design-systems/experience-os-v1/docs/GOOSEBERRY_PILOT_20261031.md), and maintain a release record with the non-overwriting scaffold and structural checker in `scripts/new-experience-os-v1.2.mjs` and `scripts/verify-experience-os-v1.2.mjs`. This does not replace the real browser, full repo CI, or post-deploy public verification. For small content fixes the original fast path still applies.

## Reusable Journey Atlas experience intelligence — 2026-10-30

When the owner asks **"Use JOURNEY_ATLAS_V1"**, **"use my Journey Atlas template"** or **"trip-aware field guide"**, first read [`design-systems/journey-atlas-v1/AGENTS.md`](design-systems/journey-atlas-v1/AGENTS.md), [`README.md`](design-systems/journey-atlas-v1/README.md) and the evidence/QA rules. It complements `FIELD_GUIDE_V1`: experience matching by shore, interest and qualitative time; source-linked alternatives; optional integration with the existing stop planner. Reuse verified specialist tools rather than duplicating their logic. No fake live access, unapproved ad changes, or new indexable duplicate route. Lake Superior reference: `/lake-superior-circle-tour/#journey-atlas`.

## Reusable photo-led Field Guide standard — 2026-10-26

When the owner asks **"use my Field Guide design standard"**, **"FIELD_GUIDE_V1"** or **"the Michigan Adventure Finder design"**, first read [`design-systems/field-guide-v1/AGENTS.md`](design-systems/field-guide-v1/AGENTS.md) and its referenced specification. The self-contained, versioned system includes accessible HTML/CSS/JS starter, photographed destination cards, credits/licenses, map fallback and QA benchmark. Apply the *experience principles*, not cloned text or duplicated cards. Do not modify the existing advertising stack without a separate explicit request. The source folder is not a public route and not a separate GitHub repository.

## Visitor Google Maps links, directions and source confidence (2026-11-16)

For any visitor map or location card, use [the visitor Google Maps standard](docs/VISITOR_GOOGLE_MAPS_STANDARD.md). Put a Google Maps location search beside interactive map focus when a public geographic reference is grounded, including a no-script HTML fallback for essential destination cards. A place search is not a driving direction. Only provide turn-by-turn navigation to an independently verified arrival or parking entrance with an authoritative source. Never route to natural-feature pins, unverified trail junctions, restricted facilities or moving AIS positions. Preserve official source links, closures, mobile and keyboard access, and the existing ads and SEO contracts.

# Working agreement for coding agents

## Search growth / revenue / Chris Izworski SERP handoff — October 9, 2026

For **any** search-growth, GSC, SEO, monetization, or national-tool-network development session, first read [`MILLION_IMPRESSIONS_PLAYBOOK.md`](MILLION_IMPRESSIONS_PLAYBOOK.md) and [`docs/GROWTH_SESSION_LOG.md`](docs/GROWTH_SESSION_LOG.md), then follow the existing search governance and owning-repository rules below. The owner-approved targets are **1,000,000 GSC Web impressions / 28 days**, **5% sitewide organic CTR (50,000 clicks / 28 days)** and growing **real revenue toward $20/day → $30/day → $50/day → $100/day → $300/day**, while preserving the Chris Izworski branded SERP/Person identity. These are targets, not measured achievements.

**Always leave an updated session-log handoff** with verified PR/commit/deploy status, whether GSC/AdSense data was available and its direction (never the figures; see Private growth data for agents), known regressions and exactly one concrete next action. No marketing or ranking uplift claims without dated evidence. This procedural pointer does **not** relax any CI, Search Strategy, SERP, ad, ownership or content-quality gate.

## Current operating mode — September 8, 2026

The owner retired all search experiments on September 2. `benchmarks/growth-experiments.json` is authoritative: `activeExperiments` is empty and the mode is **ship-and-observe**. Historical freeze lists and hold queues below document earlier decisions; they impose no current waiting period. Preserve winning utility, canonical ownership and factual accuracy, record changes, and observe comparable search windows without claiming causal uplift. A future freeze requires a new explicit owner-approved ledger entry.


This repo is the live personal hub for Chris Izworski. It auto-deploys to production
on merge to `main`. There is no staging step between a merge and real traffic.

Read this file before making any change.

## Ads: Auto ads by default (September 27, 2026)

Chris explicitly requested Auto ads across existing and future tools/pages, with
specific-page exceptions. `config/in-article-ads.json` is the compatibility-stable
central policy: `loaderMode: standard` uses Google's current publisher code;
`enabled: false` disables only our custom in-article placements. Do not re-enable
custom placement heuristics as a prerequisite for Auto-ad coverage.

Keep one loader in every eligible published content document, including generated
children. New independent tools must integrate the shared network loader in their
layout/build and register their production host. Run the final emitted-HTML coverage
check after generators and injection; use the network audit for live drift.

See `docs/AUTO_ADS_NETWORK.md` for the loss function, page exceptions, account
verification, onboarding and rollback. Do not claim code presence proves delivery,
site approval, or Auto ads enabled. Account-controlled formats and excluded areas
must be verified in AdSense. Keep ad-intent links/chips off per Chris's preference.

## 0. Extracted tool repositories are authoritative

This repository still contains deployment mirrors for some national tools and Isle Royale so
existing production URLs remain intact during routing cutover. **Do not develop those products
here.** Their authoritative implementation sources are:

- `izworskic/national-outdoor-core` — shared national geocode/location and freshness/source contracts
- `izworskic/national-outdoor-tools-hub` — national tools landing and navigation/search hubs
- `izworskic/national-aurora`
- `izworskic/national-rivers`
- `izworskic/national-frost`
- `izworskic/national-planting`
- `izworskic/national-fall-color`
- `izworskic/national-coastal-water`
- `izworskic/national-snowpack-melt`
- `izworskic/national-white-christmas`
- `izworskic/rocky-mountain-elk-rut-live` — Rocky Mountain elk-rut decision engine and source snapshots
- `izworskic/isle-royale-outdoors`

If work is requested on one of those products, make the implementation change in its owning
repository first. Changes in this repo are limited to site-shell integration, routing, canonical
URL preservation, deployment composition, or an explicit mirror sync. Never introduce new
tool-specific business logic into the mirror.

The current public paths remain canonical during the migration. Repo extraction is an
implementation boundary, not permission to change URLs.

## 0b. Merge gates (owner decision 2026-12-13)

GitHub requires no status checks on `main`; these written rules are the whole merge gate. Every
other instruction in this repository that says a check, label or receipt must pass before merge
means the blocking list below.

**Blocking (a merge waits for these):**
1. The `verify` job of `Agent branch verification` on the PR head: the repository tests (every
   tool's own tests), source checks, the blocking steps in `scripts/verify-gate-policy.mjs`, and
   the production build including the ads check (`verify-auto-ads-build`).
2. A path-filtered tool workflow that ran because the PR touched its files.
3. The owner's explicit merge authorization.

**Advisory (reported, never holds an owner-authorized merge):** `verify:all` steps outside the
blocking list (most `benchmark:*` and `audit:*` steps and `freshness`, printed as WARN and
ADVISORY), Vercel preview statuses, and review-depth labels, including critical, once the PR
says plainly what review was done. Authentication, secrets, access control, sensitive data and
destructive migrations still need independent review. Fix advisory failures when convenient; never hide them.

**Inherited red:** when a blocking step fails on a PR and the same step fails the same way on
`main`'s latest `Agent branch verification` run, the PR did not cause it. Say so in the PR with
both run links; the owner may merge it. Repairing `main` is still the next job (section 1b).

**Not merge gates (second pass, same day):** these cost agent time and, in the record, never
caught a bug that CI did not. Do them only when they help the work, and never hold a merge for them:
- Experience OS design steps: researching external experiences and comparing with external
  references, three alternative concepts, self-scored EVS and per-dimension ratings, and the
  five-second or blind first-screen assessment. A real phone and desktop look at the changed
  page, and any path-filtered browser workflow, still count.
- Independent or outside review. It is required only for authentication, secrets, access
  control, sensitive data and destructive migrations. Otherwise a short same-agent three-hat note
  in the PR body is the review, whatever the risk label.
- Exact-head receipt paperwork. The green CI run on the PR head is the receipt; no separate
  `engineering-review` marker comment or reviewer-identity record is needed.
- Live-site checks. The `public-audit` job and Sentinel read production, so they run after a
  merge to `main` to catch incidents; `public-audit` no longer runs on PRs.

**Vercel:** preview builds are off (`scripts/ignore-docs-build.mjs`); Vercel builds Production
from `main` only. CI builds and browser-tests its own copy of the site, so no gate needs a
preview URL. There is no branch-name opt-in: do not push to `preview/...` or any other branch
to get a Vercel build. A push to `main` that touches only
files the site never reads (docs, tests, `.github/`, agent and design-system folders, root
Markdown) skips the production build too; the list is in `scripts/ignore-docs-build.mjs`. The
read-only checks of the built pages run in CI as `npm run verify:built`, not inside the Vercel
build; the ads check stays in the build.

## 1. Full verification, once per release revision

```
npm run verify:all
```

For this repository, `Agent branch verification` runs this command on the PR head. Open a draft after targeted local checks (or state which cannot run); use exact-head GitHub CI as the authoritative full verification instead of mandating the same full local run before opening a PR. Do not mark release-ready or merge until all required checks pass. If GitHub CI cannot run, local results alone do not replace required GitHub checks. A full local run remains available for diagnosing failures, offline development or materially different environments; never repeat a successful equivalent run merely for another receipt.

That runs the repository tests, source verification, and every product/search
benchmark registered in `package.json`, including the site-wide search strategy
and holistic search-authority portfolio governance gates.

**Every blocking step must pass** (section 0b and `scripts/verify-gate-policy.mjs`). If one
fails, fix the cause or explain why the expectation itself should change; do not merge past a
red blocking step unless it is inherited red from `main` (section 0b). Advisory steps print as
WARN and are fixed when convenient.

The gate runs every step and prints every failure at the end, so one run gives you the
complete list; fix them all, then rerun once. (`npm run verify:all -- --fail-fast` stops at
the first failure if you want the old behaviour.) The step list is the `verify:all` script
in `package.json`; several benchmarks check that they are still named there, so add steps
there and never remove one to get green.

**Shallow clones cannot pass the gate.** The freshness step derives each page's date from
git history; on a `--depth 1` clone it would report hundreds of false mismatches, and the
stamper would rewrite every page to the wrong date. Both now refuse to run on a shallow
clone; the gate tries `git fetch --unshallow` itself and otherwise exits INCOMPLETE. If
your sandbox clones shallow, run `git fetch --unshallow` before anything else.

While you work, run `npm run verify:quick` (about 10 seconds). It runs only the checks
that most often turn `main` red: API `X-Robots-Tag`, every Tools card registered, the
creator-entity contract, and sitemap freshness. It is a pre-flight, not a substitute
for `npm run verify:all`. On a shallow clone it skips the freshness step and says so,
because freshness reads git history and reports false failures without it.

`benchmark:seo` (`scripts/measure-discovery.mjs`) is the brand guardrail. It
checks the title and creator identity for these priority pages (including the explicitly approved October 19 Michigan aurora query-first title, whose Person schema, canonical and visible byline must remain intact):

- `/soo-locks/`
- `/northern-lights-michigan/`
- `/great-lakes-gazette/`
- `/great-lakes-freighter-tracking/`

It also pins the canonical URL on those pages. Both checks exist because a
previous pass silently stripped the byline from all four.

## 1b. If `main` is red, fix `main` first

Check `main`'s latest `Agent branch verification` run before you start, and again before
you open or update a PR. If it is red, your first job is to find the failing check and fix
that, in its own small PR, before anything else. Do not stack feature work on a red
`main`: on 2026-10-02 `main` stayed red for 11 hours while six more commits landed on top
of it, and PRs such as #695 failed a gate they had not caused. A PR whose only red
blocking steps fail the same way on `main` is inherited red: record both runs and the owner may
merge it (section 0b); otherwise update it from `main` after the repair and rerun the gate.

## 1c. Registering a new tool

A new card on `/tools/` (`public/tools/index.html`) is not done until all of these land in
the same PR. Each one has failed `main` before when it was forgotten:

1. A node in `benchmarks/tool-network-registry.json`, plus at least one relationship so it
   is not stranded (`benchmark:tool-network`).
2. For a tool on a separate host (for example `phenology.chrisizworski.com`), its id in
   that host's `toolIds` in `benchmarks/creator-entity-contract.json`.
3. Any API route it adds sends `X-Robots-Tag` (`tests/api-contract.test.js`).
4. `node scripts/stamp-freshness.mjs --changed` after committing the edit, so the sitemap `lastmod`
   matches the page's `dateModified` for the pages this branch changed. A bare run restamps every
   lagging page on the site; do that only as its own PR. Run it on a full-history clone, never a
   shallow one.

`npm run verify:quick` checks all four in seconds.

## Search strategy operating system

Before any search-facing change, read `docs/SEARCH_STRATEGY.md`,
`docs/SEARCH_AUTHORITY_PORTFOLIO.md`, `benchmarks/search-strategy-governance.json`,
and `benchmarks/search-authority-portfolio.json`. Then check the current measured
state in `benchmarks/search-growth-engine-2026-08-15.json`, the experiment
ledger in `benchmarks/growth-experiments.json`, the canonical intent owners in
`benchmarks/tool-network-registry.json`, the owned-property graph in
`benchmarks/owned-domain-network.json`, and branded governance in
`benchmarks/name-serp-governance.json`.

The authority portfolio is the operating backlog. Every active tool/property
resolves to one of these actions: `PROTECT`, `PUSH`, `EXPAND`, `CONNECT`,
`REPAIR`, `BUILD_NEXT`, or `RETIRE`. Priority and permission are separate: a
high-opportunity page under a running experiment remains `PROTECT` until its
measurement window closes.

Use this order when deciding what to build or change:

1. Protect crawl/index/canonical integrity, factual accuracy, structured data and usability.
2. Protect active experiment windows.
3. Check the current portfolio action before touching the surface.
4. Improve meaningful-impression pages already near page one before creating adjacent keyword URLs.
5. Strengthen the existing canonical intent owner before creating a supporting page.
6. Create a new indexable URL only when it passes the new-canonical gate: distinct decision, documented evidence or unique utility, cannibalization safety, network fit, entity integrity, discovery and measurement.
7. Connect important pages into the contextual tool/authority network.
8. Reinforce the Chris Izworski entity and legitimate branded SERP occupancy without causing non-branded cannibalization.

Do not create doorway pages for keyword, city, county or date variants merely to
increase index count. A new canonical needs materially distinct user value.

Run both search governance gates for search-strategy work:

```
npm run benchmark:search-strategy -- --check
npm run benchmark:search-authority -- --check
```

Both are enforced by `npm run verify:all`.

## 2. Never weaken the name

"Chris Izworski" is the entity this whole site is built around. The branded
search objective is twofold: keep `https://chrisizworski.com/` as the strongest
candidate for position #1 when it is already winning, and earn as much
legitimate top-10, top-20 and top-30 result occupancy as possible with distinct
owned properties, controlled profiles and independent third-party authority.

`https://chrisizworski.com/chris-izworski/` remains the primary identity surface
for entity clarity, but do not force it to displace a winning homepage. It should
reinforce the canonical Person entity and add a distinct branded authority
surface.

This branded objective is intentionally different from non-branded query
ownership. For a subject query, preserve one clear canonical owner. For the
exact and close-name query family, multiple genuinely distinct Chris Izworski
surfaces are desirable when each has independent value. Do not create thin
clones, doorway pages or duplicate sites just to increase result count.

On every page, the name must survive in all three places:

1. **JSON-LD.** Every page carries a `Person` node whose `@id` is exactly
   `https://chrisizworski.com/#person`. Content pages reference it via `author`
   and `publisher`. Identity pages carry it as the subject. A bare
   `{"@id": "...#person"}` reference is **not enough on its own** — the node must
   also be defined in that page's graph, or the reference dangles.
2. **Visible byline.** Header brand link and footer `© <year> Chris Izworski`.
3. **`<title>`, when it fits.** See the length rule below.

Before changing any `<title>`, `<h1>`, canonical, indexability rule, internal
identity link, or JSON-LD block, check what the change does to both the canonical
Person signal and the branded-result footprint. Do not weaken a distinct useful
branded surface merely because another Chris-owned result also ranks for the
name.

The explicit branded occupancy targets live in
`benchmarks/name-serp-governance.json`. Treat them as a standing search goal,
not an excuse to violate the distinct-value or non-branded cannibalization rules.

## 3. Length rules

- **`<title>` ≤ 60 characters.** Google truncates around there. A byline that
  gets clipped is paid characters with zero brand benefit.
- **`<meta name="description">` ≤ 158 characters.**

Prefer shortening the descriptive middle over dropping the byline. The pattern
that works: pick the longest variant that still fits.

```js
const candidates = [
  `${base}: Waves, Water & Alerts | Chris Izworski`,
  `${base}: Waves & Water Temp | Chris Izworski`,
  `${base} | Chris Izworski`,
  `${base}: Waves & Water Temp`,
  base,
];
return candidates.find((c) => c.length <= 60) || base;
```

**Every page carries the byline (owner decisions, 2026-12-30).** Every indexable
page, tools and the pages under them alike, publishes `| Chris Izworski` at the end
of its `<title>`, as every tool page did in June 2026. Keep writing the query-first
title to fit 60 characters. When the byline does not fit inside that,
`scripts/complete-creator-titles.mjs` adds it to the built page, so a published
title can run past 60. Do not strip it, and do not shorten a working query-first
title to make room. Tools published by other apps follow the same rule in their
own repositories.

Query-first titles are welcome — "Soo Locks Schedule Today", "Northern Lights
Michigan Tonight", "How Deep Is Saginaw Bay?" all outperform a bare topic. Just
keep the byline when it fits, and keep the title consistent with the page's H1
and URL slug.

`benchmark:serp-length` enforces both limits on every page. Two things about it:

**It measures the rendered string, not the source.** `&amp;` is five characters
in the file and one on the SERP; `&#x27;` is six and one. Count what Google
renders or you will chase titles that were never over.

**Count before you rewrite.** Three "over limit" findings in the August 25 pass
were entity-encoding artifacts, not real overages. Measuring first is cheaper
than reverting.

## 4. Generated files

The 50 beach detail pages under `public/great-lakes-beaches/*/` are **generated**
by `scripts/generate-beach-pages.mjs`. Edit the generator and re-run
`npm run generate:beaches`.

The 10 ice pages under `public/michigan-ice/` are **generated** by
`scripts/ice/gen_site.py` (Python, run manually via `npm run generate:ice`; the
output is committed, so Vercel never needs Python). Titles, descriptions and the
`/michigan-ice` base path all live in `scripts/ice/gen_chrome.py` and
`gen_site.py`. The `BASE` constant and the hardcoded `href="/michigan-ice/..."`
strings must agree; there is an assertion at the bottom of `gen_site.py`.

Editing generated output files directly gets wiped on the next regeneration.

## 5. Pinned expectations to keep in sync

Titles are asserted in several places. Change a title and you must update all of
them in the same commit:

- `tests/growth-static.test.js`
- `tests/gazette-daily.test.js`
- `tests/freighter-tracker.test.js`
- `scripts/benchmark-growth.mjs`

`scripts/verify-source.mjs` hashes every page against a clean live snapshot. When
you intentionally change a page, add its route to the `intentionalChanges` Set.
If the route already has a pinned hash in `committedDriftHashes`, repin that hash
instead — that preserves drift detection for future unintended edits.

## 6. Additive by default

Do not rebuild or restructure existing tools. Add pages and blocks. If a change
removes content, links, or schema nodes, say so explicitly in the PR body with
before/after counts.

Watch specifically for:
- internal links into the `/chris-izworski-*` identity cluster (roughly 450 across the site)
- sitemap URL count
- third-party embeds: `loading="lazy"`, never `eager`

## 6b. Changing a page that is inside an experiment

`benchmarks/growth-experiments.json` and the per-experiment files record a
`status`, a `releaseDate` and an `evaluationWindow`. Before you decide a page is
untouchable, read those three fields, because they mean different things.

**`pending-clean-window` with `releaseDate: null` means the clock has NOT
started.** Nothing is being measured yet. This is the cheapest possible moment to
fix a defect: correct it now and the window opens on the corrected page, still
single-variable. Deferring a fix here buys nothing and costs a worse page for
28 days. On 2026-08-25 three descriptions were trimmed in exactly this state and
recorded under `preWindowContentChanges`.

**`status: running` with a live `evaluationWindow` means the clock IS running,**
and if the page carries a `freeze` list you must not touch anything on it. The
description, title and first answer are usually the treatment itself, so editing
them does not contaminate the measurement, it *replaces* the thing being
measured, and the 28 days are spent.

So the rule is not "never touch an experiment". It is:

| state | do |
| --- | --- |
| `pending-clean-window`, no release date | fix it now, record under `preWindowContentChanges` |
| `running`, page not in a `freeze` list | fix non-treatment defects, record under `midWindowContentChanges` |
| `running`, field is in the `freeze` list | wait for the window, and make the wait expire on its own |

**Before opening an experiment at all, check the power floor.** A page qualifies
for a CTR freeze only if its 28-day baseline clears BOTH 4,000 impressions and
80 clicks (`measurementProtocol.minimumBaselineImpressions` and
`minimumBaselineClicks`). Below that, a 28-day window cannot resolve even a 50%
relative CTR change, so freezing the page costs shipping speed and buys nothing.
Measured across all 21 experiments on 2026-09-01: only `/northern-lights-michigan/`
and `/soo-locks/` cleared it, while the rest needed between 2,229 and 77,988
impressions per arm against baselines of 30 to 5,479. For pages under the floor,
measure average position and impressions — far more data, and they move first —
or ship and watch rank.

**A window may be closed early when the remaining days cannot change the
decision.** Aurora was read at 18 of 28 days because the detectable difference
only moved from 0.44pp to 0.39pp over the remaining ten. Record `readType:
partial-window` with the elapsed days and the detectable difference at read time.
This is not licence to peek and stop when the number looks good: decide the read
date before you look at the data.

**Window length does not protect a seasonal or event-driven page.** Aurora
impressions are driven by geomagnetic storms and news cycles, fall pages by the
season itself. Check the daily impression curve for spikes before trusting any
aggregate, partial or complete. Waiting longer does not average that away.

That last row is the one worth getting right. `/tools/` has a 160-character
description against a 158 limit, and its window runs to 2026-09-21 with
`metaDescription` frozen. Two characters are not worth a 28-day measurement, so
it is exempt in `scripts/benchmark-serp-length.mjs` — but the exemption carries
`until: "2026-09-21"` and the gate starts failing on 2026-09-22. **Schedule the
fix, do not forgive it.** An exemption with no end date is just a hidden failure.

## 6c. Never let a gate see input that was not committed

Two wrapper scripts, `verify-source-with-circle-tour.mjs` and
`check-freshness-with-circle-tour.mjs`, rewrote page HTML, the sitemap and
`verify-source.mjs` itself on disk, ran the real gate against the doctored files,
then restored the originals in a `finally` block. `npm run verify:all` exited 0
while the real verifier exited 1 with seven failures, and eight routes were
exempted from drift detection with no declaration visible anywhere in the repo.
Both scripts are deleted. Do not reintroduce the pattern under any name.

If a gate fails on honest input there are exactly two legitimate moves:

1. **Fix the code** so the assertion passes.
2. **Fix the assertion** if it is measuring the wrong thing, in a commit that says
   so. The Circle Tour NOAA check was reading `index.html` after the water-level
   request had moved to `public/assets/lake-superior-circle-tour.js`. The product
   was correct the whole time; the gate was reading the wrong file. That is a
   one-line fix to the gate, not a reason to fake the input.

If a page legitimately differs from the live snapshot, declare it in
`intentionalChanges` **in the committed file**, where a reviewer can see it.

## 6d. A missing field is not a passing check

`stamp-freshness.mjs` used to `continue` past any page with no `dateModified`. A
page with no stamp can never be reported as stale, so removing the field removed
the page from the freshness system entirely. `/connect/` lost its `dateModified`
in a revert on 2026-08-24 and sat 14 days stale with every gate green.

The check now fails when a **sitemap-listed** page carries no `dateModified`.
Unlisted pages may still have none, because their `lastmod` has nothing to
disagree with.

Same class of bug in the sitemap sync: `SITEMAPS` listed three files while
`robots.txt` declared seven, so `sitemap-fall.xml`, `sitemap-manistee.xml` and
`sitemap-winter.xml` drifted unchecked, and `sitemap-winter.xml` shipped eleven
URLs with no `<lastmod>` at all. **If you add a sitemap to `robots.txt`, add it
to `SITEMAPS` in the same commit.**

When you write a check, ask what it does with an absent value. Skipping is the
wrong answer more often than it looks.

## 7. Open a PR, do not push to main

Merges are Chris's call. Link exact-head CI and the applicable acceptance evidence in one PR record (body or a clearly linked conversation comment); do not transcribe successful logs or duplicate the same receipt.

A push to `main` skips the PR gate: CI only reports after the change has already deployed
to production. Open a PR, link the exact-head `verify:all` CI result in the release record, and let the owner
merge. Most recent commits on `main` at the time this was written were direct pushes
rather than PR merges.

## White Christmas published-route release contract

The extracted White Christmas repo owns its content; this repo owns canonical shell routing and sitemap publication. **Never add a new White Christmas URL to a sitemap on the same unverified step that invents the route.**

For every new White Christmas hub, region, city, state, history, watch, or travel URL:

1. Build it in `izworskic/national-white-christmas` first.
2. Require a real backing file, matching canonical, owner `vercel.json` route family, owner route-manifest entry, and green owner CI.
3. Merge the owner PR and wait for the owner Vercel production deployment to report success.
4. Only then add the canonical route family and sitemap URL(s) here.
5. Nested White Christmas families must have explicit site-shell rewrites to the owner `index.html` files **before** `/national-tools/white-christmas/:path*`. The wildcard is fallback only and never satisfies the publish gate.
6. `npm run benchmark:extracted-routing` and the full `npm run verify:all` gate must pass before merge.

If the owner production deployment is not green, the sitemap change waits.

## /petoskey-wine/ (vendored static export)

`public/petoskey-wine/` is build output, not hand-edited source. The source lives in
`izworskic/petoskey-wine-region`, which builds as a Next.js static export with
`basePath: "/petoskey-wine"`. To update the section:

```bash
# in izworskic/petoskey-wine-region
npm run export:hub
cp -r out/. <hub>/public/petoskey-wine/
node scripts/build-petoskey-wine-sitemap.mjs   # in the hub
npm test
```

The one server dependency is `api/petoskey-route.js`, the road routing proxy the planner
calls at `/api/petoskey-route`. Everything else is static. Do not edit files under
`public/petoskey-wine/` directly; they will be overwritten on the next export.

## Optional REA investigations only on request
REA is available only when the owner explicitly requests REA for a specific investigation. Never install, register, start or invoke it automatically for research, design, or routine development. Read [the REA on-demand workflow](docs/REA_DEVELOPMENT_WORKFLOW.md) before a pinned one-off CLI invocation. Preserve licensed access, observed evidence, original implementations, owning repository, Experience Investment, browser, ads, SEO and CI checks. Otherwise continue with ordinary tools.

**Experience OS creative acceptance:** Active-agent white/black/red three-hat review is the default for eligible low/moderate/high creative risk; independent escalation for critical risk, unresolved material uncertainty, insufficient evidence/competence or stricter owning-repo requirements. Separate creative and engineering judgments may share the agent and evidence. Same-agent first-screen assessment is not blind. Keep applicable EVS/vetoes, real browser/source evidence, exact-head receipts, CI and owner merge authorization; critical governance cannot approve itself; the owner-authorized Visual Discovery policy changes reviewer eligibility only.
