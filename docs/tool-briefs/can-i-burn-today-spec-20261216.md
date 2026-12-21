# Can I Burn Today?: research, spec and work plan (2026-12-16)

Status: **SPEC + MOCKUPS, not built.** The owner's process for this tool:

1. Detailed spec, with an interview.
2. Interactive HTML mockups of the core flows, iterated until they feel right.
3. This context handed to the build agent, and the work broken into pieces.
4. Build piece by piece and iterate.

This document is step 1 and the context for step 3. Interactive mockups (step 2, round 1) cover the five core flows: permitted, DNR says no, red flag, southern Michigan and July 3 fireworks. They live on the owner's Design canvas "Can I Burn Today? mockups" (claude.ai artifact H1aEgR7Hoz7Jk1f5AWsKH8). All place names, times and readings on them are illustrative.

## 1. How it was chosen (research, 2026-12-16)

Owner request: "Conduct deep research as to what to build next: things happening 90 days from now or more." Value bar: at least 10,000 U.S. searches a day at peak, repeated, a decision nobody answers well, and several datasets.

### Demand
Google Trends check, `npm run demand:trends`. Figures are U.S. daily searches, about ±30 percent; broad terms overlap.

| Query | Daily average | Peak week, per day | Peak |
| --- | ---: | ---: | --- |
| fireworks near me | 20,800 | 507,000 | Jun 28 to Jul 4 |
| 4th of july fireworks | 15,000 | 413,000 | Jul 4 week |
| fireworks tonight | 21,600 | 409,000 | Jul 4 week |
| fishing license | 64,700 | 139,000 | late May |
| perseid meteor shower | 3,000 | 112,000 | Aug 9 to 15 |
| deer season | 34,400 | 98,400 | mid-Nov |
| pollen count | 19,000 | 67,000 | late Mar |
| lawn fertilizer | 13,700 | 54,900 | mid-Apr |
| **burn ban** | **22,000** | **40,600** | **Apr 5 to 11; 91% of weeks at 25% or more of peak** |
| what time do fireworks start | 1,600 | 36,400 | Jul 4 week |
| are fireworks legal | 1,900 | 29,900 | Jul 4 week |
| fireworks laws | 1,100 | 17,200 | Jul 4 week |
| frost date / last frost date | 6,100 / 3,400 | 16,600 / 13,800 | Mar |
| soil temperature / crabgrass preventer | 6,600 / 2,200 | 15,400 / 13,600 | Mar to Apr |
| solar eclipse 2027 | 1,800 | 16,200 | Aug 2026 |

Below the bar or not worth building: when do fireflies come out (660 peak), when do cicadas come out (480), hummingbird migration (8,400), cherry blossom peak bloom (4,200), national park reservations (6,800), when to plant tomatoes (4,500).

### Candidates rejected after the existing-answer check
- **Fireworks show finder with weather.** Tomorrow.io already publishes a Fireworks Index with every U.S. show on a live map and a weather score for each. Local TV and newspapers publish show lists. The weather-per-show gap is taken. The *consumer* question (can I legally set them off here tonight, and is it safe) is still open, and it becomes this tool's July mode.
- **Perseids 2027.** The owner's `/national-tools/meteor-shower/` already does an NWS hourly cloud grid, moonlight and observed meteor flux. That is an enhancement to an existing tool, not a new one. Correction to the chat summary of 2026-12-16: on the Perseid peak night (Aug 12 to 13, 2027) the moon is about 86% lit and sets around 2:47 a.m. in Detroit. The pre-dawn hours are dark, but the night is not moonless.
- **Pollen.** The station data is licensed (AAAAI NAB, IQVIA); free sources would be a copy of others' work.
- **2027 total solar eclipse (Aug 2).** It is not visible from the U.S., and Eclipsophile, timeanddate, Space.com and NASA already cover it.
- **Frost and planting dates.** The Almanac owns them and launched a "this season" frost map in 2026. The open angle (safe to plant this week, from soil and forecast) is real but smaller, and it overlaps Lawn Advisor.
- **Hunting season dates.** These are big (deer season 98k at peak) but need a manual 50-state collection every year. Kept as the next candidate; see section 12.

