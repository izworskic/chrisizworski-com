# Platform intelligence work log

Updated December 20, 2026. [Engineering procedure](PLATFORM_INTELLIGENCE.md) · PE-004.

## Resume here

### December 20 · Tidepool repair under review

[Core #58](https://github.com/izworskic/national-outdoor-core/pull/58) merged as `2e3499161aa2fc4faf1f7f8225505c90db748e73` with the pinned revision in main. [Site #2455](https://github.com/izworskic/chrisizworski-com/pull/2455) merged as `b9b85b704c992bdc3ac1407a7492defe9a8f2342`. Neither enabled a visitor calculation. [#2457](https://github.com/izworskic/chrisizworski-com/pull/2457) repaired the separate dated reporting test. Keep Trout with its own session.

**Decision.** Does a sustained low still fall in daylight today or tomorrow? La Jolla and Bar Harbor on December 20 returned 49 NOAA hourly predictions each including the final midnight. At simulated local 09:00 the next low spanned 11:00 to 15:00. At 15:00 both moved to December 21, with the eastern example clipped to sunset. Reproduce with the [CO-OPS API](https://api.tidesandcurrents.noaa.gov/api/prod/), stations 9410230 and 8413320, local time, English units, MLLW, hourly predictions, begin_date=20261220, range=48. These checks do not establish physical access. A posted low or a gauge reading alone cannot establish time remaining.

- [Tidepool repair branch](https://github.com/izworskic/chrisizworski-com/tree/fix/tidepool-daylight-evidence) uses coops-stations, the existing daylight calculator and the pinned windows/v1 module. Only the selected tidepool opts in. Two consecutive low hours bound a stretch on a complete, unambiguous local day. A missing hour holds that day. Missing readings never become zero. The 18-minute latest observation limit comes from NOAA. Compare measured and predicted heights only at the same instant. No extrapolation, inferred turnaround time or crossing instruction. [NPS guidance for Bar Island](https://www.nps.gov/articles/000/bar-island-fast-facts.htm) remains distinct from gauge height.
- Run `node tests/platform/replay.cjs --strict` (50 passing at this checkpoint), `node scripts/verify-platform-windows.cjs`, `node --test tests/tidepool-evidence.test.js tests/fieldstate*.test.js tests/platform*.test.js` and `node scripts/verify-tidepool-browser.cjs` with Playwright and CHROME_BIN. Check gaps, a later day, host zone, station identity, zero, expiry, retry and disabled mode. The two observed holds below now pass on the repair branch with their original expectations. The trip-duration comparison remains offline.
- The updated page requests v=2.3. An old tab must refresh because the retired script prints missing readings as zero and labels the forecast end as a crossing deadline. No other first-party client or dedicated Sentinel probe was found. Keep the four bounded NOAA requests on cache miss, no polling, visitors' saved spot local. Disable by setting TIDEPOOL_WINDOWS=off to show the station fallback. Revert the entire site repair together to restore the previous deployment. That rollback restores the original timing limitations. Leave the core pin in place.
- Resume by checking the PR, owner approval and release status. After deployment verify both station responses at /api/fieldstate-live?domain=tidepool&id=la-jolla-cove&v=2.3 and the equivalent acadia-bar-island URL, the page, expiry and other coastal paths. No live rollout is implied. Continue offline Pukaskwa and ski comparisons separately. Require explicit entry evidence for a park and dated lift hours for ski time.

### December 19 baseline · Can a visit still fit?

The branch and hold descriptions in this section describe the original comparison before the December 20 repairs.

Owner direction on December 19. Continue the shared infrastructure and other portfolio uses. **Defer Michigan Trout Report** while the river-specific work proceeds in the other session. Check its latest branches, merged changes and outstanding work before revisiting it. The December 19 read-only comparison at [Trout #48](https://github.com/izworskic/michigan-trout-report/pull/48) found three distinctions to preserve. The planner evaluates unrounded percentages (2.8% stays below 3%), requires uninterrupted quarter-hour samples and withholds trends older than two hours. Do not substitute the generic endpoint comparison or round before applying a threshold. Leave ongoing feed repairs, visitor designs and releases with their owners.

The first four PRs below merged. Their receipts record the released revisions and production exceptions. The three new monitors were fresh in the [first production sweep](https://github.com/izworskic/portfolio-sentinel/pull/90). The separate Ontario 511 issue stayed visible. The remaining text below this section is a dated record of that earlier phase.

**Current branches.** [Core #58](https://github.com/izworskic/national-outdoor-core/pull/58) adds the independent `windows/v1` export on `feat/decision-windows-v1`. The [site comparison](https://github.com/izworskic/chrisizworski-com/compare/main...test/decision-window-replay) starts at `3745ef23651eafdfac340eca96577af05a269d05` and pins `457ade6dd2d6212bc11aa5ee7023cfc0c3647e0c`. Inspect both PRs and latest main before any edits or release. These tests run offline. No page, API, live monitor, ad setting or active calculation switches to the pilot.

| Decision and owner | Existing evidence | Comparison and limit |
| --- | --- | --- |
| Mackinac Island ferry planner, `mackinac-island` | The actual planner selects the route, boarding allowance, clock, dates, eligible departures and return deadline. Use its downtown harbor coordinates and existing solar calculator. | A simulated evening round trip allows 164 minutes ashore but only 76 whole minutes of daylight. A two-hour daylight activity cannot fit. A boat schedule cannot establish inventory. Hold a disputed or variable crossing. |
| Tidepool finder, `tidepool-minus-tide-finder` | The existing spot owns its station, time zone and low-tide threshold. Input is a single day of hourly CO-OPS predictions, feet relative to MLLW. | Require consecutive samples, daylight, arrival, visit duration and return allowance. A two-hour stretch leaves exactly one possible start time for a 90-minute visit plus 30 minutes back. No current measurement, surge adjustment, open trail, crossing or safety inference. |

**Two promotion holds.** At 2 pm the current tidepool engine can reuse an 11 am to 1 pm period after the final opportunity passed. Deleting noon from that series still displays one continuous window. Reproduced both in the real gateway and client with simulated responses at 390 and 1280 px. A 502 hid the result and a subsequent valid load restored it. The candidate returns elapsed and unknown respectively. A gap cannot prove an empty day. The existing 45 comparisons remain intact.

**Resume here.** Inspect open PRs, especially shared coastal code, and preserve other sessions' work. The next focused change is the tidepool reader and its own UI. Validate the selected station and measurement age, use the current local clock independently of the last observation, separate forecast from measured conditions and never revive an elapsed window. Keep a later valid day available. Test gaps, missing measurements, time changes, stale cache, source recovery and explicit retry before switching one consumer. Do not change shellfish or beach driving by accident. Rerun strict replay and retire each known difference only when the original tool passes. Keep ferry daylight as a separate optional trip constraint. Additional opportunities include comparing ski lift hours with daylight and return travel, and park entry with route restrictions and the return deadline. Confirm each authority and actual schedule first.

### Reproduce the offline comparison

- Run `node --test tests/platform-windows.test.js tests/platform-regression.test.js`, `node scripts/verify-platform-windows.cjs`, and `node tests/platform/replay.cjs --strict island-visit@1`. Full `node tests/platform/replay.cjs --strict` currently returns 2 for the two tidepool holds. Normal replay rejects a changed baseline or an incorrect candidate. No strict rule was relaxed.
- For a dated source check, put the two saved NOAA JSON responses in an external directory as `9410230.json` and `8413320.json`. The [CO-OPS service](https://api.tidesandcurrents.noaa.gov/api/prod/) uses the catalog entry `coops-stations`. Request `datagetter` with the matching station and `begin_date=20261219&range=48&units=english&format=json&time_zone=lst_ldt&product=predictions&datum=MLLW&interval=h`. Keep the [original timetable](https://github.com/izworskic/chrisizworski-com/blob/3745ef23651eafdfac340eca96577af05a269d05/public/data/mackinac-ferry.json) beside them as `mackinac-ferry.json`. Run `node scripts/verify-platform-windows.cjs --samples DIRECTORY`. Do not commit raw responses or visitor plans.
- Both saved predictions gave a two-hour span ending at 1 pm local with the reviewed thresholds. Simulated checks at 10 am, noon and 2 pm yielded fits, too short and elapsed. The dated winter timetable held December 19 as uncertain and December 25 as closed. These are frozen examples. The replay clock and forecast expiry are synthetic. Repeated or skipped local hours are held until unambiguous times are available.
- The [adapters](../tests/platform/visit-windows.cjs) use a new package subpath in tests only. No scheduled requests or new dependencies. Release the core first, preserving the pinned commit in main history. Then recheck the site pin and CI before releasing this comparison. Each release requires owner approval. To reverse, restore the previous site pin and tests together before reverting unused core exports. Keep production rollout, browser validation and monitoring on the future consumer PR.

## Earlier release · river and launch evidence

The owner authorized building shared river calculations and a Lake Powell operator pilot. Preserve each tool's working path and record proof before widening use. Approval for #2443 applied to that release. Check GitHub for the latest PR heads, review threads, checks and actual merge state before doing anything else. This log describes engineering work, not a deployment record.

| Work | Owner and working branch under izworskic | Starting revision |
| --- | --- | --- |
| Versioned observations and operator records | national-outdoor-core · feat/observation-and-access-evidence-v1 | 5288dc22e8fcd8039cbca3280d61caa836ee0e2d |
| National Rivers | national-rivers · fix/river-sample-windows-v1 | 88fb7e3c39818e2645f84ff32259a66407b31128 |
| FieldState, ramps and this log | chrisizworski-com · feat/platform-evidence-powell-v1 | e086f225641c1342e515aacb2baeac05e17653b1 |
| Existing scheduled sweep | portfolio-sentinel · monitor/river-and-powell-evidence-v1 | 11e750794038039545ea22022d8672ccc98d5d5a |

### Current release checklist

Use the PRs as the live record. These are the first four release steps. Stop at the first row lacking evidence. Record the verified main commit, deployed response and any exceptions in that PR. Check for authorization covering this release before merging. Never infer approval from a check mark.

| Order | Change | Evidence to collect after the merge |
| --- | --- | --- |
| 1 | [Shared core #57](https://github.com/izworskic/national-outdoor-core/pull/57) | Keep the pinned SHA reachable on main. Verify root consumers and the existing Powell source. |
| 2 | [National Rivers #12](https://github.com/izworskic/national-rivers/pull/12) | Check [USGS 04174500](https://chrisizworski.com/api/national-rivers?site=04174500&lat=42.29&lon=-83.74). Require real anchor time when a six-hour change is given. |
| 3 | [Main site #2451](https://github.com/izworskic/chrisizworski-com/pull/2451) | Check [Huron](https://chrisizworski.com/api/fieldstate-live?domain=river&id=huron-mi&craft=tube&v=2.2) and [Powell](https://chrisizworski.com/api/fieldstate-live?domain=reservoir&id=lake-powell&draft=bass&v=2.2&access=v1). Compare the same instant, never two different observations. Check each vessel choice against the linked authority and verify the other lake path remains independent. |
| 4 | [Portfolio Sentinel #90](https://github.com/izworskic/portfolio-sentinel/pull/90) | Rerun the live probe after both producers ship. Resolve any remaining provider issues on their own evidence. Verify the normal main-push sweep includes hub-huron-national, hub-huron-float and hub-powell-operator. No new schedule. |

### Completed before this phase

- #2434 established the offline dependency map and replay suite. #2440 removed the nine original exceptions. #2443 added gauge retry and corrected the distinction between modeled depth and operator access. See [incident record](INCIDENTS.md). Do not reintroduce an exception.
- At the above baselines, the national adapter treated one sample as steady, a one-hour rise from 160 to 220 as a six-hour increase of 38%, blank discharge as zero and a future sample as current. The browser hid the future value. The FieldState adapter withheld those trends. Reproduce with synthetic inputs at USGS station 04174500. Preserve real zero and distinguish it from missing flow and from suitability for a trip.
- The [NPS table](https://www.nps.gov/glca/learn/changing-lake-levels.htm) separates houseboat, small motorized and non-motorized restrictions. On the December 18 page the Stateline auxiliary ramp differed for powered and unpowered visitors. The lake tool grouped kayaks and personal watercraft by draft. Keep vessel class separate from draft. Do not turn a depth calculation into access permission.

### Execution order

1. Publish an additive, versioned package interface with no new online service. Keep existing exports and unmodified consumers on their prior paths.
2. Compare both river implementations using the same station, times and units. Verify malformed, missing, future, conflicting, true zero, incomplete history and recovery. Preserve the distinct freshness and activity rules in each tool.
3. Check the exact ramp and vessel class against dated NPS information. Test unknown, stale, wrong ramp, restriction and closure overrides. Limit use to Lake Powell.
4. Record failure and recovery in existing verification and monitoring. Test 390 px and desktop, keyboard, cache behavior, source outages, reversal and ordinary unaffected tools. Check CI and obtain release approval. Verify actual responses after deployment.
5. Continue only from the first missing receipt below. Keep PR state in GitHub and refresh this file as evidence changes. Do not rely on a previous chat or temporary development directory.

## Remaining portfolio sequence

- Extend only when a second consumer has compatible evidence. Candidate river consumers include Trout Report, paddling and runoff. For access, compare ski operator reports and official trail closures before sharing policies. A trail ID alone cannot prove which segment is closed.
- Then address geographic matching, time-window intersection, seasonal context, changes since the last visit and fallback destinations. For each, identify the owner's existing decision, a second use, evidence quality, a single reversible pilot and an independent test of the visitor's answer. Keep private locations and estimates local.
- A possible first combined task is finding a different launch with verified access, enough water and sufficient travel time before sunset. Never recommend an alternative on incomplete evidence.

## Receipts

Checkpoint 1. Baseline and ownership recorded. No new consumer released.

Checkpoint 2. [Core #57](https://github.com/izworskic/national-outdoor-core/pull/57) adds two CommonJS subpaths. Both adopters pin `e905adefd085424f827d545f84694fbddd7c0c74`. Keep this commit reachable on main with a merge commit or replace both pins and reverify. Root exports are unchanged. [National Rivers #12](https://github.com/izworskic/national-rivers/pull/12) at `a522ce5f4e3da36482bf4b53a1593e5f623d5568` and core passed GitHub verification and preview status. National Rivers passed 49 tests and offline 390/1280 px browser checks including independent expiry with no polling.

From an installed site checkout run `node scripts/verify-platform-rivers.cjs ../national-rivers` with the installed trusted sibling revision above. All 17 paired checks passed. At 15, 30 and 60 minute cadences the complete series yields +38% and the one-hour series withholds the trend. Zero is a reading but cannot supply a float time. National Rivers keeps signed reversing discharge without calculating a percentage across reversal. FieldState requires positive flow for trip advice. Each uses its original age limit (three and four hours respectively). Site strict replay and 24 focused tests passed locally. Undo a river adoption by reverting that consumer's code and pin together. No new river provider calls or scheduling changes.

Next receipt due for the Lake Powell source adapter, browser decision, gateway and expiry checks. Neither river change has been released at this checkpoint.

Checkpoint 3. [The operator adapter](../lib/fieldstate/powell-access.js) consumes the existing National Outdoor Core `/api/breakout-live?id=lake-powell-ramp-status` data. The December 19 check of its 13 launch rows matched all 15 selected vessel cells against the NPS page independently. Treat the NPS page date as a publication date only. As a pilot policy, stop displaying status at the start of the fourth Arizona calendar day. Require exact names, column order, authority, plausible published minimum and a current gauge for a positive match. A reported closure always blocks a depth match for that vessel. The published minimum remains separate from the modeled concrete end. No per-ramp inspection time is available.

- The Powell page opts into `access=v1`. One bounded 3.5 second server call runs alongside the two USGS calls on a cache miss. Vessel changes stay local. Existing clients and the other 15 lakes make no operator request. No new route, browser request, personal input, analytics or ad configuration. Local gzip increase for the entire ramp page is about 2.6 KB, river page under 0.2 KB. Production performance still needs a release check. One baseline Powell request took over 12 seconds before returning successfully on a longer retry.
- Reversal belongs to the main site. Setting `POWELL_ACCESS_V1=off` in a deployment suppresses operator calls and shows unknown. For full rollback revert the client, API and package pin together. Do not remove the shared core paths until both adopters are back on their previous versions. The existing standalone lake page keeps its own policy throughout.
- Run `node tests/platform/replay.cjs --strict` (45 passing, no holds), `node --test tests/fieldstate*.test.js tests/platform-regression.test.js tests/powell-access.test.js tests/breakout-live-source-reliability.test.js` (34 passing), and `node scripts/verify-platform-water-browser.cjs` with Playwright and Chrome or CHROME_BIN. Offline 390 and 1280 px checks passed for keyboard controls, saved lake, class changes without fetching, stale gauge, report expiry, each individual outage, retry, Huron zero and incomplete history. These are simulated decisions. They do not verify production.
Checkpoint 4. All four branches have PRs. [The initial site gate](https://github.com/izworskic/chrisizworski-com/actions/runs/50503484017) passed 61/61 steps. The latest head must pass again. The protected National Rivers preview returned 376 cfs at 15:00 UTC on December 19 with a real 09:00 anchor and a -3% change. The new validator accepted it. Main site preview builds are disabled by design.

- The Huron page and probe use v2.2. An actual zero returns a measurement with no float estimate. The v2.1 error path is preserved. Tiny positive readings do not round to a reported zero. A failed gauge never returns zero.
- The [first live Sentinel check](https://github.com/izworskic/portfolio-sentinel/actions/runs/50503817881) verified 26/30 feeds. The old national and float responses lacked comparison times and the old Powell response lacked operator data. NDBC 45175 also returned HTTP 404 on an independent request. The station-specific seasonal rule requires a dated series. Do not infer winter removal from a missing file or weaken this check. Offline monitoring tests passed, including source loss and recovery. Treat current production coverage as pending until the live probe succeeds.
- This work covers two river adapters, a single operator pilot and three fixed public monitoring requests. It makes no claim of platform-wide migration. The next engineering task after verified rollout is to evaluate the same evidence against the first compatible additional river consumer. Start with the actual station, units, quality flags, observation history, freshness and decision policy in Trout Report. Keep an independent comparison before replacing any code.
