# Experience Brief (Experience OS 2.1) — Home Generator Wattage & Backup Power Sizing Calc (`G-104`)

- **Canonical URL:** `https://chrisizworski.com/generator-wattage-sizing-calculator/`
- **Date:** 2026-12-11
- **Status:** Experience OS 2.1 substantial redesign (`IMPLEMENT`)
- **Voice Guide:** *Practical Emergency-Preparedness Director & Electrician* — crisp watt/volt numbers, safety-first CO/backfeed warnings (`>= 20 ft` outdoors, UL transfer switch/interlock required), zero fluff.

## 1. Visitor Job, First-Screen Decision & Differentiation
- **Primary decision:** Which generator wattage tier (3.5kW / 5.5kW / 7.5kW / 10kW+), inlet amperage (`30A` vs. `50A`), and 24–72h fuel stash do I need so my furnace, well pump, sump pump, and fridge actually start without tripping the breaker?
- **Closest 2 internal tools compared:**
  1. `https://chrisizworski.com/lawn-fertilizer-seed-calculator/` — straightforward numeric form calculation rather than simultaneous running-vs-surge peak constraints across discrete circuits.
  2. `https://chrisizworski.com/heating-cooling-degree-days-by-zip/` — multi-day climate energy tracker rather than instantaneous circuit-breaker electrical sizing.
- **How this redesign differentiates (`>= 2` dimensions):**
  1. *Composition & visual identity:* Dark charcoal/amber electrical sub-panel theme with an above-the-fold **Dual-Track SVG/CSS Load Meter Bar** showing both steady running watts and maximum motor starting surge against 3.5kW / 5.5kW / 7.5kW / 10kW+ tier markers.
  2. *Interaction model:* 4 one-tap **Outage Scenario Presets** (*Winter Ice Storm*, *Rural Well & Sump*, *Summer Fridge + AC*, *Full 50A Home*) plus tactile `>= 44px` breaker toggle cards (`120V` / `240V` badges), a **24h / 72h Gas vs. 20-lb Propane** planner, and an explicit **Staggered-Start Surge Tip** when multiple motors are active.

## 2. External References (Checked 2026-12-11)
1. **Ready.gov — Power Outages (`https://www.ready.gov/power-outages`):** Emphasizes disconnecting appliances, keeping generators outdoors away from windows/doors, and separating continuous load from surge loads.
2. **U.S. CPSC — Carbon Monoxide & Portable Generator Safety (`https://www.cpsc.gov/Safety-Education/Safety-Centers/Carbon-Monoxide-Information-Center`):** Grounds mandatory `>= 20 ft` outdoor operation and transfer-switch/interlock backfeed prevention adjacent to sizing results.

## 3. Three Distinct Concepts & Technology Fit Review
- **Concept A (Selected) — *Live Sub-Panel & Dual-Track Surge Meter*:** Visualizes steady vs. peak starting surge instantly above clickable circuit breakers and outage presets.
- **Concept B (Rejected) — *Generic Checkbox Stack (v1)*:** Plain checkboxes with static text summary.
- **Concept C (Rejected) — *Multi-Step Wizard*:** Slows comparing `30A` vs. `50A` load shedding interactively.
- **Technology Fit:** Pure CSS Grid/Flexbox + lightweight DOM updates + inline meter SVG; deterministic math runs synchronously with zero external API calls.

## 4. State Matrix
- **Initial:** Pre-loaded *Winter Ice Storm* essential circuits (`2,800W` run / `4,800W` surge, `3.5kW` / `30A L14-30`) immediately visible above the fold.
- **Preset & Breaker Switching (`A -> B -> A`):** Clicking *Rural Well & Sump*, clearing, and clicking back restores identical watts, inlet amperage, and fuel counts.
- **Zero-Load Guard:** Deselecting every breaker cleanly displays `0W` / `0 gal` without `NaN` or broken progress bars.
- **No-JS Fallback:** Static HTML circuit wattage & starting-surge reference table stays completely visible when scripts are disabled.
