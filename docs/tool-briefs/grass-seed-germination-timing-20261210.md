# Tool Brief: National Grass Seed Germination Timing by ZIP (`G-064`)

- **Slug:** `/grass-seed-germination-timing/`
- **Backend Reuse:** `/api/national-geocode` + `/api/soil-temp-timing` (NOAA ACIS + NWS, public-domain), sharing saved ZIP list `ciz:soil-temp:spots:v1` (`CizMemory`) with `/soil-temperature-crabgrass-timing/`.
- **Primary User Intent:** Check whether local 5-day average 2–4 inch topsoil temperature and 7-day trend are in the optimal germination window for `tall-fescue`, `perennial-ryegrass`, `kentucky-bluegrass`, `fine-fescue`, `bermuda`, or `zoysia`, and screen for crabgrass pre-emergent seeding conflicts (`prodiamine_pendimethalin`, `dithiopyr`, `mesotrione`).
- **90-Day Review Rule:** Evaluate search traction and engagement on `2027-03-10`; fold into `/soil-temperature-crabgrass-timing/` or retire if non-performing.
