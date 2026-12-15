# Michigan Paddling Map: Experience OS pass (2026-12-14)

Owner ask (Dec 14, before merging PR #2298): run the map through the Experience OS and every relevant skill to a score above 90, differentiate it from what is already on the internet, and give people reasons to come back.

Page: /michigan-paddling-map/ (new). Reviewer: the implementing agent, SAME-AGENT three-hat, non-blind. Evidence kinds: automated (Playwright in CI, unit tests) and expert (same-agent). No human testing; no visitor data yet.

## Visitor job

- Persona: Michigan canoe and kayak paddler, trout angler or livery-trip planner, usually on a phone, deciding where and whether to float this weekend.
- Decision: which river, which put-in and take-out, and is today's water reasonable for the date.
- First useful answer: how Michigan's rivers compare to normal right now, then one river's launches and float times.

## Outside references (research recorded Dec 13 in the task notes, reused)

- Paddling.com locations and /launches: a directory of about 48,000 launches with an app and an embed; no live river conditions, no float times. Its map page refused fetch.
- RiverApp: about 40,000 gauges, alerts and community notes, whitewater-first; no stated runnable ranges for Michigan flatwater.
- Minnesota DNR water trail map: rates gauges in plain bands (Very High to Scrapable). Principle taken: plain bands, not raw cfs.
- Huron River Water Trail conditions page: links gauges and says compare to seasonal medians but gives no meaning. Principle taken: say what the band means for a paddler.

Differentiation that none of these offer together: a statewide "rivers today" answer, each river compared to its normal for the calendar date, every launch with every take-out downstream, dams in between, and the latest start before sunset.

## Internal comparisons

- /river-tubing-float-conditions/: live USGS flow for tubing; one river at a time, no launch network or trips.
- /manistee-river-map/ and /au-sable-river/: deep single-river guides. The map now hands off to both from their river views.

## Three concepts

1. Rivers-first board: statewide answer, river list with bands, river and launch detail. Chosen.
2. Float wizard: river, put-in, take-out steps; strong for planning, slower for the "is it running" question and weak for browsing.
3. Full-screen map with a bottom sheet: familiar, but the statewide answer becomes a map legend and the phone first screen shows no answer.

Chosen because the decision people make first is "which river is running right," and only concept 1 answers it in the first screen on a phone while keeping the map.

## What changed in this pass

- Statewide answer first: counts of rivers with float trips running typical, low and high, a one-line mix bar with counts, and the USGS reading time.
- Rivers today list in the panel: each river's live flow against its normal for the date at its best gauge (a gauge that still reports and has a normal range wins over a closer silent one), percent of usual, and launch count. Rivers without a comparison sort last.
- River view: its read, its launches with trips, save, and a guide handoff where one exists.
- Launch view: back links, save the river, share; the read uses a reporting gauge on the same river within 60 km when the matched one has gone quiet.
- Saved rivers (browser only, `ciz:paddling-map:rivers:v1`): shown first on return with a since-last-visit line; clear control.
- Shareable links: `?river=`, `?site=` and `?site=&to=` (take-out marked on open); shared links land on the launch, not the header.
- Unnamed access points named by their place on the river ("Unnamed access, 3.5 mi below Riverbend Natural Area Access").
- Missing water temperature now one short note instead of two repeated lines; plurals fixed.
- One-tap "Did this answer your question?" (answer_feedback) and GA4 events for river and launch opens, saves, shares, take-outs and handoffs.
- Visual Discovery: data-led preview (every launch plotted, float-trip launches in teal), 1200x630 social and 1200x675 Discover JPEGs, og and Twitter large image, ImageObject.
- Data: `normals-day/MM-DD.json` (every gauge's normal range for one date) so the list needs one small file; per-gauge fallback until it publishes.

## Technology fit

HTML, CSS and browser JavaScript on the existing engines. Rejected: a Vercel function (cost; the browser can read USGS directly), Python (no new analysis needed), Rust/C++/WASM (no CPU-bound work), a framework (one page). Cost added: none on Vercel; 366 small files on the data branch on the next weekly publish.

## Return contract (return-visit-design)

- Visitor and decision: paddler choosing a river and float.
- State that changes: USGS flow (15-minute readings) against the date's normal.
- What the visitor saves: a river.
- Changed answer on return: saved rivers first, with today's band and what it was on the last visit.
- One action from it: tap the river for its launches and trips.
- Channels: none yet. Next candidate: condition-alerts calendar or RSS per saved river, no push (owner decision 2026-11-24).
- Cost: no function, no build.
- Baseline: NOT MEASURED (new page). Success test: returning-visitor share for this page in return-metrics after 28 days, then 60.
- Ethics: band comes from a named source with its time; stated as descriptive, never "safe"; one-step clear; no account or ID.

## Skills run

| Skill | Result |
| --- | --- |
| experience-investment, Experience OS 2.1 | Scored below; three concepts, two outside and two internal comparisons |
| return-visit-design, my-spots-offline | Contract above; saved rivers and since-last-visit built. Offline service worker not built (NOT VERIFIED; next) |
| share-and-embed | Share links and share button built; embed widget not built |
| answer-feedback | Built; read-back NOT MEASURED until 50 responses |
| tool-handoffs | Au Sable and Manistee guide handoffs. Boat launch page link waits for its measurement window |
| hydrological-intelligence | Best-gauge choice per river and per launch; normals by calendar date |
| freshness-watch | Reading time shown; stale readings say when the gauge last reported. Sentinel registration not done (other repository) |
| plain-voice | Copy rewritten in this pass; no figures of speech |
| web-quality-accessibility | Buttons for every map choice, 44px targets, keyboard path tested in CI, pills meet AA on their tints (dark text on light fills). Screen-reader pass NOT VERIFIED |
| web-quality-seo, search-image-preview, Visual Discovery | Title 54 and description 151 characters; canonical, Person identity unchanged; large preview added |
| search-demand | NOT MEASURED: the private analytics repository could not be attached from this session |
| vercel-cost-guard | No function, no build change |
| playwright-browser-qa | CI workflow: 360, 390, 768, 1440; first screen, river view, save, search, shared float, share, return, USGS outage |
| photo-sourcing | Not used: the preview is the data itself; no rights-cleared river photo was in reach |

## Scores (EVS 2.1, same-agent, non-blind, from CI screenshots)

Baseline (eec98350): U 78, D 72, V 70, I 78, C 76, R 65. EVS 73.7. Vetoes failed: missing-data dominance (a 1993 gauge read "No reading" at the top of a popular launch, temperature "not reported" twice), generic identity.

Candidate (this branch): U 92, D 91, V 88, I 91, C 89, R 92. EVS 90.6; every dimension at or above 85.

- U: statewide answer, river list, trips with sunset start times, live gauge fallback.
- D: one line says how the state's rivers compare today; each row has one band; the launch read says what the band means for a paddler.
- V: dark answer panel with a mix bar, colored bands, the river highlighted on the map. Still a light card system without place photography, so held at 88.
- I: master and detail views, rivers-first search, take-out marked on the map, deep links, save and share.
- C: plain wording; fine print kept to the method and the safety line.
- R: saved rivers with what changed, shareable floats, and a statewide live answer that the outside references do not offer.

Vetoes: all clear on the candidate. Missing-data dominance cleared by best-gauge choice and sorting rivers without a comparison last. Map afterthought: no, the map highlights the chosen river and take-out. Misleading certainty: bands are described as descriptive, with the gauge, its distance and the reading time.

## Second pass (owner: "one more pass", Dec 14 8:08 AM)

Changes, each aimed at the lowest scores (V 88, C 89):
- Launch dots with float trips now take their river's level today (typical green, low amber, high red, no reading teal), so the map itself answers where the water is normal. Other launches keep their kind; canoe and kayak moved to purple so it no longer reads as "typical". Legend says both.
- River and launch views show a seven-day flow line from USGS 15-minute data with today's typical range shaded, and a plain rising, falling or steady line (24-hour change beyond 10 percent). One extra USGS request per opened river; hidden when the gauge is not current or the request fails.
- Desktop header puts the title and the statewide answer side by side, so the answer, the colored map and the river list all sit in the first screen at 1440 px.
- River list wording cut to one sentence; the gauge note moved to the fine print; the duplicate safety disclaimer dropped from the list (it stays with each read and at the foot of the page).

CI browser run on the new head (Dec 14, about 8:00 AM readings): all four widths pass; the Grand River view shows "Steady over the last 24 hours." with the chart; Keystone Landing shows the Au Sable above its typical range at 124% with its chart.

Rescore (same-agent, non-blind): U 93, D 92, V 91, I 92, C 90, R 92. EVS 91.9, up from 90.6. All vetoes clear.

## Engineering three-hat (risk: moderate)

- White: unit tests (paddle engines and page, 49 pass), CI browser QA at four widths, hub benchmarks for SERP length, canonical indexing, sitemap, tool network, SEO and boat launches pass. All PR checks are green on the final head; the freshness check, which is not a merge gate, still flags /synced-national-tools/ from main.
- Black: USGS down shows "River gauges did not answer" with launches and trips still working; storage blocked falls back to the normal page; HTML from data goes through esc(); no directions links.
- Red: copy is plain and specific; saved data stays on the device.

## Not measured

Human task completion, return visits, answer-feedback yes rate, search demand, screen-reader behavior, offline use.
