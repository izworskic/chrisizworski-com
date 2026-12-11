# G-087 — Roof Snow Load & Ice Dam Risk Calculator by ZIP

- **Slug:** `/roof-snow-load-ice-dam-by-zip/`
- **API:** `/api/roof-snow-risk?lat=...&lon=...` (`X-Robots-Tag: noindex, nofollow`, NOAA NWS 7-day daily `forecast` only)
- **Play:** `EXPAND`
- **Core intent:** Compute deterministic roof snow weight (`psf`) and total roof tonnage from snow depth, snow density (fluffy powder 5 lb/ft³, settled snow 15 lb/ft³, wet heavy snow 21 lb/ft³, solid ice 57 lb/ft³), and roof area + pitch, paired with live 7-day NWS freeze-thaw cycle counting (`high > 32°F && low <= 25°F`) and rain-on-snow alerts for ice dams.
- **Persistence:** `CizMemory` key `ciz:roof-snow:spots:v1`.
