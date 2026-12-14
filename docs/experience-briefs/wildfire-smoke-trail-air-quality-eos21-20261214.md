# Experience Brief (Experience OS 2.1 + Intelligence OS) — Wildfire Smoke, Active Fires & Trail Air Quality (`G-113`)

- **Canonical URL:** `https://chrisizworski.com/wildfire-smoke-trail-air-quality/`
- **Date:** 2026-12-14
- **Status:** Experience OS 2.1 (`EX-001` v2.1.0) + Intelligence OS (`PY-001`) substantial differentiation upgrade (`IMPLEMENT`)
- **Demand Sizing (Public Google Trends Calibration):** Google Trends estimate (2026-12-14): "wildfire smoke map" ~2,073/day avg (~74,928/day peak — overwhelmingly clears 10k/day commercial bar during fire season).
- **Editorial Voice Guide:** *Backcountry Fire-Management & Air-Quality Officer — calm, non-alarmist proximity facts (exact miles, compass bearing, acres, containment), clear exertion scaling, authoritative evacuation links.*

## 1. Visitor Decision, Differentiation & Comparisons
- **Primary Decision:** Are active NIFC wildfires or PM2.5 smoke plumes making my National Park or local ZIP unsafe for strenuous hiking today, and which 3-hour window in the next 48 hours is cleanest?
- **Closest 2 Internal Tools Compared:**
  1. https://chrisizworski.com/heat-index-outdoor-safety-by-zip/ (heat/wind chill thermal safety rather than live NIFC wildfire proximity and PM2.5 smoke inversion timing)
  2. https://chrisizworski.com/national-park-timed-entry/ (permit reservation dates rather than real-time park smoke and fire proximity)
- **Closest 2 External References Inspected (2026-12-14):**
  1. https://fire.airnow.gov/ (dense multi-layer federal map slow on phones with no cleanest-3h-hike-window solver)
  2. https://inciweb.wildfire.gov/ (incident-by-incident bulletins without automatic 150-mile bearing/distance scan for a ZIP)
- **Distinctiveness Guarantee (Hard Gate 15):** Dedicated per-tool stylesheet (`public/assets/wildfire-exp.css`), bespoke interactive domain visualizer, custom interaction mechanics, and distinct editorial hierarchy — zero shared skin across sibling tools.

## 2. Three Distinct Concepts & Technology Fit Review
- **Concept A:** A: Single AQI Number Badge — rejected (low decision clarity / generic layout).
- **Concept B (Selected):** 150-Mile Active Wildfire Polar Radar & Smoke Window Desk: Interactive Polar Compass Radar SVG plotting live NIFC fires by bearing/distance/acres/containment alongside 36h EPA US AQI bars, Exertion Sensitivity switcher (Strenuous | Moderate | Sensitive), live NWS Red Flag override, ZIP lookup, and 1-click .ics clean-window alarm.
- **Concept C:** C: Heavy Full-Screen GIS Map — rejected (mobile clutter / slower 360px comprehension).
- **Concept Artifact:** `experience-foundry/pilots/wildfire-smoke-trail-air-quality-concepts.svg`
- **Technology Fit Review:** Pure semantic HTML + dedicated responsive CSS + zero-dependency browser JS + shared CDN-cached Node serverless gateway (`api/fieldstate-live.js`, 1 function total for all 6 tools, zero Redis/database/npm additions). Rejects React/Python-runtime/WASM overhead where deterministic JS physics + inline SVG deliver <10ms local scrubbing.

## 3. Return-Visit Contract (`return-visit-design`)
- **Trigger:** New NIFC wildfire within 150 miles, NWS Red Flag Warning, or valley smoke clearing into a clean AQI < 50 window.
- **Saved Personalization:** Device-only `CizMemory` spot list with "changed since your last visit" delta banner (zero accounts, zero push notifications).
- **Calendar Alert (`condition-alerts`):** 1-click .ics calendar alarm for the computed cleanest 3-hour hiking window over the next 48 hours.
- **Commercial Outcome Measurement:** `NOT MEASURED` in public repository (tracked privately via authorized Growth Command Center).
