# Moon Tonight: tool brief (2026-12-14)

Owner request (2026-12-14): a moon tool that is differentiated, uses real-time, historical and search data together, and brings people back. Owner: "Write it up as a tool brief and check NOAA and AWS for the data set." This brief comes before Experience Investment and before any code.

## Visitor decision
"Will I actually see the full moon (or the eclipse) from where I live, when and where should I look, and if not, when is my next good chance?" Asked by casual skywatchers, families and photographers in each full moon week and in eclipse weeks.

## Demand (Google Trends check, U.S., 12 months, `npm run demand:trends`, run 2026-12-14)
Estimates are order of magnitude (about 30 percent). Broad terms overlap, so do not sum them.

| Query | Daily average | Peak week, per day |
| --- | ---: | ---: |
| full moon | 160,000 | 472,000 (Sep 20 to 26 2026) |
| moon phase | 44,000 | 67,000 |
| lunar eclipse | 43,000 | 977,000 (Aug 23 to 29 2026) |
| moon tonight | 40,000 | 202,000 |
| blood moon | 36,000 | 630,000 (Mar 1 to 7 2026) |
| harvest moon | 20,000 | 93,000 |
| moonrise | 12,700 | 30,000 |
| moon phase today | 12,000 | 23,000 |
| moon calendar | 8,800 | 18,000 |
| strawberry moon | 7,400 | 189,000 |
| wolf moon | 4,700 | 39,000 |
| supermoon | 2,900 | 40,000 |
| full moon calendar | 2,300 | 7,500 |
| why is the moon orange | 1,100 | 10,000 |
| can i see the moon tonight | 230 | 3,400 |
| eclipse cloud forecast | 30 | 1,000 (low precision) |

Reading: the family clears the owner's 10,000 a day bar many times over, and every full moon week spikes about 4 to 5 times the baseline. Nobody searches the visibility question by name, so the page must rank on the head terms (full moon tonight, next full moon, the named moons, moonrise, lunar eclipse). The visibility verdict is what earns the bookmark and the return, not the keyword. Related queries show month-name searches ("full moon [month] 2026") breaking out and "2026 moon phase calendar" up 650 percent.

