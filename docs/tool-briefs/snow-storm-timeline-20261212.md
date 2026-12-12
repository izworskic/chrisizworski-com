# When Will It Snow?: build record (2026-12-12)

Owner request (2026-12-12): research differentiated live-data tools, then keep building. Chosen by `docs/tool-briefs/opportunity-scout-20261212.md` (score 87). Play: EXPAND, inside the SEASON window.

## Visitor decision
"When will the snow start and stop where I live, and how much will be down by the morning commute?" Asked by commuters, parents and anyone with plans the day before and during a storm.

## Concepts considered
1. **Chosen: a one-sentence answer, the storm facts, and hour bars.** The sentence answers the query; the facts list carries start, heaviest window, end, total, inches by 7 a.m., the commutes it hits, mixing and wind; the bars show the shape of the storm.
2. A map of start times across a state. Deferred: one forecast call per town, and the single-town answer must earn traffic first.
3. A percent chance of each amount from our own model. Rejected: WPC already publishes calibrated-by-forecaster odds of 4, 8 and 12 inches, so the page shows theirs.

## Model (snow-timeline-v1)
NWS snowfall comes in 6-hour blocks; each block is spread across its hours in proportion to the hourly chance of precipitation where snow is in the hourly weather (a small weight where it is not). A snow hour has at least 0.05 inch or likely snow with a chance of 40 percent or more. Snow hours with gaps of three hours or less form one storm; storms under 0.1 inch with fewer than three snow hours are dropped. WPC odds come from its day 1 to 3 KML contours (10, 40 and 70 percent), with a point given the highest contour that contains it.

## Return contract
Trigger: each forecast update during a storm. Changed answer: start, end and amount. Saved on the device only: the last place. Measured: returning visitors with `return-metrics` after 28 days. No push notifications (owner rule).

## Honesty limits
The hourly spread is an estimate inside each 6-hour block, and the page says so. The total is the NWS point forecast, shown beside WPC's odds rather than as a range we invented. Lake effect snow can differ sharply over a few miles; the page says that too.

## Cost
One new Vercel function, `api/snow-timeline.js`, cached at the edge for 15 minutes per 0.01 degree point (stale-while-revalidate 30 minutes). An uncached call makes up to five NWS requests; the 12 WPC files (about 1.4 MB) are cached in memory per warm instance for 30 minutes, matching WPC's own 30-minute cache header. No cron or storage.

## Kill rule
Review at 90 days (2027-03-12). If it gets no meaningful impressions or use through the winter, fold the timeline into the Snow Day Calculator or retire it with a redirect.
