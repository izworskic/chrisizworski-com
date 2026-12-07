# Bay City river watch: map-desk redesign

**Intake (IMPLEMENT):** Owner's phone review rejected the replay-first layout and asked for the existing CARTO treatment and Soo-style ship visibility. One canonical remains `/saginaw-river-ship-watch/`; this branch is the redesign of the merged historical-only pilot. No indexing, new feed, visitor geolocation, ad changes or merge without owner approval.

## Review and selection

The earlier phone build placed static status, voyage selection, and explanation before the narrow river diagram. It had real data but did not read as a harbor monitor. Soo Locks puts the current status first, then has a real navigable river map with selected vessels; Duluth connects the ship to the map, shore view, and optional camera instead of treating them as separate essays. Bay City's distinct decision is whether reports refer to downtown or a ship only seen below it.

- **Rejected: split timeline-first briefing.** A newspaper-like passage ledger with a small optional map would tell a good history story but still requires several choices before locating either riverbank.
- **Chosen: compact river desk.** One honest status, real CARTO geography, downtown vs full-river controls, and three selectable shoreline pins. Mobile brings the map into the first screen; desktop keeps the public spot and selected ship alongside it. One historical example brings its track, source date, identity portrait, and vessel details together. Returning to today clears the drawing; it never makes a retrospective track look current.

## Technology decision

Use semantic HTML, scoped CSS, small browser JavaScript, the same-origin existing Leaflet runtime, and the site's existing CARTO browser config. No new map token, basemap service, hosting, frameworks, Vercel function, cron, or new AIS network request. The USGS bank overlay keeps geographic context if the CARTO config or tiles fail; if Leaflet or the archives fail, keep directions and original vessel and camera links useful. Python continues to serve offline evidence in the existing project only; a Rust, Java or WASM layer cannot fix a missing permission or outdated observation. No MapLibre/PMTiles migration under this explicitly CARTO redesign.

## Asset provenance

- Algoma Intrepid: Jacob A. Zdrojewski / USACE, Manitowoc, 29 April 2022, [original](https://www.lrc.usace.army.mil/Media/Images/igphoto/2003002998/), U.S. government public domain. Reference photograph, not the Bay City crossing.
- American Courage: U.S. Army Corps of Engineers, 2013, [reference photograph](https://commons.wikimedia.org/wiki/File:American_Courage_(10601882664).jpg), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/).
- Algoma Compass: JustSomePics, Owen Sound, 12 August 2020, [reference photograph](https://commons.wikimedia.org/wiki/File:Algoma_Compass_Owen_Sound_2020.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- The local resized WebPs are linked only when selecting a known reviewed AIS identity. Each retains its disclosed source, modification and license. No similar-looking or generated stand-in is substituted.
- City of Essexville's opt-in Smith Park player remains a lower-river view only. The page never represents the player as evidence of a downtown crossing.

## State matrix and acceptance

Default/no source: no verified next ship, map shows only shore pins and outlines. Archive A/B/C: map reveals only the selected vessel's documented track; reported dimensions and approved ship photograph appear together. Camera: no player inserted before click and closes on request. Map/network/no-script degradation: source and park links still work. Live AIS activation and validated pre-passage inference remain separate release holds, not placeholders labeled as real conditions.

Compare 390px and 1280px before/after; check 360, 390, 768, 1280 and 1440px, geometry/ship/spot behavior, right data labels, no live provider, photo and camera loaded only on demand, archive returning to today, and tile/Leaflet/JS failure. `node --test tests/saginaw-ship-watch.test.cjs`; `node tests/saginaw-ship-map-browser.cjs` with the existing Playwright/Chromium setup. Record actual public tile results separately from deterministic failure fixtures. No claim about production, search, or audience performance based on preview tests.

## Crossing-first follow-up (2026-12-03)

Intake: prior three ship-watch PRs merged; routing docs and distinct Mackinac/Marquette follow-up PRs open. Experience Investment lead for IMPLEMENT, Experience OS, Foundry, Production Engineering and Commercial Intelligence guards. Owner wants Soo-quality, differentiated tools, not more decorative panels. Existing Bay City visual treatment is the stronger reference and should be preserved. Source diagnosis: selecting an archived ship updates a lower detail card but the principal shore decision remains unchanged. Commercial terminals are present in existing source geometry but not plotted. Consider map-only route playback (reject: the visitor still has to infer the downtown decision) versus decision-and-map coupling (choose). Replace the existing decision text with the selected track's supported crossing result, reported bracket/time span, corresponding public shoreline reference, and selected ship photo immediately adjacent. Commercial docks from the existing USACE source are marked nonpublic, not new directions; existing three verified public locations and real AIS lines are preserved. Explicit reset returns to the no-live status. No live prediction, inferred loading, new provider, API, paid service, ad or index change. Existing HTML/CSS/JS/Leaflet suffice; no Python/Rust/Java runtime. Search demand and revenue NOT MEASURED; measure eligible crossing-case actions, public shore handoffs and repeat engagement privately. Browser regression exercises distinct upstream/downriver/return states, five widths, outage, real tile evidence and screenshots. Formal Foundry and independent visual review pending; no merge.

Downloaded and inspected the actual 390/1280 browser captures for 3d590aa771f6c96c8252adb52926e7a986e94290 (run 47166394554). The selected decision and exact credited ship portrait work, but the downtown extent is too broad and the channel blends into the land. Tighten the downtown bounds only; preserve the full river and actual fixes, increase sourced water-area contrast, disable tile fade, and mark CARTO ready only for a completed decoded tile batch rather than the first tile. Real screenshot assertions wait for the complete map. No new data or map provider. Re-run all exact-head checks and independent review.

## Owner-directed Duluth parity
The previous Bay City CSS set a white rectangular backdrop and blanket SVG fill, overriding the shared vessel shape's intended rendering. Remove those styles; use Duluth's actual shipIcon class/anchor contract, SeawayVesselIcons size selection and the existing Soo vessel stylesheet, including distinct hatches/windows and selected orange hull. This is not a new icon design or a literal image of the specific ship. Add computed-style browser assertions for the transparent background and shared colors, and retain the real tile screenshot gate. The archive lacks reported COG/heading, so no rotation. Approach-timing work is a separate offline evidence gate, not a new live AIS request.
