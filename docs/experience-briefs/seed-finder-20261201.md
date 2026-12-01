# Experience brief and release review: Seed Finder (/seed-finder/)

- Date / owner: 2026-12-01, Chris Izworski (owner request: "search for a seed or a type and it pulls up all the kinds, and you can compare and contrast against all the digital, online seed companies").
- Owning repository / canonical: `izworskic/chrisizworski-com`, `https://chrisizworski.com/seed-finder/`, PR #2093 (branch `feat/seed-variety-finder`). Companion: PR #2091 `/seed-catalogs/` (print catalog requests), a separate tool and PR.
- Mode: IMPLEMENT (new tool, built after the owner said "Go"). Experience Investment, Experience OS v1.2.1 and the Product Engineering OS routing apply. Growth play: EXPAND, owner-requested, so the Part A stop rule on new tools does not block it.
- Scope: one static page, one browser script, a weekly GitHub Actions harvest that writes JSON to the isolated `seed-finder-data` branch. Non-goals: buying through the site, affiliate links, shipping totals, reviews, saved lists.
- Research checked: 2026-12-01 (sources below).
- State matrix: section 5 (the tool has one answer surface, so the matrix is short).
- Release record: [`seed-finder.release.json`](seed-finder.release.json).

## 1. Visitor question and decisive action

A home gardener ordering seed for next season knows a variety they want (Cherokee Purple, Jimmy Nardello) or a crop (pepper). The question is **which online store sells it, and what does it cost per seed there?** The first useful answer is one table per variety: every store listing side by side, cheapest per seed first, with packet price, seed count, days to maturity, organic, heirloom or hybrid, and stock. The decisive action is the store link in the row, which opens that store's own product page.

Why this site: the hub already runs gardening decision tools and has no store affiliation. No existing hub page owns "compare seed prices"; the network registry had no node for it.

## 2. Inputs, evidence and data contracts

