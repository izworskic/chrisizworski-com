# Great Lakes & Seaway Ship Watch List Return Contract (G-017 / G-018)

- **Routes:**
  - `https://chrisizworski.com/soo-locks/` (`G-017`)
  - `https://chrisizworski.com/welland-canal/` (`G-018`)
  - `https://chrisizworski.com/great-lakes-freighter-tracking/` (`G-018`)
- **Shared device storage key:** `ciz:soo-locks:ships:v1` via `CizMemory` (`public/assets/ciz-memory.js`), up to 8 normalized vessel names. Saving a freighter on one corridor page automatically surfaces it across all three pages on that device.
- **Live matching:** Observes the page's live AIS vessel list container (`#sooVesselList`, `#vesselList`, `#freighterVessels`) and announces matches without adding polling requests or backend state.
- **Privacy and infrastructure:** Zero subscriber accounts, zero push notifications, zero new Vercel functions, one-step per-ship `Remove` and `Clear watch list`.
