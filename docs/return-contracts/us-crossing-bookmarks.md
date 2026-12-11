# Return Contract: Shared Saved U.S. Crossings & Passes (`G-065`)

- **Storage key:** `ciz:crossings:saved:v1` (`CizMemory`, device-only `localStorage`, max 6 crossings, zero server/account state).
- **Widget:** `public/assets/crossing-bookmarks-widget.js` mounts onto `<section data-crossing-bookmarks data-crossing-id="..." data-no-ads></section>`.
- **Crossings covered in catalog (12 crossings):**
  - `/golden-gate-bridge-tolls/` (`golden-gate-bridge-tolls`)
  - `/bay-area-bridge-tolls/` (`bay-area-bridge-tolls`)
  - `/i70-mountain-corridor/` (`i70-mountain-corridor`)
  - `/donner-pass-i80-conditions/` (`donner-pass-i80-conditions`)
  - `/florida-sunpass-tolls/` (`florida-sunpass-tolls`)
  - `/texas-toll-tag-calculator/` (`texas-toll-tag-calculator`)
  - `/lake-pontchartrain-causeway/` (`lake-pontchartrain-causeway`)
  - `/chesapeake-bay-bridge-maryland/` (`chesapeake-bay-bridge-maryland`)
  - `/chesapeake-bay-bridge-tunnel/` (`chesapeake-bay-bridge-tunnel`)
  - `/sunshine-skyway-bridge/` (`sunshine-skyway-bridge`)
  - `/mackinac-bridge-tolls/` (`mackinac-bridge-tolls`)
  - `/nyc-crossing/` (`nyc-crossing`)
- **Ad & Privacy Constraint:** Host section carries `data-no-ads`, stores no PII or plate numbers, and uses `CizMemory.subscribe` for cross-tab sync.
