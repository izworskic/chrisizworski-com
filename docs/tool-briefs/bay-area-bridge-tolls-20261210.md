# Tool Brief: SF Bay Area Bridge Tolls 2026 (`G-063`)

- **Slug:** `/bay-area-bridge-tolls/`
- **Primary User Intent:** Calculate 2026 tolls across all seven state-owned BATA bridges (`Bay Bridge`, `San Mateo-Hayward`, `Dumbarton`, `Richmond-San Rafael`, `Carquinez`, `Benicia-Martinez`, `Antioch`), verify which driving direction is tolled vs. `$0` free, and check the **January 1, 2026** uniform **HOV 3+ carpool rule** (`$4.25` with 3+ occupants + FasTrak Flex set to `3+` during Mon–Fri commute hours; 2-person cars on Dumbarton and San Mateo–Hayward now pay full `$8.50`).
- **Disambiguation:** Complements `/golden-gate-bridge-tolls/` (GGBHTD, Southbound `$10.25–$11.25`) without overlap; cross-links bidirectionally and reuses `/api/golden-gate-status` for live San Francisco Bay NWS visibility/wind context (`KSFO`, `KOAK`, `PZZ530`).
- **90-Day Review Rule:** Evaluate search traction and engagement on `2027-03-10`; consolidate or retire if non-performing.