### Why this one
- **Repeat use, not a one-day spike.** "Burn ban" is searched every week of the year (91% of weeks are at 25% or more of the peak). People check it the day they burn, every time they burn.
- **The answer exists but is scattered.** Michigan's DNR publishes a daily "can I burn" map, but only for the Upper Peninsula and northern Lower Peninsula, township by township, in a page that is hard to read on a phone. Southern Michigan sends people to their local fire department. Texas publishes a county burn ban map, and Indiana has a county map. None of them puts the permission next to the wind, humidity, red flag warnings and drought, or says when today's safe window is.
- **One engine, three seasons.**
  - April: debris and yard burning, the peak.
  - Late June to July 4: the fireworks mode. Legal hours plus fire danger is a new answer, with "are fireworks legal" at 29,900 and "fireworks laws" at 17,200 at peak, riding the 400k+ fireworks wave.
  - October and November: leaf burning.
  - Summer: campfires.
- **Owner fit.** Chris was a county 911 director and emergency manager. A fire-safety decision tool is squarely his expertise, which strengthens the creator identity on the name SERP.
- **Not a money tool.** That respects the household rule.

## 2. Interview record and assumptions
Questions were asked on 2026-12-16 with AskUserQuestion. The owner left three unanswered and asked "Any ideas?" on geography. The assumptions below are mine and can be overturned:

| Question | Answer used |
| --- | --- |
| Which tool | **Can I Burn Today?** with a July fireworks mode. The owner's list offered Fireworks Tonight; research moved it here (section 1) |
| Geography | **Michigan first for permission data, national for fire weather.** Day one: Michigan DNR township permission (UP and northern LP); southern LP local-authority guidance; NWS red flag warnings, fire weather watches and hourly wind and humidity for every U.S. place. Next: the Texas county burn ban layer and the Indiana county map. Later: other states with public feeds |
| Upkeep | **Automatic daily feeds and a once-a-year rules check.** The rules are the state fireworks days and the DNR burn guidance; an agent checks them each March and June |
| Goal | **Balanced.** A daily-use verdict for repeat visits, plus the April and July spikes |

## 3. The visitor decision
"Can I burn today where I live, and if so, when is the safest window?"

It has three variants, chosen by what the visitor is burning:
- **Yard debris** (brush, leaves): needs the DNR or local permission, plus safe weather.
- **Campfire:** in Michigan no permit is needed, but red flag warnings and local bans still apply.
- **Consumer fireworks** (seasonal mode): needs a legal day and legal hours by state law and local ordinance, plus safe weather.

## 4. The answer (first screen)
For a place and a burn type, the page shows:

1. **A verdict**, one of:
   - **Yes, permitted today.** The DNR status is YES, no red flag warning is in effect, and the forecast for the window is safe.
   - **Permitted, but wait.** Permission is granted but conditions are risky now: wind gusts over 20 mph, humidity under 25%, or a fire weather watch. It names the safe window, for example "best after 6 p.m., when gusts drop under 10 mph".
   - **No burning today.** The DNR says NO, a red flag warning is in effect, or a county ban applies. It states the reason in one line.
   - **Check locally.** The place is outside the DNR permit area (southern LP) or in a state without a feed. It gives the fire weather verdict and tells the visitor whom to call. It never says yes on permission it cannot see.
2. **The reason**, in one sentence with its source and time. For example: "Michigan DNR: burning permits issued today in Grant Township (updated 9:40 a.m.)."
3. **The burn window today**, hour by hour: wind and gust, humidity, rain, and color bands for good, caution and stop, from the NWS hourly grid.
4. **The next 3 days**, so a visitor planning a weekend cleanup can pick the day.
5. **Actions:** save the place on the device, share, and "check again tomorrow" (calendar). There are no push notifications (owner rule).

Safety copy is always visible: the DNR permission is the legal authority; local ordinances can be stricter; never burn trash; have water ready; call 911 if a fire escapes. The tool restates official status with its time; it does not grant permission.

## 5. Burn types and rules (Michigan, verified 2026-12-16)

**Debris burning.**
- The DNR issues permits online for Upper Peninsula and northern Lower Peninsula counties, by township, updated daily by about 10 a.m. Eastern. A "YES" for the township is the permit.
- Southern Lower Peninsula permits come from the local fire department or government.
- Sources: michigan.gov/BurnPermit, www2.dnr.state.mi.us/BurnPermits/, and the DNR news release of 2026-04-07.

**Campfires.** Cooking and recreational campfires need no permit (DNR burn permit FAQ). They are still restricted by red flag conditions and local rules, and the page says so.

