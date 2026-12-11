# Experience Brief (Experience OS 2.1) — Frozen Pipe Risk & Faucet Drip Calculator by ZIP (`G-103`)

- **Canonical URL:** `https://chrisizworski.com/frozen-pipe-risk-by-zip/`
- **Date:** 2026-12-11
- **Status:** Experience OS 2.1 substantial redesign (`IMPLEMENT`)
- **Voice Guide:** *Calm Operational Home-Freeze Advisor* — clear, unhurried building-science guidance; state exact °F and consecutive hour counts cleanly; trigger urgency only when interior exposure + sub-28°F streak cross freeze-risk thresholds; avoid generic storm alarmism or fake live labels.

## 1. Visitor Job, First-Screen Decision & Differentiation
- **Primary decision:** Tonight or over the next 72 hours, do I need to open sink cabinets, set a slow faucet drip, raise my thermostat, or worry about crawlspace supply lines?
- **Closest 2 internal tools compared:**
  1. `https://chrisizworski.com/heat-index-outdoor-safety-by-zip/` — uses an hourly table built around single-hour summer heat/dog-paw thresholds rather than multi-hour consecutive thermal-decay freeze windows.
  2. `https://chrisizworski.com/roof-snow-load-ice-dam-by-zip/` — centers on static psf weight math plus 7-day daily max/min melt swings rather than 72-hour continuous sub-28°F curves.
- **How this redesign differentiates (`>= 2` dimensions):**
  1. *First-screen answer & visualization:* Renders a live 72-hour SVG freeze timeline with 28°F Drip & 20°F Severe Burst threshold bands and an immediate Verdict + Action Checklist above the fold, using an explicitly labeled **Illustrative 14°F Cold-Snap Preview** until the visitor enters their U.S. ZIP or clicks geolocate.
  2. *Interaction model:* Replaces static select dropdowns with 4 tactile `>= 44px` plumbing-exposure tiles (`Exterior Wall`, `Crawlspace`, `Garage/Attic`, `Heated Interior`), an interactive thermostat control (`45–75°F`), and live state-coupled action checklist updates (`A -> B -> A` reversible).

## 2. External References (Checked 2026-12-11)
1. **National Weather Service Winter Safety (`https://www.weather.gov/`):** Separates hourly air temperature from wind chill (heat loss rate accelerates drafts around uninsulated sills, even when dry pipe freezing depends on air conduction below 32°F).
2. **American Red Cross — Frozen Pipe Prevention (`https://www.redcross.org/get-help/how-to-prepare-for-emergencies/types-of-emergencies/winter-storm/frozen-pipes.html`):** Anchors concrete homeowner actions (disconnect exterior hoses, open sink cabinet doors, run a thin trickle/drip on exterior-wall faucets, keep thermostat `>= 55°F` when away).

## 3. Three Distinct Concepts & Technology Fit Review
- **Concept A (Selected) — *72h Freeze Timeline & Home Vulnerability Desk*:** Verdict + checklist + SVG timeline + exposure tiles right at the top; ZIP search swaps sample preview seamlessly for live NWS `forecastHourly` data.
- **Concept B (Rejected) — *Blank Search-First Form (v1)*:** Empty page below the fold until geolocation/ZIP completes.
- **Concept C (Rejected) — *Editorial Plumbing Checklist Page*:** Prose-first layout burying the local 72-hour exposure window.
- **Technology Fit:** Native HTML/CSS + inline SVG polyline + modular browser JS + existing Node serverless `/api/frozen-pipe-risk` (NOAA NWS only). No React/Canvas/Python/Rust runtime required; no new billable Vercel infrastructure added.

## 4. State Matrix
- **Initial:** Illustrative cold-snap preview visibly labeled (`Sample preview — enter ZIP for live NWS forecast`) with full interactive exposure tiles and checklist working immediately.
- **Live NWS Loaded:** Displays matched ZIP/city name, live 72-hour NWS curve, sub-28°F consecutive streak, and `CizMemory` saved chip (`ciz:frozen-pipe:spots:v1`).
- **A -> B -> A Reversal:** Switching `Exterior Wall -> Crawlspace -> Heated Interior -> Crawlspace` restores exact severity level and checklist items deterministically.
- **NWS Outage (502/Timeout):** Keeps last valid or sample preview and static temperature thresholds usable, surfacing a non-blocking alert directing the homeowner to check `weather.gov`.
- **No-JS Fallback:** Static HTML temperature threshold reference matrix (`<= 28°F for 4+ hrs`, `<= 20°F`, `< 10°F`) and checklist remain visible without JavaScript.
