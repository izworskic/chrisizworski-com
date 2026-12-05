# Homepage front redesign, December 5, 2026

Owner-approved redesign of the top of `public/index.html`. The full spec, with sources, is the
owner's private doc "chrisizworski.com Homepage Redesign Spec".

## Visitor decision

People reach the homepage mostly from the name query. The page has to confirm who Chris is, then
give a returning visitor a reason to check it again and a short path into the tools. The old first
screen held two navigation bars, five buttons, a map and 13 guide cards before any live reading.

## Two approaches compared

1. **Rotating hero slider over the existing sections.** Rejected. Baymard found 46% of homepage
   carousels have usability problems and that static sections perform as well; autorotation fails
   on mobile and with screen readers; Nielsen Norman Group recommends horizontal scrolling only for
   secondary content, with visible controls.
2. **Live strip plus user-controlled shelves (chosen).** Conditions sites people check daily
   (Surfline favorites, OpenSnow favorites) open on a row of comparable live readings. The strip is
   the return reason; shelves give scannable routes into tools without hiding anything from search.

## What shipped

- Right now in Michigan: aurora, Soo Locks traffic, Mackinac Bridge, new snow, Great Lakes water.
  A card shows only while its own data shows something happening. No calendar fallback. All five
  feeds send `s-maxage`, so most visits run no function. Ice stays off until `/api/ice-now` sends
  `s-maxage` (it currently sends `max-age` only).
- In season now: windows live on each card as `data-season`; an inline script shows today's cards
  (America/Detroit). Trout opener and Bridge Walk dates are computed from their rules.
- Four category shelves and the field guides: grid on wide screens, scroll-snap row on phones with
  a count and Previous/Next buttons. No library, no autorotation.
- Living Atlas map moved to `/michigan-atlas/`; the homepage no longer loads Leaflet.
- Dossier and Record links moved from the top ribbon into the About block.
- Visual V1 tokens applied to the new sections only (owner approved). Fonts and page paper unchanged.

## Name ranking protection

Title, H1, `#person` graph, 16 `rel="me"` links, 19 verbatim paragraphs and all identity links are
unchanged. `scripts/benchmark-homepage-redesign.mjs` now runs in `verify:all` (100/100, zero loss).
Its atlas and intent-filter value items were updated to score the atlas page and the shelves, per
owner decisions on December 5. No loss check changed.

## Distinctiveness

The first screen pairs live Michigan readings with a personal byline, rather than a hero photo or
bio block.

## Browser evidence

Playwright with system Chrome at 360, 390, 768, 1280 and 1440 px, live feeds served from captured
production responses: no horizontal page overflow, controls only on phones, JavaScript-off page
shows every card and the live tool links, atlas page renders its map container and six corridors.
The check caught and fixed a bug where a missing buoy reading (`null`) showed as 32°F, because
`isFinite(null)` is true in JavaScript.
