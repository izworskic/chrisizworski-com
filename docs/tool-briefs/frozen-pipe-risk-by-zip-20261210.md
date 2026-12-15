# G-083 — Frozen Pipe Risk & Faucet Drip Calculator by ZIP

- **Slug:** `/frozen-pipe-risk-by-zip/`
- **API:** `/api/frozen-pipe-risk?lat=...&lon=...` (`X-Robots-Tag: noindex, nofollow`, NOAA NWS `forecastHourly` only)
- **Play:** `EXPAND`
- **Core intent:** Check the next 72 hours of live NWS hourly temperatures and wind chill for any U.S. ZIP code, count consecutive sub-28°F and sub-20°F hours, and advise whether to open cabinet doors, drip faucets, or shut off exterior hose bibs based on pipe exposure and indoor thermostat setting.
- **Persistence:** `CizMemory` key `ciz:frozen-pipe:spots:v1`.
