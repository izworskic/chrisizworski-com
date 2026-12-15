# G-100 — Dew Point Comfort & Exterior Paint Window by ZIP

- **Slug:** `/dew-point-outdoor-paint-by-zip/`
- **API:** `/api/dew-point-window?lat=...&lon=...` (`X-Robots-Tag: noindex, nofollow`, NOAA NWS `forecastHourly` 48 hours)
- **Play:** `EXPAND`
- **Core intent:** Check 48 hours of live NWS hourly temperatures, relative humidity, and dew points (with Magnus formula fallback if NWS omits `dewpoint.value`), classify muggy vs. crisp comfort bands (`DRY`, `COMFORTABLE`, `STICKY`, `OPPRESSIVE`, `MISERABLE`), and score exterior latex/oil painting & deck-staining drying windows (`GO`: `50–85°F`, `RH <= 80%`, `temp >= dewPoint + 5°F`, `precip <= 25%`).
- **Persistence:** `CizMemory` key `ciz:dew-point:spots:v1`.
