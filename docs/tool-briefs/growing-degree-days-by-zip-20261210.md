# Tool Brief: Growing Degree Days (GDD 50) & Grub Timing by ZIP (`G-077`)

- **Slug:** `/growing-degree-days-by-zip/`
- **API:** `/api/gdd-timing` (`X-Robots-Tag: noindex, nofollow`)
- **Primary User Intent:** Compute year-to-date and 7-day projected Base 50°F Growing Degree Days (`max(0, (Tmax + Tmin)/2 - 50)`) for any U.S. town or ZIP code using public-domain NOAA ACIS (`gridDailyTemps` Jan 1 to yesterday) + NWS 7-day forecasts, classifying 5 university-extension pest/turf thresholds (`crabgrass_germination`, `spring_broadleaf_weeds`, `preventative_grub_control`, `japanese_beetle_adults`, `late_summer_curative_grubs`).
- **Companion Sync:** Shares saved ZIP spots via `CizMemory` key `ciz:soil-temp:spots:v1`.
- **90-Day Review Rule:** Evaluate search traction and engagement on `2027-03-10`; fold or retire if non-performing.