**Snow cover.** Where no local or air-quality rule prohibits it, no permit is needed with continuous snow cover (DNR FAQ). The page states this and adds a note to check local rules.

**Consumer fireworks, MCL 28.457.** A local ordinance cannot prohibit use after 11 a.m. on:
- Dec 31 until 1 a.m. on Jan 1;
- the Saturday and Sunday immediately before Memorial Day, until 11:45 p.m.;
- June 29 to July 4, until 11:45 p.m.;
- July 5 if it is a Friday or Saturday, until 11:45 p.m.;
- the Saturday and Sunday immediately before Labor Day, until 11:45 p.m.

Outside those days a local ordinance may restrict use. Violations carry fines of up to $1,000 (LARA). The page computes these days for any year, says when a local ordinance may apply, and links the official sources.

## 6. Data sources

| Need | Source | Access | Refresh | Notes |
| --- | --- | --- | --- | --- |
| Michigan permission by township | Michigan DNR Burn Permits map (www2.dnr.state.mi.us/BurnPermits/) | ASP.NET page with a postback per county; no API. **VERIFY** the postback contract and terms | Daily, about 10 a.m. ET | Read server-side by one cached function; stored as `{county: {township: {permits: yes/no, guidance}}}` with the DNR time |
| Which township a point is in | U.S. Census TIGER/Line county subdivisions (Michigan) | Public domain; simplified static GeoJSON on the hub | Yearly | Point-in-polygon in the browser; the township name must match the DNR spelling (crosswalk test) |
| Red flag warnings, fire weather watches | NWS `api.weather.gov/alerts/active?point=` | Browser, CORS open | Live | U.S.-wide from day one |
| Hourly wind, gust, humidity, rain, sky | NWS gridpoint (`windSpeed`, `windGust`, `relativeHumidity`, `probabilityOfPrecipitation`) | Browser | Hourly | Same pattern as `/full-moon/` |
| Drought | U.S. Drought Monitor (county statistics API, droughtmonitor.unl.edu) | Public, attribution requested. **VERIFY** CORS or proxy | Weekly (Thursday) | Context line, not a verdict driver |
| Texas burn bans (phase 2) | Texas A&M Forest Service burn ban KMZ | Public, attribution requested | As counties change | County level |
| Indiana burn bans (phase 2) | Indiana DHS burn ban map | **VERIFY** the feed | As changed | County level |
| Sunset and dark (fireworks mode) | Computed (Astronomy Engine, vendored) | Browser | Not applicable | Reuse `moon-core.js` helpers |
| Michigan fireworks days | MCL 28.457, encoded as rules | Static | Yearly check | Unit-tested for every year from 2027 to 2035 |

## 7. Verdict logic (first draft, to be tuned against NWS fire-weather practice)
- **STOP** if any of these: DNR "NO" for the township; an active Red Flag Warning for the point; a county ban (phase 2 states).
- **CAUTION** if any of these, during the selected hours: gusts of 20 mph or more, sustained wind of 15 mph or more, humidity under 25%, a Fire Weather Watch, or rain likely (a practical issue for debris burning).
- **GO** otherwise, if permission is known (DNR "YES", or a campfire with no ban).
- **CHECK LOCALLY** if permission is unknown (southern LP, other states). The fire-weather verdict is still shown.
- **Best window:** the longest run of GO hours between 8 a.m. and sunset (debris), or until 11:45 p.m. on legal fireworks days.

Every threshold lives in one exported table with its source note, and is tested.

## 8. Core flows (the mockups cover each)
1. **First visit, Michigan, permitted:** a place picked from time zone or the last saved place. Verdict GO, reason line, today's window strip, next 3 days.
2. **Typed place, permission NO:** an address or township in a NO county. Verdict STOP with the DNR reason and time; the strip still shows when conditions would have been safe; "check again tomorrow".
3. **Red flag day:** permission YES but a Red Flag Warning is in effect. STOP overrides, with the NWS warning text excerpt and expiry time.
4. **Southern Michigan:** CHECK LOCALLY. Fire weather verdict, local fire department guidance, and the snow-cover rule when relevant.
5. **Burn type switch:** debris, campfire or fireworks. The verdict and rules change in place.
6. **Fireworks mode (June 29 to July 5, NYE, Memorial Day and Labor Day weekends):** "Yes, fireworks are legal today until 11:45 p.m. under state law," the local-ordinance caution, fire danger and gusts, and dark at a given time.
7. **Outside Michigan:** the national fire-weather verdict, plus "permission data for your state is not available here yet" and the official link where known.
8. **Failure states:** DNR unreachable (show the last known status with its age, or none, never a guessed yes); NWS down; geolocation denied.

