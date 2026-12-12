# Opportunity scout: live-data tools (2026-12-12)

Owner request (2026-12-12): research differentiated tools built on live data before continuing to build. Scoring uses `bestFitScoring` in `benchmarks/tool-network-registry.json` (build threshold 70, priority 85). Demand is a Google autocomplete count of distinct suggestions from alphabet-expanded seeds pulled 2026-12-12: a proxy, not Search Console. The Snow Day Calculator scored 364 on the same method.

## 1. When Will It Snow? Snow start and stop timeline (chosen, building now)
- **Decision:** "When will the snow start and stop here, and how much by the morning commute?" Asked the day before and during every storm, November to March.
- **Existing answers:** TV stations and Patch post hand-made hour-by-hour articles for one metro per storm; weather apps show an hourly percent chance but not a start, heaviest window, end and amount together. NWS offices publish storm-total maps as images. No page does it automatically for any town.
- **Datasets (4, live):** NWS forecast grid (snowfall in 6-hour blocks, hourly chance, weather type, temperature, gusts); Weather Prediction Center probabilistic winter outlook (odds of more than 4, 8 and 12 inches and a quarter inch of ice, days 1 to 3, public KML, checked reachable); nearest NWS station observation (is it snowing now); NWS alerts.
- **Demand proxy:** 551, the highest of 14 ideas pulled.
- **Network fit:** feeds Snow Day Calculator, Black Ice Tonight, Michigan Snow Totals and the roof snow load tool; nothing owned answers timing.
- **Score:** distinct intent 23/25, network fit 18/20, unique utility 16/20, authority and season 14/15, measurement 8/10, cannibalization safety 8/10 = **87** (priority).
- **First version:** one page with town search, headline sentence, storm facts, hour bars, WPC odds table, alerts.

## 2. Will my power go out? Ice storm outage risk
- **Decision:** "Is this ice storm going to knock out my power, and for how long should I prepare?" Episodic, December to March, southern and central states plus the Great Lakes.
- **Existing answers:** the Sperry-Piltz Ice Accumulation (SPIA) index rates ice storm damage to power lines 0 to 5 from ice and wind; NWS has tested it at a small set of offices and it appears in some briefings, but no public page gives it for any town. Utility outage maps report outages after they happen.
- **Datasets:** NWS grid ice accumulation, sustained wind and gusts, temperature after the storm (how cold a house gets without heat); WPC probability of more than a quarter inch of ice (same KML reader built for item 1); NWS alerts.
- **Demand proxy:** 223, spiky.
- **Network fit:** feeds the generator sizing calculator, frozen pipe risk and Black Ice Tonight; strong fit with the owner's 911 and emergency management background.
- **Score:** 20 + 18 + 19 + 15 + 7 + 9 = **88** (priority). Next build.

## 3. Dog walk weather: cold, wind chill, salt and hot pavement
- **Decision:** "When is it safe to walk my dog today, and for how long?" Year-round, bigger in summer.
- **Existing answers:** static Tufts-based charts in many news posts; Wyndo runs a live hot-pavement estimate for 51 metros. Gap: any town, winter side (wind chill, salt, ice), best hourly window by dog size and coat.
- **Datasets:** NWS hourly grid, computed sun angle and pavement heating, NWS heat and cold alerts, recent snow and ice (salted sidewalks); AirNow smoke would need an owner-held key.
- **Demand proxy:** 329 in December; summer larger (NOT VERIFIED this season).
- **Score:** 22 + 10 + 13 + 9 + 8 + 10 = **72** (above build, below priority). Revisit for an April build before summer.

## Rejected
- Tornado risk by ZIP: tornadopath.com already pins SPC outlooks by ZIP.
- Pollen count: no free, licensed live U.S. pollen feed.
- Best time to fish: solunar tables are everywhere.
- "Should I drive" route planner: needs a routing service whose terms allow production use at no cost.
- Will my car start in the cold: no data moat.
- Indoor recess temperature: demand proxy 13.
