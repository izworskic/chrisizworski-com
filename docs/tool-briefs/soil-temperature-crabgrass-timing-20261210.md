# National Soil Temperature & Crabgrass Pre-Emergent Timing Calculator: build record (2026-12-10)

Owner-authorized growth expansion (`G-060`) toward the $300/day target. Play: **EXPAND** in evergreen national Home & Garden / Lawn Care (high-RPM spring/late-winter demand across all 50 U.S. states).

## Why National Soil Temperature & Crabgrass Timing
- Your existing `/michigan-soil-temperature/` page is Michigan-only (MSU Enviroweather) and explicitly states so. Meanwhile, nationwide searches for `"soil temperature for crabgrass preventer"`, `"soil temperature map by zip code"`, `"when to put down crabgrass preventer"`, and `"soil temp for grass seed"` surge from January (Southern states) through May (Northern states).
- Combining 10 days of NOAA ACIS NRCC gridded daily air temperatures (`gridDailyTemps`) with 7 days of NWS gridpoint forecasts (`api.weather.gov`) via `lib/gov-weather.cjs` produces a 100% public-domain, ad-safe, zero-API-key 5-day average topsoil estimate for any U.S. ZIP or town.

## Visitor decision
"What is my 5-day average topsoil temperature right now (and 7 days out), should I apply crabgrass pre-emergent this week, and is the soil warm enough for grass seed or cool/warm-season vegetables?"

## Concepts considered
1. **Chosen: ZIP/Town 5-Day Average Soil Temp & 5-Milestone Lawn/Garden Verdict + Saved Spots (`CizMemory`).** Answers the exact 50–55°F crabgrass window and 45°F/55°F/60°F/65°F planting thresholds with both current 5-day average and 7-day projected average.
2. **Static USDA zone chart only.** Rejected: spring warmup swings 2–4 weeks year to year, so static zone tables miss the 50–55°F pre-emergent window.
3. **Open-Meteo soil feed.** Rejected: Open-Meteo's free tier forbids commercial/ad-supported sites; NOAA ACIS + NWS via `lib/gov-weather.cjs` are 100% U.S. government public domain.

## Data, cost, and truthfulness
- Sources: NOAA RCC ACIS (`data.rcc-acis.org`, Grid 1) + NWS (`api.weather.gov`), geocoding via existing `/api/national-geocode`.
- Explicitly labels the output as an **air-derived 2–4 inch topsoil estimate** (thermal-lag damped from observed/forecast daily air means, clamped at 32°F), not a buried in-ground thermometer.
- **Cost:** 1 serverless function (`api/soil-temp-timing.js`, edge-cached `s-maxage=1800, stale-while-revalidate=3600`), 0 crons, 0 databases, 0 new dependencies.
- **90-day kill rule (`2027-03-10`):** Review Search Console impressions, clicks, and engagement; consolidate or retire if independent traction is absent.
