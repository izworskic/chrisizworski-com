# G-088 — Heating & Cooling Degree Days (HDD/CDD) by ZIP

- **Slug:** `/heating-cooling-degree-days-by-zip/`
- **API:** `/api/hdd-cdd-by-zip?lat=...&lon=...` (`X-Robots-Tag: noindex, nofollow`, NOAA ACIS YTD daily temps + NWS 7-day forecast via `lib/gov-weather.cjs`)
- **Play:** `EXPAND`
- **Core intent:** Compute Base 65°F Heating Degree Days (HDD65) and Cooling Degree Days (CDD65) year-to-date, trailing 30 days, and next 7 days for any U.S. ZIP code, paired with an interactive HVAC/energy bill per-HDD weather-normalization estimator.
- **Persistence:** `CizMemory` key `ciz:hdd-cdd:spots:v1`.
