# Experience Brief (Experience OS 2.1 + Intelligence OS) — Coastal Crabbing & Clamming Slack-Tide Window Finder (`G-111`)

- **Canonical URL:** `https://chrisizworski.com/coastal-crabbing-clamming-tide-window/`
- **Date:** 2026-12-14
- **Status:** Experience OS 2.1 (`EX-001` v2.1.0) + Intelligence OS (`PY-001`) substantial differentiation upgrade (`IMPLEMENT`)
- **Demand Sizing (Public Google Trends Calibration):** Google Trends estimate (2026-12-14): Anchored in "tide chart" (~30,199/day avg, ~62,424/day peak, 10k/day all year) + coastal shellfish/crabbing high-RPM angling intent.
- **Editorial Voice Guide:** *Working Bay Crabber & Shellfish Waterman — practical slack-water timing, cold-dormancy water-temp realism, mandatory state biotoxin verification.*

## 1. Visitor Decision, Differentiation & Comparisons
- **Primary Decision:** When does bay tidal current drop near zero (High Slack / Low Slack) so crab pots hold bottom, is water warm enough for crabs to feed, and when do clam flats expose in daylight?
- **Closest 2 Internal Tools Compared:**
  1. https://chrisizworski.com/tidepool-minus-tide-finder/ (reef viewing cutoffs rather than tidal velocity derivative |dh/dt| and water-temp crab foraging tiers)
  2. https://chrisizworski.com/beach-driving-tide-sand-passability/ (high-tide overwash risk rather than estuary slack-water drop windows)
- **Closest 2 External References Inspected (2026-12-14):**
  1. https://tidesandcurrents.noaa.gov/ (separate tide and water-temp pages with no unified slack-water velocity score)
  2. https://www.oregon.gov/oda/programs/FoodSafety/Shellfish/Pages/ShellfishClosures.aspx (closure notices only, no real-time slack-tide timing)
- **Distinctiveness Guarantee (Hard Gate 15):** Dedicated per-tool stylesheet (`public/assets/shellfish-exp.css`), bespoke interactive domain visualizer, custom interaction mechanics, and distinct editorial hierarchy — zero shared skin across sibling tools.

## 2. Three Distinct Concepts & Technology Fit Review
- **Concept A:** A: Plain Tide Table + Links — rejected (low decision clarity / generic layout).
- **Concept B (Selected):** Estuary Slack-Water & Water-Temp Drop Board: Crabbing High-Slack vs. Clamming Minus-Flat mode toggle, 0-100 Drop-Window Quality Dial, dual Tide Height + Velocity (|dh/dt|) SVG chart, species water-temp thermometer bar, and 1-click .ics slack alarm.
- **Concept C:** C: Text-Only Species Guide — rejected (mobile clutter / slower 360px comprehension).
- **Concept Artifact:** `experience-foundry/pilots/coastal-crabbing-clamming-tide-window-concepts.svg`
- **Technology Fit Review:** Pure semantic HTML + dedicated responsive CSS + zero-dependency browser JS + shared CDN-cached Node serverless gateway (`api/fieldstate-live.js`, 1 function total for all 6 tools, zero Redis/database/npm additions). Rejects React/Python-runtime/WASM overhead where deterministic JS physics + inline SVG deliver <10ms local scrubbing.

## 3. Return-Visit Contract (`return-visit-design`)
- **Trigger:** Next High-Slack or Low-Slack drop window and estuary water-temperature crossing crab activity threshold (55-64F blue crab).
- **Saved Personalization:** Device-only `CizMemory` spot list with "changed since your last visit" delta banner (zero accounts, zero push notifications).
- **Calendar Alert (`condition-alerts`):** 1-click .ics calendar alarm for the next High-Slack crabbing window (1 hour before peak tide turn).
- **Commercial Outcome Measurement:** `NOT MEASURED` in public repository (tracked privately via authorized Growth Command Center).
