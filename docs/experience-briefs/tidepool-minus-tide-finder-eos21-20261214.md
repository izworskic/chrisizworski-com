# Experience Brief (Experience OS 2.1 + Intelligence OS) — Tidepool, King-Tide & Minus-Tide Window Finder (`G-110`)

- **Canonical URL:** `https://chrisizworski.com/tidepool-minus-tide-finder/`
- **Date:** 2026-12-14
- **Status:** Experience OS 2.1 (`EX-001` v2.1.0) + Intelligence OS (`PY-001`) substantial differentiation upgrade (`IMPLEMENT`)
- **Demand Sizing (Public Google Trends Calibration):** Google Trends estimate (2026-12-14): "tide chart" ~30,199/day avg (~62,424/day peak, meets 10k/day ALL YEAR); "king tides" ~4,287/day avg (~87,393/day peak); "low tide today" ~3,477/day avg (~7,622/day peak).
- **Editorial Voice Guide:** *Pacific & Atlantic Intertidal Naturalist — clear exposure windows, explicit trap-risk turn-back warnings, honest distinction between predicted tide and live observed ocean surge.*

## 1. Visitor Decision, Differentiation & Comparisons
- **Primary Decision:** Are the tidepools or Bar Island land bridge actually exposed in daylight today after live NOAA surge anomaly, when must I turn back before getting trapped, and which dates in the next 14 days bring King/Spring minus tides?
- **Closest 2 Internal Tools Compared:**
  1. https://chrisizworski.com/big-island-snorkel/ (Hawaii snorkel swell focus rather than continental US intertidal minus-tide & land-bridge access)
  2. https://chrisizworski.com/coastal-crabbing-clamming-tide-window/ (slack-current derivative for crabbing rather than daylight reef exposure and turn-back cutoffs)
- **Closest 2 External References Inspected (2026-12-14):**
  1. https://tidesandcurrents.noaa.gov/ (raw station tables without daylight filtering, reef elevation cutoffs, or live surge subtraction)
  2. https://www.nps.gov/acad/planyourvisit/bar-island.htm (general rule of thumb without live NOAA surge-adjusted walk-out times)
- **Distinctiveness Guarantee (Hard Gate 15):** Dedicated per-tool stylesheet (`public/assets/tidepool-exp.css`), bespoke interactive domain visualizer, custom interaction mechanics, and distinct editorial hierarchy — zero shared skin across sibling tools.

## 2. Three Distinct Concepts & Technology Fit Review
- **Concept A:** A: Static Hi/Lo Tide List — rejected (low decision clarity / generic layout).
- **Concept B (Selected):** Intertidal Reef Depth & King-Tide Almanac: Interactive 48-hour scrubbable tide wave with daylight/night sun bands, King-Tide / Spring-Minus badge, live surge anomaly gauge, turn-back countdown, 14-day prime calendar, and 1-click .ics minus-tide alarm.
- **Concept C:** C: Raw NOAA Graph Mirror — rejected (mobile clutter / slower 360px comprehension).
- **Concept Artifact:** `experience-foundry/pilots/tidepool-minus-tide-finder-concepts.svg`
- **Technology Fit Review:** Pure semantic HTML + dedicated responsive CSS + zero-dependency browser JS + shared CDN-cached Node serverless gateway (`api/fieldstate-live.js`, 1 function total for all 6 tools, zero Redis/database/npm additions). Rejects React/Python-runtime/WASM overhead where deterministic JS physics + inline SVG deliver <10ms local scrubbing.

## 3. Return-Visit Contract (`return-visit-design`)
- **Trigger:** Upcoming 14-day daylight Spring/King minus-tide window or live surge anomaly shifting today reef exposure.
- **Saved Personalization:** Device-only `CizMemory` spot list with "changed since your last visit" delta banner (zero accounts, zero push notifications).
- **Calendar Alert (`condition-alerts`):** 1-click .ics calendar alarm for the next Prime Daylight Minus-Tide window including turn-back cutoff time.
- **Commercial Outcome Measurement:** `NOT MEASURED` in public repository (tracked privately via authorized Growth Command Center).
