# Soo Locks Return Contract: My Ship Watch List (G-017)

- **Route:** `https://chrisizworski.com/soo-locks/`
- **Storage key:** `ciz:soo-locks:ships:v1` via `CizMemory` (`public/assets/ciz-memory.js`), device-only `localStorage`.
- **Limits:** Up to 8 normalized vessel names per device (`maxItems: 8`, `maxIdLength: 64`).
- **Return behavior:** When a returning visitor reopens `/soo-locks/`, the **My Ship Watch List** panel immediately loads their saved vessels on this device and cross-checks them against live AIS reports rendered in `#sooVesselList` and `#sooNextBody`, surfacing a live match status if any watched ship is currently reported near the Soo Locks.
- **Privacy and infrastructure:** Zero accounts, zero subscriber storage, zero push notifications, zero new Vercel functions, and zero additional AIS polling requests.
- **User control:** One-step `Remove` per vessel and `Clear watch list` wipe the local key immediately.
