# Shared agent operating contract

All agents (ChatGPT/Codex, Claude Code, Gemini CLI, Copilot) must read this file and its mandatory [AGENT_CAPABILITY_POLICY.md](AGENT_CAPABILITY_POLICY.md) companion in full, then [Portfolio constitution](docs/PORTFOLIO_CONSTITUTION.md), [Product Engineering OS](docs/PRODUCT_ENGINEERING_OS.md), [OS registry](docs/OS_REGISTRY.md), and the applicable owning-repo rules. Missing sources are NOT VERIFIED. The [universal execution contract](docs/UNIVERSAL_AGENT_EXECUTION.md) is a candidate aid, not permission or a substitute for gates.

Begin every change with change-intake, green main, scope and proportional routing. Private analytics and credentials never enter public commits, PRs, comments, logs or artifacts. Read private data only under explicit task authorization. No direct main push, auto-merge, new paid service or automatic opt-in tools. Preserve all existing identity, search, ads, privacy, ownership, scientific, browser and release gates.

## Start here: where each job starts (2026-12-03, v3)

Many folders here call themselves an OS. This table is **navigation only**: for each job it names where to start reading and whose process runs it. It does not restate, shorten or replace any requirement. Each linked document says in full what it requires, and every gate in Part B *Proportionality*, `change-intake` and this file still applies. Inventory: [`docs/OS_REGISTRY.md`](docs/OS_REGISTRY.md). Detailed routing: Part B sections 2 and 6 of [`docs/PRODUCT_ENGINEERING_OS.md`](docs/PRODUCT_ENGINEERING_OS.md).

**First, for every job that changes the repository:** run the `change-intake` skill before any other work (it covers a red `main`, open PRs on the same tool and the PR caps); check who owns the code (section 0 below); then size the change with Part B *Proportionality* (Small or Substantial).

