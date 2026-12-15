# Experience brief: Snorkel Today, West Hawaii (/big-island-snorkel/)

Experience OS 2.1.0 (manifest on main, reviewed 2026-12-08), run at the owner's request on PR #2291 before merge, 2026-12-13. Mode: IMPLEMENT (new tool, review before release). Creative review: SAME-AGENT, three-hat-v1, risk moderate (new page, no engine or source change in this pass).

## Visitor and decision

A visitor staying on the Kona or Kohala coast, often with family, deciding the night before or that morning: which snorkel spot should we drive to, and what time should we get in the water. Distance matters as much as calm: Mahukona to Hoʻokena is about 60 miles of coast road. The first useful answer is "how calm is the coast on this day, and the easiest calm spot", then "which calm spot is near us".

## Baseline (rendered in CI at 360, 390, 768 and 1440 px, head 18ddddd)

- First screen at 390 px: title, a four-line lede, a teal "Best bet" box, five day chips on two rows, two skill chips, a sunrise note, then the top card.
- On a calm day (Dec 13: 11 of 12 spots Go all day) the Best bet was Puakō, a rocky-access reef for confident swimmers, chosen by a tie-break on wave height. The visitor's real question that day is which calm spot suits them and is near them, and the page gave no geography beyond Google Maps links.
- Twelve full cards in rank order made a 9,700 px phone page. Each card repeated the same reason lines.
- The hour bar was labeled 7am to 4pm while windows read "7am to 5pm" (the last block is the 4 pm hour).
- Layout was close to Big Island Beach Day: hero, gradient answer box, ranked panels, "The rules, published".

## Research (checked 2026-12-13)

External: snorkelingquest.com Island of Hawaii guide (prose reviews and one Google map, no conditions); lovebigisland.com snorkeling (a dozen spots in prose, no map coordinates or conditions); snorkelbob.com daily Big Island report (10 spots with a 0 to 10 score, no method or update time, today only). Principle taken: a map is how people choose a spot here, and a conditions call is only trusted when it shows its source and time. Counterexample: hawaiiyeah.com daily updates contradict themselves (no advisory and brown water advisory in the same update).

Internal: Big Island Beach Day (coast-level call, one answer, a swell-percentile chart, no map) and Kona Manta Night (one site, one night, one go/no-go). Snorkel Today shares the data contract and published-rules section with Beach Day on purpose.

## Three concepts

1. **Ranked cards, tightened.** Keep the ranked list, shorten cards. Cheap, but no geography and still a Beach Day lookalike. Rejected.
2. **Coast board with map (selected).** Answer summarizes the whole coast ("Calm at 11 of 12 spots") and names the easiest calm spot (beginner entry and lifeguards first). A map of the twelve spots, each dot in the color of its call, sits beside (desktop) or above (phone) a compact north-to-south board: one row per spot with its call, calm hours and an hour strip. Tapping a row or a dot opens that spot's reasons, tide, entry and directions. The geography shows the day's pattern at a glance (for example Kohala rough, Kona calm).
3. **Where are you staying.** Pick a base (Waikoloa, Kailua-Kona, Keauhou, South Kona) and get the nearest calm spot. Useful, but honest drive times are not available without a routing source, and straight-line distance misleads on this coast. Held for later; the map covers the "near us" question visibly.

## Distinctiveness against the two closest hub tools

- Decision: spot and hour, not coast (Beach Day) or one site tonight (Manta Night).
- Composition and interaction: map plus selectable north-to-south board with connected selection; Beach Day and Manta Night have no map and no per-place selection.
- Shared on purpose: data contract, color steps, published rules section and source list.

## States

Selected ID drives the row highlight, the open detail and the map marker. Day and skill changes reselect the easiest calm spot. Missing data: "No call yet", grey dots, rows say "No reading". Map failure: the map hides or shows a short note, and the board still lists every spot. No JavaScript: the twelve static spot entries with notes and official links. Reduced motion: no smooth scroll.

## Technology fit

HTML, CSS and browser JavaScript as before. Leaflet 1.9.4 is already vendored in the hub (/vendor/leaflet/), with OpenStreetMap tiles and attribution as other hub maps use. No new dependency, no Vercel function, no build step. Python, Rust, C++ and Java add nothing here.

## Second pass (owner: "Add the next three", 2026-12-13)

- **Where you are staying.** A "Staying near" picker (Waimea, Mauna Lani, Waikoloa Beach Resort, Kailua-Kona, Keauhou, Captain Cook; positions checked against a place search) makes the answer name the nearest calm spot, adds straight-line miles to each row and a pin on the map. The page says "in a straight line" and shows no drive time, because no routing source is used. The choice is kept on the device and in the link.
- **Share a day and a spot.** The address keeps `day`, `spot` and `from`; a "Share this spot and day" button uses the phone's share sheet or copies the link. A shared link opens on that day with that spot open.
- **Photos.** Eight spots have a Wikimedia Commons photo of the place itself (CC BY or CC BY-SA, credit under each photo, details in `docs/BIG_ISLAND_SNORKEL_PHOTO_CREDITS.md`). Mahukona, Waiʻaleʻa Bay, Puakō and Hoʻokena have none, because no rights-clear photo of the place itself was found. Photos load only when a spot is opened.
