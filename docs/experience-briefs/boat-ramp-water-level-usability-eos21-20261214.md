# Experience Brief (Experience OS 2.1 + Intelligence OS) — Boat Ramp Water Level & Usability Checker (`G-108`)

- **Canonical URL:** `https://chrisizworski.com/boat-ramp-water-level-usability/`
- **Date:** 2026-12-14
- **Status:** Experience OS 2.1 (`EX-001` v2.1.0) + Intelligence OS (`PY-001`) substantial differentiation upgrade (`IMPLEMENT`)
- **Demand Sizing (Public Google Trends Calibration):** Google Trends estimate (2026-12-14): "lake powell water level" ~2,210/day avg (~18,453/day peak); "lake travis water level" ~1,175/day avg (~15,047/day peak) — meets 10k/day commercial bar at seasonal peak.
- **Editorial Voice Guide:** *Veteran Marina & Ramp Safety Operator — concise concrete-clearance math, zero fluff, urgent only when trailer tires risk dropping past the submerged concrete apron.*

## 1. Visitor Decision, Differentiation & Comparisons
- **Primary Decision:** Can I launch my specific boat draft (Kayak/PWC 1 ft, 18-20 ft Boat 2.5 ft, 22-28 ft Wake/Cruiser 4 ft) at my reservoir ramp today without dropping trailer axles off the concrete end?
- **Closest 2 Internal Tools Compared:**
  1. https://chrisizworski.com/michigan-boat-launches/ (Great Lakes launch map without reservoir drawdown concrete-end clearance)
  2. https://chrisizworski.com/towing-payload-tongue-weight-calculator/ (trailer weight check rather than live USGS ramp depth)
- **Closest 2 External References Inspected (2026-12-14):**
  1. https://waterdata.usgs.gov/ (raw elevation feet with zero ramp-end concrete translation)
  2. https://www.nps.gov/glca/learn/news/changing-lake-levels.htm (static text updates without interactive boat-draft filtering or days-to-closure slope)
- **Distinctiveness Guarantee (Hard Gate 15):** Dedicated per-tool stylesheet (`public/assets/boat-ramp-exp.css`), bespoke interactive domain visualizer, custom interaction mechanics, and distinct editorial hierarchy — zero shared skin across sibling tools.

## 2. Three Distinct Concepts & Technology Fit Review
- **Concept A:** A: Plain USGS Elevation Table — rejected (low decision clarity / generic layout).
- **Concept B (Selected):** Nautical Bathymetric Cross-Section Workbench: Interactive SVG concrete boat-ramp cross-section showing sloped concrete pad, live water surface line, trailer clearance margin, 30-day USGS drawdown slope & days-to-closure strip, and CizMemory delta since last check.
- **Concept C:** C: National Map-First Pin Board — rejected (mobile clutter / slower 360px comprehension).
- **Concept Artifact:** `experience-foundry/pilots/boat-ramp-water-level-usability-concepts.svg`
- **Technology Fit Review:** Pure semantic HTML + dedicated responsive CSS + zero-dependency browser JS + shared CDN-cached Node serverless gateway (`api/fieldstate-live.js`, 1 function total for all 6 tools, zero Redis/database/npm additions). Rejects React/Python-runtime/WASM overhead where deterministic JS physics + inline SVG deliver <10ms local scrubbing.

## 3. Return-Visit Contract (`return-visit-design`)
- **Trigger:** Live USGS reservoir elevation crossing a ramp concrete-end margin or 7-day trend delta since visitor last checked.
- **Saved Personalization:** Device-only `CizMemory` spot list with "changed since your last visit" delta banner (zero accounts, zero push notifications).
- **Calendar Alert (`condition-alerts`):** 1-click .ics lake-level recheck reminder when a tracked ramp enters low-concrete caution (< 2 ft margin).
- **Commercial Outcome Measurement:** `NOT MEASURED` in public repository (tracked privately via authorized Growth Command Center).