| The job | Start with | Then read |
| --- | --- | --- |
| A live page, API or tool broke after a deploy | `incident-rollback` skill | Part A *Guards* |
| A page loads but its live data stopped updating | `freshness-watch` skill | Part A PROTECT play |
| `main` is red (CI, or a failed deployment) | AGENTS section 1b, in its own authorized scope | Part A *Guards* (a red deployment is an incident) |
| Choosing what to work on for traffic or revenue | The October 9 handoff note below (read the playbook and session log first), then Part A *The weekly loop* and `docs/GROWTH_QUEUE.md` | The Ship step follows the rows below for its size |
| A new tool, whether proposed, chosen or requested by name | Part A stop rules and EXPAND, then `opportunity-scout`, then the `experience-investment` skill (PROPOSE for a proposal) | `search-demand`; Experience OS v1.2.1 `AGENTS.md` work order; section 1c registration; Python Intelligence OS for any engine |
| A new page or guide that is not a tool | Part A EXPAND criteria | The *Search strategy operating system* section below (new canonical URLs) |
| Refreshing, redesigning or substantially improving an existing tool | `experience-investment` skill, which hands existing-tool execution to Experience Foundry `improve`, `assess`, `prove` | Experience OS v1.2.1 `AGENTS.md`; section 6 *Additive by default* |
| Analytical work: forecast, model, GIS, simulation, data reconciliation | Python Intelligence OS `AGENTS.md` | Part B section 6 recipes (examples, not mandatory packs) |
| An answer that is numerically wrong | Part B *Decision routing*: fix the engine or source contract first, select the matching intelligence skill and compare an actual baseline | Python Intelligence OS when the fix is substantial analytical work |
| A Small change | Part B *Proportionality*, Small, as written there | Playwright for any interactive or map change; the *Search strategy operating system* section below for any search-facing change |
| Reviewing a pull request | `change-intake` skill, section 3 (risk-tiered review, exact-head receipt) | Part B *Provider-neutral review* |
| Design review or proposal, no build | Part B section 2, REVIEW or PROPOSE mode | `experience-investment` REVIEW or PROPOSE for substantial work |
| Merging or releasing, once the owner says merge | Part B section 2, RELEASE mode | Part A *Two agents, one queue* (merge only on the owner's word, then verify live) |
| Measuring results | Part B section 2, MEASURE mode | *Private growth data for agents* below |
| Writing or editing an agent skill | `skill-eval` skill | *Skill lint* section below |
| Changing an OS or governance document | `docs/OS_REGISTRY.md` section 3 | Update the registry in the same PR when a system changes |
| Field Guide V1, Journey Atlas V1 | Their `AGENTS.md`, used inside the lead process when the visitor job fits | They never replace the lead process |
| Visual V1 | A Snow Totals pilot, not a default skin | CLAUDE.md |
| Penpot, REA, Stitch, Agent Browser | Explicit owner request only | Their skill files, and workflow docs where they exist |

A task with two parts follows one row per part, for example Python Intelligence OS for a new tool's forecast engine and `experience-investment` for its visitor design. "Use every skill" means screen the catalog for relevance (Part B section 2), not run every skill.


## Mandatory capability-specific policy

Read [AGENT_CAPABILITY_POLICY.md](AGENT_CAPABILITY_POLICY.md) in full; all prior capability and privacy rules remain in force.

## Direct capability discovery (mandatory companion supplies full rules)

- EXPERIENCE_OS_V1: automatically use [Experience OS](design-systems/experience-os-v1/AGENTS.md) and `experience-investment` for substantial new tools and redesigns; Foundry for existing-tool improvements. One canonical main package, latest compatible 1.2.x release (1.2.1); see [VERSION_RESOLUTION.md](design-systems/experience-os-v1/docs/VERSION_RESOLUTION.md). Use `scripts/new-experience-os-v1.2.mjs` and the existing release checks when applicable.
- Playwright: [.agents/skills/playwright-browser-qa/SKILL.md](.agents/skills/playwright-browser-qa/SKILL.md) for significant interactive/map work; actual browser proof, not static tests alone.
- Agent Browser is opt-in: [.agents/skills/agent-browser-qa/SKILL.md](.agents/skills/agent-browser-qa/SKILL.md); no automatic installation.
- Penpot design: on-demand only. Only when Penpot is explicitly requested, consult its skill and workflow; no default invocation.
- REA: explicit owner request only for the named investigation. Read `.agents/skills/rea/SKILL.md` or `.claude/skills/rea/SKILL.md`; never auto-install or run.
- Opt-in specialist skills: editorial-diagrams, design-reconnaissance, interactive-2d-scenes, public-data-scout, stitch-concept-review. Stitch remains explicit-only.
- HUGGING_FACE_CAPABILITIES: ml-justification and hf-hub-research; bounded research only.
- Web quality: web-quality-audit, web-quality-performance, web-quality-core-web-vitals, web-quality-accessibility, web-quality-seo, web-quality-best-practices. Select relevant checks.
- Full mandatory policy for these and all other capabilities remains in AGENT_CAPABILITY_POLICY.md. In particular, read its **Private growth data for agents** section before any authorized analytics task.

# Working agreement for coding agents

## Search growth / revenue / Chris Izworski SERP handoff — October 9, 2026

For **any** search-growth, GSC, SEO, monetization, or national-tool-network development session, first read [`MILLION_IMPRESSIONS_PLAYBOOK.md`](MILLION_IMPRESSIONS_PLAYBOOK.md) and [`docs/GROWTH_SESSION_LOG.md`](docs/GROWTH_SESSION_LOG.md), then follow the existing search governance and owning-repository rules below. The owner-approved targets are **1,000,000 GSC Web impressions / 28 days**, **5% sitewide organic CTR (50,000 clicks / 28 days)** and growing **real revenue toward $50/day → $100/day → $300/day**, while preserving the Chris Izworski branded SERP/Person identity. These are targets, not measured achievements.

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

## 1. Run the full gate before you open a PR

```
npm run verify:all
```

That runs the repository tests, source verification, and every product/search
benchmark registered in `package.json`, including the site-wide search strategy
and holistic search-authority portfolio governance gates.

**Every gate must pass.** They are merge gates, not advisory output. If any one of
them fails, fix the cause or explain why the expectation itself should change —
do not merge past a red gate.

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
of it, and PRs such as #695 failed a gate they had not caused. A PR whose gate is red
because `main` is red is not finished and not mergeable; update it from `main` after the
repair and rerun the gate on the resulting SHA.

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

Merges are Chris's call. Put the gate results in the PR body.

A push to `main` skips the PR gate: CI only reports after the change has already deployed
to production. Open a PR, include the `verify:all` result in the body, and let the owner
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
