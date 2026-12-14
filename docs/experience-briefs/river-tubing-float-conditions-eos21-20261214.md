# Experience Brief (Experience OS 2.1 + Intelligence OS) — River Tubing & Float Conditions (`G-109`)

- **Canonical URL:** `https://chrisizworski.com/river-tubing-float-conditions/`
- **Date:** 2026-12-14
- **Status:** Experience OS 2.1 (`EX-001` v2.1.0) + Intelligence OS (`PY-001`) substantial differentiation upgrade (`IMPLEMENT`)
- **Demand Sizing (Public Google Trends Calibration):** Google Trends estimate (2026-12-14): "river levels" ~6,858/day avg (~11,745/day peak, 98% of weeks >25% of peak — meets 10k/day peak bar across the year).
- **Editorial Voice Guide:** *River Guide & Hydrologist — direct safety calls on dam-release surges, cold-water shock, and realistic sunset take-out math.*

## 1. Visitor Decision, Differentiation & Comparisons
- **Primary Decision:** Is today live USGS flow safe and fast enough to tube, kayak, or wade my river — is a dam surging right now — and will I finish my float before sunset?
- **Closest 2 Internal Tools Compared:**
  1. https://chrisizworski.com/michigan-paddling/manistee-river/ (single Michigan watershed guide rather than 20-river national live surge & craft comparator)
  2. https://chrisizworski.com/boat-ramp-water-level-usability/ (static lake pool elevation rather than moving channel velocity and dam peaking surges)
- **Closest 2 External References Inspected (2026-12-14):**
  1. https://waterdata.usgs.gov/ (raw cfs without tubing/kayak/wade safety cutoffs or float duration math)
  2. https://www.americanwhitewater.org/ (expert whitewater Class III-V beta rather than recreational tubing float time vs. sunset)
- **Distinctiveness Guarantee (Hard Gate 15):** Dedicated per-tool stylesheet (`public/assets/river-float-exp.css`), bespoke interactive domain visualizer, custom interaction mechanics, and distinct editorial hierarchy — zero shared skin across sibling tools.

## 2. Three Distinct Concepts & Technology Fit Review
- **Concept A:** A: Generic Gauge Dropdown — rejected (low decision clarity / generic layout).
- **Concept B (Selected):** Live River Dispatch & Sunset-Race Timeline Desk: Simultaneous 3-craft safety matrix (Tube | Kayak | Wade), interactive Launch-to-Sunset Timeline Race bar with instant distance/launch-hour sliders, live NWS flood alert override, and 12h USGS surge hydrograph.
- **Concept C:** C: Single-Score River Index Card — rejected (mobile clutter / slower 360px comprehension).
- **Concept Artifact:** `experience-foundry/pilots/river-tubing-float-conditions-concepts.svg`
- **Technology Fit Review:** Pure semantic HTML + dedicated responsive CSS + zero-dependency browser JS + shared CDN-cached Node serverless gateway (`api/fieldstate-live.js`, 1 function total for all 6 tools, zero Redis/database/npm additions). Rejects React/Python-runtime/WASM overhead where deterministic JS physics + inline SVG deliver <10ms local scrubbing.

## 3. Return-Visit Contract (`return-visit-design`)
- **Trigger:** 6-hour dam-release surge (> +35%), NWS Flood Warning activation, or flow crossing back into prime tubing range since last check.
- **Saved Personalization:** Device-only `CizMemory` spot list with "changed since your last visit" delta banner (zero accounts, zero push notifications).
- **Calendar Alert (`condition-alerts`):** 1-click .ics float launch reminder locked to today velocity-scaled latest safe launch window before sunset.
- **Commercial Outcome Measurement:** `NOT MEASURED` in public repository (tracked privately via authorized Growth Command Center).
