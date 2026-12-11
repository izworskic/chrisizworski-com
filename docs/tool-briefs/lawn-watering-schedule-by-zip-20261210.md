# Tool Brief: National Lawn Watering Schedule & Sprinkler Runtime (`G-071`)

- **Slug:** `/lawn-watering-schedule-by-zip/`
- **API:** `/api/lawn-watering-forecast` (`X-Robots-Tag: noindex, nofollow`)
- **Primary User Intent:** Calculate exact weekly and per-session lawn sprinkler runtimes (minutes per zone) for any U.S. ZIP code using live 7-day public-domain NOAA/NWS `forecastGridData` precipitation (`quantitativePrecipitation`) and heat (`maxTemperature`), sprinkler precipitation rates (`1.5 in/hr` fixed spray, `0.5 in/hr` gear rotor, `0.4 in/hr` MP rotary nozzle, `0.35 in/hr` oscillating, `0.45 in/hr` impact), soil drainage (`clay` cycle-and-soak split, `loam`, `sandy`), and turf mode (`cool_established`, `warm_established`, `new_seed`).
- **Companion Sync:** Shares saved ZIP spots via `CizMemory` key `ciz:soil-temp:spots:v1` with `/soil-temperature-crabgrass-timing/` and `/grass-seed-germination-timing/`.
- **90-Day Review Rule:** Evaluate search traction and engagement on `2027-03-10`; fold or retire if non-performing.
