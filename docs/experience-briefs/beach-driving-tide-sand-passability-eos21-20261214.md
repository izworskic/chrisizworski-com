# Experience Brief (Experience OS 2.1 + Intelligence OS) — 4x4 Beach Driving Tide & Overwash Checker (`G-112`)

- **Canonical URL:** `https://chrisizworski.com/beach-driving-tide-sand-passability/`
- **Date:** 2026-12-14
- **Status:** Experience OS 2.1 (`EX-001` v2.1.0) + Intelligence OS (`PY-001`) substantial differentiation upgrade (`IMPLEMENT`)
- **Demand Sizing (Public Google Trends Calibration):** Google Trends estimate (2026-12-14): Anchored in "king tides" (~87,393/day peak) and "tide chart" (~62,424/day peak) plus high-intent 4x4 OSV beach corridors.
- **Editorial Voice Guide:** *Outer Banks & Seashore 4x4 Recovery Ranger — unmistakable safety hierarchy, live NWS Coastal Flood/High Surf overrides, exact exit deadlines and air-down PSI specs.*

## 1. Visitor Decision, Differentiation & Comparisons
- **Primary Decision:** Can I safely drive my 4x4 along the beach corridor right now without hitting a surge-boosted dune pinch or overwash, how wide is the firm sand bench, and what exact time must I exit?
- **Closest 2 Internal Tools Compared:**
  1. https://chrisizworski.com/tidepool-minus-tide-finder/ (intertidal reef exposure rather than high-tide overwash, usable sand bench width, and 4WD air-down specs)
  2. https://chrisizworski.com/towing-payload-tongue-weight-calculator/ (trailer physics rather than live surge-adjusted sand corridor width)
- **Closest 2 External References Inspected (2026-12-14):**
  1. https://www.nps.gov/caha/planyourvisit/orv-routes.htm (ramp closure bulletins without live NOAA surge-adjusted beach width timeline)
  2. https://tidesandcurrents.noaa.gov/ (raw MLLW numbers with zero dune-pinch or tire-PSI translation)
- **Distinctiveness Guarantee (Hard Gate 15):** Dedicated per-tool stylesheet (`public/assets/beach-4x4-exp.css`), bespoke interactive domain visualizer, custom interaction mechanics, and distinct editorial hierarchy — zero shared skin across sibling tools.

## 2. Three Distinct Concepts & Technology Fit Review
- **Concept A:** A: Tide-Only Text Warning — rejected (low decision clarity / generic layout).
- **Concept B (Selected):** 4x4 Dune-to-Surf Cross-Section & Exit-Cutoff Console: Live interactive SVG Beach Cross-Section (Dune -> Soft Sand -> Hard-Pack Bench -> Moving Surge Surf Edge controlled by 48h scrubber), NWS Coastal Flood/High Surf alert override, Must-Exit countdown, and 1-click .ics exit alarm.
- **Concept C:** C: Static Permit Directory — rejected (mobile clutter / slower 360px comprehension).
- **Concept Artifact:** `experience-foundry/pilots/beach-driving-tide-sand-passability-concepts.svg`
- **Technology Fit Review:** Pure semantic HTML + dedicated responsive CSS + zero-dependency browser JS + shared CDN-cached Node serverless gateway (`api/fieldstate-live.js`, 1 function total for all 6 tools, zero Redis/database/npm additions). Rejects React/Python-runtime/WASM overhead where deterministic JS physics + inline SVG deliver <10ms local scrubbing.

## 3. Return-Visit Contract (`return-visit-design`)
- **Trigger:** Live NOAA surge push or NWS Coastal Flood/High Surf alert advancing the beach exit cutoff earlier than predicted tide.
- **Saved Personalization:** Device-only `CizMemory` spot list with "changed since your last visit" delta banner (zero accounts, zero push notifications).
- **Calendar Alert (`condition-alerts`):** 1-click .ics Must-Exit-Sand alarm set 30 minutes before the surge-adjusted dune pinch cutoff.
- **Commercial Outcome Measurement:** `NOT MEASURED` in public repository (tracked privately via authorized Growth Command Center).
