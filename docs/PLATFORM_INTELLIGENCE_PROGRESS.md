# Platform intelligence work log

Updated December 19, 2026. [Engineering procedure](PLATFORM_INTELLIGENCE.md) · PE-004.

## Resume here

The owner authorized building shared river calculations and a Lake Powell operator pilot. Preserve each tool's working path and record proof before widening use. Approval for #2443 applied to that release. Check GitHub for the latest PR heads, review threads, checks and actual merge state before doing anything else. This log describes engineering work, not a deployment record.

| Work | Owner and working branch under izworskic | Starting revision |
| --- | --- | --- |
| Versioned observations and operator records | national-outdoor-core · feat/observation-and-access-evidence-v1 | 5288dc22e8fcd8039cbca3280d61caa836ee0e2d |
| National Rivers | national-rivers · fix/river-sample-windows-v1 | 88fb7e3c39818e2645f84ff32259a66407b31128 |
| FieldState, ramps and this log | chrisizworski-com · feat/platform-evidence-powell-v1 | e086f225641c1342e515aacb2baeac05e17653b1 |
| Existing scheduled sweep | portfolio-sentinel · monitor/river-and-powell-evidence-v1 | 11e750794038039545ea22022d8672ccc98d5d5a |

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
- Run `node tests/platform/replay.cjs --strict` (45 passing, no holds), `node --test tests/fieldstate*.test.js tests/platform-regression.test.js tests/powell-access.test.js tests/breakout-live-source-reliability.test.js` (33 passing), and `node scripts/verify-platform-water-browser.cjs` with Playwright and Chrome or CHROME_BIN. Offline 390 and 1280 px checks passed for keyboard controls, saved lake, class changes without fetching, stale gauge, report expiry, each individual outage, retry, Huron zero and incomplete history. These are simulated decisions. They do not verify production.
- First outstanding receipt is Sentinel monitoring and final CI. Use GitHub to check current PRs and owner release authorization. Release in order, then verify observations, anchors, closure precedence, source loss and recovery on the affected routes. Never promote on a successful HTTP status alone.
