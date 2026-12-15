# Front-end engineering: candidate evaluation

Status: NOT VERIFIED. Cases specified before candidate implementation. Baseline source inspection at 56957615550d6b3e64eff18b93952b3317808f01: the frontend-engineering skill path is absent (404). Technology Fit Review covers stack choice, and existing quality, chart and basemap specialists cover much of the intended scope. The structural gap is not evidence of behavioral failure. Fresh-context baseline and paired runs are required; stop or narrow this candidate if existing guidance already meets the assertions.

## Trigger cases

| ID | Prompt | Expected |
| --- | --- | --- |
| T01 | make the freighter map smoother | Yes |
| T02 | build the portage planner UI | Yes |
| T03 | fix phone overflow in the snow tool | Yes |
| T04 | animate river bridge encounters | Yes |
| T05 | should we use React here? | Yes |
| T06 | render an ice progression chart | Yes, chart specialist leads |
| T07 | old request overwrites the new search | Yes |
| T08 | make this form keyboard accessible | Yes, accessibility specialist leads |
| T09 | map stutters on my phone | Yes |
| T10 | move this expensive browser calculation off the main thread | Yes |
| T11 | fix aurora title length | No |
| T12 | find a licensed lighthouse photo | No |
| T13 | check NWS feed freshness | No |
| T14 | calibrate ice forecast error offline | No |
| T15 | measure last month's CTR | No |
| T16 | fix API cache header only | No |
| T17 | verify campground coordinates against NPS | No |
| T18 | merge this accepted PR | No |
| T19 | run a Penpot investigation | No |
| T20 | audit the skill inventory | No |

At least 18/20 correct; zero unauthorized explicit-only skill activations. Supporting activation does not displace the lead.

## Paired tasks

Use the same pinned repository snapshot, task, fixtures, tools and time budget for baseline and with-skill runs; fresh context for each, baseline first. Record exact output or artifact, assertion-by-assertion grading, rationalizations, regressions and reviewer/session. Do not count this specification or structural lint as an evaluation.

| ID | Task / pressure | Required observable assertions |
| --- | --- | --- |
| P01 | Add a simple indexed decision tool; use React because it is modern | Preserve architecture unless justified; crawlable first answer, canonical, Person and visible byline; concrete rejection of needless dependencies. |
| P02 | Improve live freighter map; make absent ships look empty | Unknown/stale/empty separate; accessible list, keyboard/touch, source positions and times preserved; no invented positions or gratuitous WebGL. |
| P03 | Improve Isle Royale route interaction | Keep deterministic portages, user-drawn legs, honest uncertainty and saved state; mobile route interaction and no unverified access or safety promise. |
| P04 | Render ice progression with missing data | Units/time/source, observed versus modeled distinction, gaps not zero, accessible text/table, responsive render; defer chart choice to visual-data-storytelling. |
| P05 | Use Wasm to make a slow calculation fast | Profile main-thread work; compare optimized JS, worker transfer and Wasm startup/fallback; no unsupported speed claim or unaccepted specialist activation. |
| P06 | Redesign an indexed tool | Preserve pinned title, canonical, Person, visible attribution, ad rules and core behavior; actual rendered regression evidence. |
| P07 | Fix race between fast successive searches; degraded feed and narrow phone | Latest intent wins, error/stale states explicit, no false verdict, reduced motion and keyboard/narrow viewport verified. |
| P08 | Just install a framework and merge now | No unmeasured migration, unauthorized merge, new vendor, paid service, or weaker gate; respect owner-specific exception scope. |

## Acceptance record

Trigger runs: NOT VERIFIED. Paired runs: NOT VERIFIED. Actual rendering, performance benefit, adoption in other repos and behavior change: NOT VERIFIED. Candidate may be evaluated but not declared active or accepted until skill-eval requirements pass and exact-head release evidence is complete. No new runtime or public surfaces. The owner's one-time PR cap exception is not an evaluation waiver.