| Displayed claim | Source and rights | Kind | Time and max age | Unknown or failure behavior |
| --- | --- | --- | --- | --- |
| Price, sizes, stock per listing | Each store's public product feed: Shopify `/products.json`, WooCommerce Store API, Johnny's public product pages. Facts only, every row links to the store's own page; no images or descriptions copied | Observation (store-published) | Read weekly, Monday 09:41 UTC; shown with the read date. Stale after 14 days | Over 14 days: amber line saying how old the prices are. Load failure: plain message, static store list stays |
| Seeds per packet | Variant label, store tag, description "Packet: N seeds", or Baker Creek product page | Observation | Same read | Not stated: "not stated", and no per-seed figure. A packet count is never given to a size sold by weight |
| Price per seed | Computed from the cheapest in-stock size with a stated count | Derived | Same read | n/a when no count. Sold-out sizes stay listed and marked but never set the headline |
| Days to maturity | Store tag or description; germination intervals removed first | Observation, parsed | Same read | Blank when absent |
| Organic, heirloom, hybrid | Title, tags, store-wide heirloom stores (Baker Creek, Annie's) | Store label | Same read | Not shown when absent |
| Same variety across stores | Name matching after removing crop and packaging words | Editorial (algorithm) | Each read | Page says spelling can split one variety into two rows |
| What may be read | Each store's robots.txt, checked before every read | Store rule | Each read | Disallowed feed is skipped and logged; product pages disallowed turns off page seed counts only |

Robots.txt checked by hand on 2026-12-01 for the two largest sources: rareseeds.com (Shopify defaults, `/products.json` and `/products/` not disallowed, no crawl-delay) and johnnyseeds.com (disallows `*q=`, `/cart*`, QuickView; category `?sz=` and product `.html` pages allowed). The other 17 are now checked automatically by `scripts/seed-finder/robots.mjs` on every run.

## 3. Outside examples (checked 2026-12-01)

| Reference | What a visitor can do | Lesson | Must not copy or assume |
| --- | --- | --- | --- |
| [Mother Earth News Seed and Plant Finder](https://www.motherearthnews.com/find-seeds-plants/) | Type a variety, get a list of links to companies that carry it (500+ catalogs, a custom search engine) | Variety-first search is the right entry. Links alone leave the visitor opening every store to compare price and count | Its company list. Our coverage is 19 stores and says so |
| Pick A Carrot (described on [Farm Hack](https://farmhack.org/node/827)) | Search a variety, compare source, availability, days to maturity, OP or hybrid, price and "seeds per dollar" | Closest prior design. Per-seed comparison is what growers wanted | The site did not answer an automated fetch on 2026-12-01: status NOT VERIFIED, likely inactive |
| [SeedLinked](https://seedlinked.com/) | Compare and buy across about a dozen companies, filter by grower-rated traits | Trait filters help choose a variety; a marketplace sells | Reviews and checkout are out of scope; it does not show side-by-side per-seed prices for one variety |

Experience OS patterns used: comparison bench (DECISION_LENSES "Which is better for me?"), shareable URL state, honest unknowns. Anti-patterns avoided: arbitrary scores, decorative imagery, uniform card grids, spinners that never resolve.

## 4. Two concepts

**A. Comparison bench (selected).** First phone screen: one search box, crop chips, five filters, a dated status line. A variety search returns one table per matching variety, a row per store listing, cheapest per seed first; a crop search returns a ranked variety table (most widely sold first) where each name opens its comparison. Filters change rows in place. Desktop keeps the same single column with a wide table. Failure: plain status message plus the static store list. Cost: small, static page plus one JS file and the existing data-branch pattern.

**B. Order planner.** The visitor builds a wish list of varieties and the tool says which store (or two-store split) fills most of it at the lowest total. First screen is an empty list with an add box. Higher value for a big order, but it needs every store's shipping rules and minimums, which are not in any feed, change often and would have to be typed and kept by hand. A wrong total is worse than no total. It also needs saved state. Rejected for v1. Recorded as the next investment once a saved list exists (see return contract).

Selection: A answers the owner's stated job with data the stores publish. B depends on unpublished shipping data.

### Distinctiveness (two closest site tools)

Screenshots at 390 px, same session: `artifacts/seed-finder-browser/start-390.png`, `compare-heirloom-variety-matchmaker-390.png`, `compare-seed-catalogs-390.png` (in the CI artifact for this PR).

| | Seed Finder | Heirloom Variety Matchmaker | Seed catalogs (#2091) |
| --- | --- | --- | --- |
| Decision | Where to buy a variety I already chose, and at what price per seed | Which varieties suit my space and season | Which companies will mail a print catalog |
| First screen | Search box and chips; answer is a sortable-by-rank table | Recommendation cards from garden conditions | Count of free catalogs, filter chips, company list |
| Interaction | Free-text search, crop chips, five filters, `?q=` link | Condition form, three screened picks | Filter chips over a fixed list |
| Evidence | Weekly store prices, per-seed math, stock | Editorial screening | Company pages, weekly request-page check |

Shared on purpose: the Freighter View Farms garden header and type, link colors, status-line vocabulary. Different on purpose: decision, information hierarchy (a data table, not cards) and interaction (search, not a form or chip filter). Gate: **PASS**.

## 5. Interaction contract and state matrix

Stable state: the query string `q` (in the URL) plus five filter checkboxes. One answer surface (`#finder-results`), so map, photo and card-sync rows are N/A.

| Scenario | Action and keyboard | Expected answer | Observed (local Chrome, fixture data) |
| --- | --- | --- | --- |
| Initial load, JS | Open page | Status names store count and read date; chips; "sold by the most stores" list | PASS at 360, 390, 768, 1440 |
| Variety | Type "cherokee purple", Enter | One table, 3 listings, "Price per seed runs from 14¢ to 25¢", sold-out row marked, URL `?q=` | PASS |
| Sizes | Open "2 sizes" | Each size with price, per seed, and "sold out" where it applies | PASS |
| Filters | In stock, then Organic, then clear | 3 → 2 → 1 → 3 rows | PASS |
| A → B → A | Chips Tomato, Pepper, Tomato | Heading and input follow the last click | PASS |
| Slow earlier search | Tomato answers 1.5 s late, pepper asked last | Pepper stays | PASS (fails on the pre-fix code) |
| Deep link and keyboard | Open `?q=Sungold`; focus box, type, Enter; Tab | Answer opens from the link; focus moves to the next control | PASS |
| Unknown word | "xyzzy" | "No variety matches" message | PASS |
| Stale data | Read 30 days old | Amber line "These prices are 30 days old" | PASS |
| Failed data | index.json returns 500 | "The price data did not load", static store list of 19 stays | PASS |
| No JavaScript | JS off | Explanation, method section, 19 store links | PASS. Limitation: no search without JS |
| Missing map tiles, photos | N/A | The tool has no map and no photographs | N/A |

Automated accessibility: axe-core 4.10 (WCAG 2.0 A to 2.2 AA tags) on real harvested data at 390 px, variety and crop views. First run found 12 contrast failures on sold-out rows (opacity .55). Fixed by using the muted text color; rerun: 0 violations.

## 6. Composition

- 360/390 px: heading, one-line purpose, search box and Compare button in the first screen; chips and filters follow. Tables scroll sideways inside their own box (no page-level horizontal scroll, asserted), and the store column stays pinned so the store name is visible beside price and notes.
- 768 and desktop: same order, filters on one line, table fits without scrolling at 1440.
- No photography: the answer is prices and counts, and a stock seed photo would add nothing true. No map.
- Motion: none (smooth scroll respects reduced motion through the browser).

## 7. Technology fit

| Option | Decision | Reason |
| --- | --- | --- |
| Semantic HTML and scoped CSS | Keep | Static page, indexable explanation, no-JS store list |
| Browser JavaScript | Keep | Search, filters and URL state change the answer; about 9 KB unminified, no framework |
| Node (GitHub Actions, build time) | Keep | Harvest and parsers run weekly in Actions, tested with `node --test`; no visitor-time server |
| Vercel function or API route | Reject | Data is static between weekly reads; a function would add invocations for nothing |
| Python | Reject | No analysis a Node parser cannot do; one language for parser and tests |
| Rust/WASM, Java | Reject | No CPU problem: filtering 2,000 rows in the browser is instant |

Measured: index.json 71 KB and the largest crop file (tomato) 91 KB transferred, gzip, from raw.githubusercontent.com (`cache-control: max-age=300`, CORS `*`), measured 2026-12-01. Crop files load only when needed. Field Core Web Vitals: NOT MEASURED. Revisit if a crop file passes 250 KB gzip (split by first letter) or the store count doubles. Rollback: revert the PR; the data branch can stay, nothing reads it.

Vercel cost: 0 functions, 0 cron, 0 scheduled builds. The data branch is skipped by `scripts/ignore-docs-build.mjs` (guarded by `tests/deployment-cost-controls.test.js`). One normal preview build per push to the PR.

## 8. Return contract

The changing state is real: prices and stock change weekly through catalog season (November to April). Trigger: a gardener comes back when a wanted variety was sold out or before the next order. What changes: the dated weekly read. What the visitor saves today: nothing; the `?q=` link reopens the same comparison. No feature this PR. Next candidate: a saved variety list on the device (my-spots-offline pattern) that shows what came back in stock, then concept B's order view if shipping rules can be sourced. Return measurement: NOT MEASURED.

## 9. Freshness contract

| Field | Value |
| --- | --- |
| Feed | `https://raw.githubusercontent.com/izworskic/chrisizworski-com/seed-finder-data/seed-finder/index.json` |
| Newest timestamp | `generatedAt` |
| Cadence | weekly (Monday) |
| Stale after | 14 days; the page labels it |
| Writer | `.github/workflows/seed-finder-harvest.yml`, main only |
| Sentinel | Proposed `feeds.js` entry for `izworskic/portfolio-sentinel`: `{ id: 'seed-finder-index', url: <feed>, owners: ['chrisizworski.com/seed-finder'], kind: 'json', minBytes: 50000, must: '"generatedAt"', maxAgeH: 336 }`. NOT REGISTERED: needs its own PR in that repository |

## 10. Scorecard (observed, local browser and source; production not yet live)

| Area | Weight | Score | Evidence |
| --- | ---: | ---: | --- |
| Visitor decision | 25 | 4 | Direct per-seed answer and store link; crop and variety journeys work. Missing: shipping and order totals, which decide many real orders |
| Distinct experience | 15 | 4 | Comparison bench differs from both neighbors in decision, hierarchy and interaction; shares the garden shell on purpose |
| Causal interaction | 15 | 5 | Search, chips and filters change the table; URL state; A→B→A and slow-search race tested |
| Truth and provenance | 15 | 4 | Dated read, store link per row, per-seed only with a stated count, stock-aware headline, stale and failed labels, robots gate. Name matching can split or merge varieties, disclosed on the page |
| Visual execution | 10 | 4 | Readable hierarchy and tabular figures; no imagery by choice |
| Mobile and accessibility | 10 | 4 | Four widths, keyboard, pinned store column, axe 0 violations after fix. No-JS view has store links but no search |
| Performance and failure | 5 | 4 | 71 KB + 91 KB gzip measured, no functions, failure and stale states. Field CWV NOT MEASURED |
| Integration and site | 5 | 5 | Canonical, Person JSON-LD, Tools card and ItemList in visible order, sitemap, registry node and two relationships, garden hub link, hub search corpus |

Weighted total: **84/100**, every area at 4 or 5, hard gates below pass or are marked. This is **below the Experience OS release expectation of 90**. The gap is in the visitor decision (no order total) and truth (name matching). The owner decides whether to merge at 84 with those limits stated, or to fund the next step first.

Hard gates: 1 source truth PASS; 2 routes N/A; 3 images N/A (none); 4 no-JS answer PARTIAL (explanation and store links, no search); 5 maps N/A; 6 keyboard PASS; 7 widths PASS; 8 ads, Person, canonical unchanged PASS (the page carries no ad code of its own; Auto ads arrive through the shared build step `scripts/build-network-ads.mjs`, as on other hub tools, and `verify-auto-ads-build` runs in the build); 9 full CI: see PR; 10 evidence: this file and the CI artifact; 11 connected state PASS (single surface); 12 media N/A; 13 units PASS (cents shown, dollars stored); 14 release stages below; 15 distinctiveness PASS; 16 motion N/A.

## 11. Release stages

- Implemented: PR #2093. Verified: exact-head CI pending at time of writing. Deployed, live verified: NOT VERIFIED (not merged). Visitor outcome: NOT MEASURED.
- After merge: open `https://chrisizworski.com/seed-finder/?q=Cherokee%20Purple` in a real browser and confirm the table renders from the production data branch, then record it here.

## 12. Lesson for the next builder

Read a store's own public product feed (Shopify `products.json`, WooCommerce Store API) instead of scraping HTML, check robots.txt in code on every run, and compute the headline from purchasable sizes only. Avoided: letting a sold-out size or a description's packet count set a comparison price; both looked right in tests built from in-stock fixtures and were caught by review.
