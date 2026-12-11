# Experience Brief (Experience OS 2.1) — NY Thruway & Mario Cuomo Bridge Toll Calculator 2026 (`G-105`)

- **Canonical URL:** `https://chrisizworski.com/ny-thruway-tolls/`
- **Date:** 2026-12-11
- **Status:** Experience OS 2.1 substantial redesign (`IMPLEMENT`)
- **Voice Guide:** *Sharp Northeast Corridor Co-Pilot* — exposes the invisible cashless +75% Non-NY E-ZPass / Tolls by Mail markup and Eastbound-only Gov. Mario M. Cuomo Bridge collection in five seconds flat.

## 1. Visitor Job, First-Screen Decision & Differentiation
- **Primary decision:** How much will my drive on I-90 / I-87 or the Mario M. Cuomo Bridge cost with a New York E-ZPass versus an out-of-state E-ZPass or Tolls by Mail invoice — and how many trips per year justify getting a NY E-ZPass tag?
- **Closest 2 internal tools compared:**
  1. `https://chrisizworski.com/pennsylvania-turnpike-tolls/` — uniform distance-based Open Road Tolling dropdown without an interactive route strip or annual breakeven planner.
  2. `https://chrisizworski.com/ezpass-states-compatibility/` — state-by-state interoperability lookup rather than a visual fare-differential & payback bench for NY Thruway gantries.
- **How this redesign differentiates (`>= 2` dimensions):**
  1. *Geographic / visual identity:* Highway-signage deep navy + interstate green + Thruway amber palette featuring an interactive **SVG I-90 / I-87 Corridor Strip** (`Buffalo -> Rochester -> Syracuse -> Albany -> Woodbury -> Cuomo Bridge -> NYC`) synced bidirectionally with corridor selector cards.
  2. *Decision bench:* Side-by-side **Visual Toll Ratio Bars** illustrating the +75% Non-NY/Mail differential plus an interactive **Annual NY E-ZPass Savings Slider** (`1–50` trips/yr) quantifying yearly cash savings.

## 2. External References (Checked 2026-12-11)
1. **NY State Thruway Authority — Cashless Toll Schedule & Calculator (`https://www.thruway.ny.gov/travelers/tolls/calc/index.html`):** Confirms Class 2L passenger baseline, +75% non-NY E-ZPass / Tolls by Mail rate differential, and Mario M. Cuomo Bridge one-way Eastbound/Southbound collection.
2. **E-ZPass New York Service Center (`https://www.e-zpassny.com/en/about/plans.shtml`):** Documents tag eligibility and Thruway NY commuter/resident pricing plans vs. out-of-state tags.

## 3. Three Distinct Concepts & Technology Fit Review
- **Concept A (Selected) — *I-90 / I-87 Interstate Corridor Strip & Breakeven Bench*:** Interactive schematic SVG corridor + visual fare spread bars + annual trips savings slider + `data-crossing-bookmarks` return loop.
- **Concept B (Rejected) — *Plain Route Dropdown (v1)*:** Indistinguishable from other toll calculators.
- **Concept C (Rejected) — *50x50 Exit Pair Matrix*:** Unreadable on 360px/390px phones.
- **Technology Fit:** Pure semantic HTML, responsive CSS, inline SVG corridor map, existing `NyThruwayEngine`, and shared `crossing-bookmarks-widget.js` (`data-no-ads`).

## 4. State Matrix
- **Initial:** Full `Buffalo -> Albany (I-90)` leg active on the corridor strip, visual spread bars `$12.85` vs `$22.49`, annual savings preview populated.
- **Interactive (`A -> B -> A`):** Switching `Buffalo–Albany -> Cuomo Bridge -> Buffalo–Albany` updates highlighted SVG route leg, one-way round-trip rule (`$7.25 / $12.69` in 2026 and `$7.75 / $13.56` on Jan 1, 2027 via `dated-facts.js` both ways vs `2x`), I-87 southbound Cuomo inclusion, and annual savings accurately.
- **No-JS Fallback:** Complete 2026 NY Thruway Class 2L Reference Fares table and FAQs remain readable and useful with JS off.