## Existing-answer check
- **Times, phase, names:** timeanddate, NASA, the almanacs, USNO and Google's own answer box. A commodity; Google answers "moon phase today" itself (zero-click risk).
- **"Will clouds block it":** answered only by one-off news articles for each event (Weather Channel, AccuWeather via Newsweek, WeatherBug, Space.com, local TV, the Met Office in the UK), usually one national cloud map in prose. They go stale and are not for your address.
- **Where and when it rises over a landmark or water:** paid photographer planners (PhotoPills, The Photographer's Ephemeris) and small paid apps. Powerful, built for photographers, not a free answer for the public.
- **Odds of clear sky for a future full moon at your town:** not found anywhere.

Gap: astronomy, the live cloud forecast, cloud history and geography have never been combined into one answer for one place and date.

## Datasets (three or more independent sources)
1. **Astronomy (computed, no feed):** Astronomy Engine in the browser for full moon times, moonrise and moonset, azimuth, altitude, illumination, names and lunar eclipses. MIT license. The `computed-windows` skill already names it.
2. **Live cloud forecast:** NWS `api.weather.gov` gridpoint `skyCover` (hourly percent, about 7 days). Public domain. The API allows browser requests, so the visitor's browser calls it directly, with no Vercel function. This needs browser proof before it is relied on (VERIFY in build).
3. **Cloud history (VERIFIED 2026-12-14): NOAA Integrated Surface Database on the AWS Open Data registry.**
   - Buckets `noaa-isd-pds` (original fixed width, gzipped) and `noaa-global-hourly-pds` (CSV), us-east-1. Readable with no AWS account; reached from this sandbox over plain HTTPS. Updated daily.
   - License: NOAA open data. Attribution is requested for unaltered data, the page must not imply NOAA endorsement, and derived figures must not be presented as unaltered NOAA data. The page will say "computed from NOAA ISD hourly observations".
   - Fields used: GD1 to GD4 (sky cover by layer, METAR coverage codes) with GF1 total coverage and CIG 22000 (unlimited ceiling) as the fallback. Pitfall found: clear reports often carry no GD layer. Counting only GD dropped 67,000 of 254,000 hourly reports and biased the odds toward cloudy. With the fallback only 956 stayed unusable.
   - ISD Lite (`isd-lite/`) is not usable for this. Its sky code is missing on about half the 2024 hours at MBS, mostly the cloudy ones, which would bias the odds toward clear.
   - Size: the original gz files are about 0.7 MB per station per year, so 15 years at about 800 U.S. first-order stations is roughly 8 GB to process once, offline. The output is a small static JSON file.
4. **Search data:** the Trends check above decides which moon names, months and eclipse pages get copy and when.

Later, not v1: NOAA PATMOS-x cloud CDR (0.1 degree grid, 1979 to present, on AWS and at NCEI) to fill places far from an airport and to count high cirrus. Its passes are fixed overpass times, not the moonrise hours, so it is a supplement.

## Proof: clear-sky odds at MBS International (KMBS, Bay City area)
Data: ISD hourly routine reports (FM-15), 1996 to Aug 2025, 30 years. Method: for each full moon, and the night before and after (the moon is at least about 96 percent lit), take the five hours after moonrise. "Seen" means at least one of those hours has scattered cloud or less (no more than 4 of 8 sky eighths covered). "Mostly clear" means at least half of them do. The full moon's month is taken in local time.

| Full moon | Nights | Seen | Mostly clear |
| --- | ---: | ---: | ---: |
| Jan, Wolf | 93 | 51% | 42% |
| Feb, Snow | 81 | 51% | 38% |
| Mar, Worm | 92 | 59% | 48% |
| Apr, Pink | 87 | 67% | 52% |
| May, Flower | 90 | 74% | 57% |
| Jun, Strawberry | 87 | 77% | 61% |
| Jul, Buck | 92 | 85% | 75% |
| Aug, Sturgeon | 95 | 83% | 68% |
| Sep, Harvest or Corn | 87 | 80% | 69% |
| Oct, Hunter's | 89 | 72% | 56% |
| Nov, Beaver | 88 | 47% | 35% |
| Dec, Cold | 89 | 39% | 28% |
| All | 1,070 | 66% | 53% |

This is the number nobody publishes: in mid-Michigan a December full moon is seen on about 4 evenings in 10, a July one on more than 8 in 10. The Great Lakes cloud season shows clearly.

Limits found:
- Automated stations report clouds only up to 12,000 feet. "Clear" can include high cirrus, which the moon usually shines through, but the page must say "below 12,000 feet" in its method note.
- MBS reports stop on 2025-08-27 in `isd-history.csv`, and there is no 2026 file. The cause (a station ID change or a gap) is not yet known. History does not need current data, but the station list must drop or replace stations like this.
- About 90 nights a month gives about plus or minus 5 points of uncertainty at one station; the page shows whole-number odds, not decimals.

## The answer the page gives (the combination)
For the visitor's place (U.S. geocode, already at `/api/national-geocode`, or a saved spot):
1. **Tonight:** phase, the moon's name, moonrise time and compass direction, and a plain verdict built from moon altitude times the NWS hourly cloud forecast. For example: "Clear at moonrise 4:52 p.m. in the east-northeast; clouds likely after 9."
2. **The next full moon:** date, name and how high it climbs, with odds from history until it is within the forecast range, then the forecast verdict. The answer firms up as the date gets closer: odds at three weeks, forecast at seven days, hour by hour on the night.
3. **The year:** every full moon and eclipse with its clear-sky odds for this place. That is also the calendar.
4. **Where to look:** the moonrise direction on a small map, and (v2) the nearest public shoreline where the moon rises over open water. That is a natural Great Lakes handoff to ShoreFeel and the lighthouse tools.

## Return contract
- **Trigger:** each full moon (12 or 13 a year), each eclipse, and a free `.ics` calendar of full moons and eclipses with names (`condition-alerts` skill). No push notifications (owner rule).
- **Changed answer:** odds become a forecast, then an hourly verdict.
- **Saved on the device only:** the place.
- **Measured:** returning visitors with `return-metrics`, 28 days after launch and again after the next full moon.

## Network fit
No moon page exists on the hub; the closest are the aurora tools, Detroit Sunset Tonight and the synced Mauna Kea Tonight. No cannibalization. Handoffs later through `tool-handoffs`: aurora (the moon washes out aurora), meteor and stargazing windows, Days Getting Longer, and shoreline tools for moonrise over water. It fits under the `/national-tools/` network so it can serve the whole country, with Michigan pages first.

## Score (`bestFitScoring`, build threshold 70, priority 85)
| Criterion | Max | Score | Evidence |
| --- | ---: | ---: | --- |
| Distinct search intent | 25 | 21 | Head terms 12k to 160k a day; the verdict itself is unsearched, so not full marks |
| Network fit | 20 | 15 | New national sky cluster; handoffs to aurora and shoreline tools |
| Unique utility | 20 | 19 | Odds for a future full moon at your town are not published anywhere |
| Authority and season fit | 15 | 11 | Year-round with monthly peaks; a no-total-eclipse gap until the end of 2028 |
| Measurement plan | 10 | 9 | Return contract and calendar feed above |
| Cannibalization safety | 10 | 10 | No owned moon page |
| **Total** | **100** | **85** | Priority |

## Smallest useful first version (v1)
- One page, `/full-moon-tonight/` (final slug set by the SEO review), plus the year calendar on the same page.
- Astronomy in the browser.
- NWS sky cover fetched by the browser.
- Odds from a static JSON file for Michigan and Great Lakes first-order stations first, nearest station within about 50 miles; outside coverage the page shows the forecast and astronomy only and says so.
- `.ics` feed generated as a static file at build time or by a one-off script.
- An offline script (`scripts/`, run by hand, never in CI or a cron) builds the odds file from AWS, then expands nationally.

## Cost
- No new Vercel function or cron.
- The odds file is a static asset of tens of kilobytes.
- NWS calls come from visitors' browsers.
- The history pull is a one-off offline job.

## Honesty limits
- Odds come from history at the nearest airport station, not a forecast, and say which station and years.
- Clouds are counted below 12,000 feet.
- Lake-effect cloud can differ a lot over a few miles.
- Google's answer box and timeanddate's rankings make the head terms hard to win quickly.
- After the March 3 2026 total eclipse the next total lunar eclipse is at the end of 2028, so the full moon cycle has to carry 2027.

## Kill rule
Review 90 days after launch. If it gets no meaningful impressions or returning use across three full moons, cut it back to the calendar and odds table or retire it with a redirect.

## Next
Experience Investment: three concepts measured against the first-screen verdict. Then `public-data-scout` sign-off on NWS browser access, the station list and the national odds script, then the build.