## 9. Page and SEO
- **URL:** `/can-i-burn-today/`. **Title:** "Can I Burn Today? Burn Ban, Permit and Fire Weather Check" (56 characters).
- **H1:** "Can I Burn Today?"
- **Static content below the tool:** how Michigan permits work, the Michigan fireworks days table (static HTML, computed for 2027), why wind and humidity matter, a campfire safety checklist, and the Chris Izworski emergency-management byline with the absolute creator link.
- **Michigan county landing pages** (`/can-i-burn-today/michigan/<county>/`) only after v1 proves demand, and only with live county content (no thin pages).

## 10. Return contract
- **Trigger:** each burn day (daily repeat), spring cleanup season, July 4 week, and fall leaves.
- **Changed answer:** the daily DNR status and the hourly window.
- **Saved on the device:** the place and burn type.
- **Optional:** a calendar reminder "check before you burn" on a chosen day.
- **Measured** with `return-metrics`: returning visitors per week from April to May 2027.

## 11. Cost
- One Vercel function, `/api/mi-burn-status`, cached until the next 10:15 a.m. ET refresh with `s-maxage` and `stale-while-revalidate`. That is about 83 county reads a day at most; it fetches one county per request and caches per county.
- No cron, no scheduled commits, no build triggers.
- Everything else is static or browser-to-NWS.
- `vercel-cost-guard` review is required on the function PR.

## 12. Work breakdown (build order, one PR each)
1. **Rules engine (no UI).**
   - `public/assets/burn-core.js`: verdict logic, thresholds table, Michigan fireworks days for any year, best-window finder, NWS series expansion (reused from moon-core).
   - Unit tests, including the fireworks days for 2027 to 2035 and threshold edges.
2. **Township lookup.** Simplified Michigan county subdivisions GeoJSON, point-in-polygon, and a DNR name crosswalk. Test: every DNR township name in sampled counties resolves.
3. **DNR status function.** `api/mi-burn-status.js` (noindex) parses the county postback, with a cache, failure mode and fixture tests. `public-data-scout` sign-off on terms and stability; `vercel-cost-guard`.
4. **Page v1 (Michigan debris and campfire, national fire weather).** Experience OS three-concept pass using the accepted mockup, Playwright smoke test (mocked NWS and DNR), registration, sitemap and growth queue.
5. **Fireworks mode** (ships by June 1, 2027): legal days and hours, dark time, local ordinance caution.
6. **Phase 2 states:** the Texas county ban layer, then Indiana.
7. **Return features:** saved place, check-again reminder, share image.

Each piece merges only when green, with exact-head receipts.

## 13. Acceptance tests (v1)
- The verdict never says GO without positive permission data, except for campfires with no ban and no red flag.
- A red flag warning overrides DNR YES.
- DNR data older than 30 hours is shown as stale and the verdict becomes CHECK LOCALLY.
- The Michigan fireworks days match MCL 28.457 for 2027 to 2035, including July 5 only on a Friday or Saturday.
- The first-screen verdict sits above 844 px on a 390 px phone; the keyboard flow works; there is a table alternative for the strip.
- No console errors. An NWS or DNR outage shows an honest message.

## 14. Open questions for the owner
1. Is "Can I Burn Today?" the right pick over Fireworks Tonight and Hunting Season Dates?
2. Michigan first for permission data: yes, or start with Michigan plus Texas?
3. Is the 10:15 a.m. cached DNR read acceptable as the one new function?
4. Should the byline lean on your emergency-management background on this page?

## Sources checked
- michigan.gov/BurnPermit
- www2.dnr.state.mi.us/BurnPermits/
- DNR news release 2026-04-07
- DNR burn permit FAQ
- MCL 28.457 (legislature.mi.gov)
- LARA fireworks guidance
- Michigan State Police July 2025 release
- Texas A&M Forest Service burn bans
- Indiana DHS burn ban map
- Tomorrow.io Fireworks Index, July 2026
- Eclipsophile 2027
- NPS summer 2026 access release
- hummingbirdcentral.com, cicadamania.com
- almanac.com frost dates
