# Black Ice Tonight?: build record (2026-12-12)

Owner request (2026-12-12): "Build black ice", the second idea from the 2026-12-11 tool list. Play: EXPAND, owner-directed, inside the SEASON window (November to March).

## Visitor decision
"Will the roads be icy tonight or on the drive in tomorrow?" A commuter or parent deciding whether to leave earlier, take a different route, salt the driveway or not drive.

## Demand evidence (Google autocomplete, a proxy, not Search Console)
Alphabet-expanded "black ice tonight", "black ice tomorrow morning", "will there be black ice" and "icy roads tomorrow" phrasings on 2026-12-11 returned about 115 distinct suggestions, many with a town or state attached. Towns are handled by one page with deep links, not thin city pages.

## Existing answers checked
Weather apps give the low temperature and a precipitation icon; state 511 maps show sensor and crew reports for main highways; news gives a regional "watch for black ice" line. None says how ice would form at the visitor's own spot, separates bridges from roads, or gives the hours bridges are below freezing.

## Concepts considered
1. **Chosen: one verdict, the way ice would form, and an hour strip.** Freezing rain, wet roads refreezing, frost, slush and snowbank meltwater are checked separately and the worst wins, so the reason is always shown.
2. Statewide map of risk by town. Deferred: it needs one forecast call per town, and the single-town answer has to earn traffic first. The Michigan Snow Day Map pattern can be reused later.
3. A percent chance. Rejected: there is no road-ice outcome archive to calibrate against, so a percent would claim precision the model does not have. Four plain levels are used instead.

## Model (black-ice-v1)
NWS gridpoint hours from now to 10 a.m. (today before 10 a.m., else tomorrow), the nearest NWS station's last 24 hours, and active alerts. The bridge temperature is the air temperature minus up to 4°F under clear, calm skies. Levels: freezing rain or ice accumulation is high. Rain within 6 hours before bridges freeze (forecast or observed in the last 12 hours) is elevated, or high when bridges reach 30°F and the rain was meaningful. Frost (two or more clear, calm hours below freezing with a dew point spread of 3°F or less), slush that crosses freezing, and meltwater (only when the visitor says there is snow beside the roads) are elevated. Dry and below freezing is low; above freezing is very low. NWS freezing rain advisories and ice storm warnings set a high floor, and statements that mention black ice set an elevated floor.

## Return contract
Trigger: winter evenings. Changed answer: tonight's level and freeze hours. Saved on the device only: the last place and the snow-on-the-ground answer (kept 36 hours). Measured: returning visitors with `return-metrics` after 28 days. No push notifications (owner rule).

## Honesty limits
Rule-based and not calibrated against road reports; the page says it is an estimate, not a road sensor, and links to state road conditions (MDOT Mi Drive for Michigan). It cannot see salt, plows, runoff or sheltered cold spots. U.S. only.

## Cost
One new Vercel function, `api/black-ice.js`, cached at the edge for 15 minutes per 0.01 degree point and snow answer (stale-while-revalidate 30 minutes). Each uncached call makes up to five NWS requests (point, grid, alerts, stations, observations); no cron, no storage.

## Kill rule
Review at 90 days (2027-03-12). If the page has no meaningful impressions or usage through the winter, fold it into the Snow Day Calculator as a roads line or retire it with a redirect.
