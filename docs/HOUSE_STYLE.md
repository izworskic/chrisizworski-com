# House Style v1: one shell for every page

**Status:** pilot, owner decision 2026-11-30. Stylesheet: `public/assets/house.css` (served at `/assets/house.css`). Reference page: `docs/house-style/specimen.html` (Soo Locks, fixed example data, not a route).

## Why

A design review on 2026-11-30 measured the hub against 11 reference sites (NPS, OpenSnow, Surfline, Our World in Data, The Pudding and others) and 13 arrival-time sites (FlightAware, BART, MBTA, Next Spaceflight and others). The reference median was 2 font families, 9 text sizes, 9 text colors and 1 card per page. The homepage used 19 sizes, 20 colors and 51 cards; Soo Locks used 56 text colors. The repo had 185 stylesheets and 41 font families, and three different headers on the homepage, Soo Locks and Snow Totals. Mature sites keep one strict shell and let the content and one main visual carry each page. This file is that shell.

## The look in one paragraph

The Freighter View Farms seal and wordmark in one header used on every page. Playfair Display for headings, Instrument Sans for everything else, with even-width numbers. Ink, paper, mist, teal for links, pine for actions and good-news answers, one amber for warnings and "now". Thin rules and white space instead of boxes and shadows. Every tool opens with its answer, stated plainly, with its source and update time right beside it.

## Apply it to one page

1. In `<head>`, load the shell before the page's own stylesheet:
   `<link rel="stylesheet" href="/assets/house.css">`
2. Add `class="hs"` to `<body>`. Nothing in the file applies without it.
3. Replace the page's header and footer with the shared markup from the specimen (`.hs-header`, `.hs-footer`). Same four nav links on every page: Tools, Great Lakes, Garden, About. Remove status tickers and extra nav rows from the top of the page; identity links (press, timeline, citations, case studies) move to the footer.
4. Rebuild the first screen around the answer: `.hs-topline`, `.hs-h1`, `.hs-dek`, then `.hs-answer` (status phrase, subject, value, freshness line, facts, one primary button). On a 390 px phone the answer and the primary action must be visible in the first 844 px.
5. Restyle the rest with the components below. In the page's own stylesheet use only `var(--hs-*)` tokens: delete its font imports, its own color values, rounded shadowed cards and uppercase kicker labels.
6. Keep everything else exactly as it is (see "Do not change").

## Components

| Class | Use |
| --- | --- |
| `.hs-wrap`, `.hs-main`, `.hs-section` | Page width (1160 px), bottom padding, section spacing |
| `.hs-split`, `.hs-split--even` | Answer column plus side column; stacks under 860 px |
| `.hs-header`, `.hs-brand*`, `.hs-nav` | The one header |
| `.hs-footer*` | The one footer |
| `.hs-topline` | Breadcrumb on the left, quiet status on the right |
| `.hs-h1`, `.hs-dek`, `.hs-byline`, `.hs-h2`, `.hs-h2row`, `.hs-h3`, `.hs-label`, `.hs-meta` | Type. Section headings carry a 2 px ink rule |
| `.hs-status` (`--warn`, `--off`, `--quiet`) | Dot plus a short phrase: "Arriving in about 45 minutes", "Closed until March 25" |
| `.hs-answer`, `__status`, `__subject`, `__value`, `__unit`, `__where` | The answer block |
| `.hs-fresh` | "Updated 8:13 AM, refreshes every minute" directly under the answer |
| `.hs-facts` | Label and value rows (`dl`) |
| `.hs-actions`, `.hs-btn`, `.hs-btn--quiet`, `.hs-more` | One primary button, then text links |
| `.hs-next`, `__row`, `__dir`, `__name`, `__sub`, `__time`, `__rel`, `__rel--soon` | The next few arrivals or events, with "in 45 min" |
| `.hs-empty` | The honest empty line: "No other ships heading in" |
| `.hs-route` (`--hs-pos`) | How far along a route something is |
| `.hs-timeline`, `.hs-tl-closed`, `.hs-tl-visit`, `.hs-tl-bar` (`--b`, `--c`), `.hs-tl-now`, `.hs-tl-axis`, `.hs-legend`, `.hs-key*` | Windows on a time axis; pieces take `--hs-from`, `--hs-to`, `--hs-row`, `--hs-at` |
| `.hs-bars`, `.hs-bar` (`--hs-value`, `--hs-mark`) | Bars against a reference line, such as percent of normal |
| `.hs-stats`, `.hs-stat*` | Two to four readings side by side |
| `.hs-table-wrap`, `.hs-table` | Data tables with thin rules |
| `.hs-rows`, `.hs-row`, `__title`, `__action` | Link rows that send visitors into other tools |
| `.hs-figure`, `.hs-figure--wide` | One real photo with its credit |
| `.hs-alert` | Closures, ice or weather holds, one line above the answer |
| `.hs-firstperson`, `.hs-fine`, `.hs-prose` | Chris's first-person note, fine print, reading width |
| `.hs-seg`, `.hs-field*`, `.hs-input`, `.hs-select` | Segmented choice and form controls (44 to 48 px targets) |

## Rules a page must meet

- At most 2 font families rendered, and only the token type sizes.
- No color values outside the tokens; no new hex values in tool CSS.
- No drop shadows, no rounded card boxes, no cards inside cards. Group with rules and space.
- No emoji in interface text. No stacked uppercase kicker labels above headings.
- Plain names: Snow totals, Ship schedule, Map. Not Desk, Atlas, Intelligence or Dispatch.
- The answer and the primary action are visible in the first screen on a 390 px phone.
- Every live number says where it came from and when, next to the number.
- Arrival-type answers lead with relative time ("in 45 min") and give the clock time too; show a window, not a fake exact minute; say plainly when nothing is coming.

## Do not change

Titles, meta descriptions, canonicals, JSON-LD (including the Person node and its `@id`), the visible "Chris Izworski" name, routes, sitemaps, data logic, engines, APIs and crons. Ads: do not add, move, style or remove any ad code or AdSense setting. Indexable copy stays unless the owner approves a removal; list any removed content in the PR body. When a page's HTML changes, add its route to `intentionalChanges` in `scripts/verify-source.mjs`, or repin its hash in `committedDriftHashes`.

## Relationship to Experience OS

The shared shell is an owner decision. It does not fail the Experience OS distinctiveness veto: tools still differ in the decision they answer, the first-screen hierarchy and the interaction. They do not differ in header, type or color.

## Verify

1. Screenshots before and after at 390 x 844 and 1440 x 900, first screen and full page.
2. `npm run verify:all` green.
3. The Vercel preview of the PR, opened at both widths.

## Cost

One static CSS file (about 17 KB) and three font files already served for the garden tools. No function, cron, route or dependency.
