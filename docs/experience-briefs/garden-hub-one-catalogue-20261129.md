# Gardening hub: one catalogue, compact rows (November 29, 2026)

Owner request: shorten `/michigan-gardening/`, where most tools were listed three or four times,
and replace the "0 plantings · 0 observations" label a first-time visitor saw on the field
journal card.

## Routing record

- **Task / mode / canonical:** IMPLEMENT, existing hub page, `public/michigan-gardening/index.html`
  (canonical `https://chrisizworski.com/michigan-gardening/`). Treated as substantial: a rework
  spanning several sections that removes repeated listings.
- **Visitor decision:** "Which garden tool answers my question?" The question door near the top
  answers it. The catalogue lower down exists to list everything, with a description, for
  visitors who browse and for search.
- **Observed friction (390 px, local Chrome, fixed date Nov 29 2026):** 14,451 px of page. The
  tools appear in the question door (2,742 px), again in a seven-card "Interactive Gardening,
  Frost & Seed Tools" suite (1,463 px), and again in a 17-card catalogue (5,739 px) where every
  card also repeats its own title link as a button. Five of the seven suite cards duplicate
  catalogue cards; only The Living Garden and the Lawn Advisor are unique to the suite.
- **Baseline:** `main` at 036f7ad2, green. Change intake: no open PRs.
- **Capabilities used:** experience-investment (two concepts), playwright-browser-qa (existing
  `scripts/verify-garden-home-browser.cjs` at 360, 390, 768 and 1440 px), web-quality-seo
  checkpoint, plain-voice for the one changed sentence. Rejected: custom-basemap, photo-sourcing,
  any intelligence skill (no engine, data or source change), vercel-cost-guard beyond a note
  (static HTML and CSS only).

## Two concepts

1. **One catalogue, compact rows (selected).** Drop the five duplicate suite cards and keep the
   two unique ones. Drop the repeated button under each guide; the title is the link and gets an
   arrow. On phones the guides in each group become rows in one panel instead of 17 boxed cards.
   Every description stays visible, word for word.
2. **Category drawers (rejected).** Each of the four groups closed in a `details` element. The
   page gets shorter still, but the browse list the catalogue exists to provide sits behind four
   extra taps, and the shared hub search would need to open drawers on a match.

Closest site pages: `/tools/` (category directory with cards) and `/national-tools/` (hub with
search). Both keep a single listing per tool; this change brings the gardening hub in line with
that rather than inventing a new layout.

**Technology:** existing static HTML and CSS. No JavaScript change for the catalogue; one line in
`field-journal-ui.js` for the empty state. Python, Rust, Java and a framework add nothing here.

## What changed

- Suite: 7 cards to 2 (Living Garden, Lawn Advisor). Removed cards pointed at
  `/zone-6a-planting-calendar/`, `/michigan-frost-dates/`, `/michigan-soil-temperature/`,
  `/heirloom-variety-matchmaker/` and `/seed-saving-lab/`, all still linked from the catalogue
  and the question door. The intro sentence now says the tools are grouped below.
- Catalogue: 17 `a.card-link` buttons removed (each duplicated its card's title link). The FVF
  Tomato Blog Posts card had no title link, so its link moved onto the title. Guide count,
  titles, badges and descriptions unchanged.
- Field journal: the summary keeps its static invitation until something is saved, instead of
  "0 plantings · 0 observations". Counts appear as before once a planting exists.

## Evidence

| Width | Before | After |
| --- | ---: | ---: |
| 390 px page height | 14,451 px | 12,383 px |
| 1280 px page height | 7,426 px | 6,926 px |
| Suite (390 px) | 1,463 px | 693 px |
| Catalogue groups (390 px) | 5,739 px | 4,457 px |

- `benchmark:hub-features` mean 99.9, lowest 98, unchanged; its catalogue link check now reads
  guide title links.
- `scripts/verify-garden-home-browser.cjs` passes at 360, 390, 768 and 1440 px; guide title
  links are checked for 4.5:1 contrast against their card, and the empty-journal restore case
  now expects the invitation text.
- Identity/search: title, H1, canonical, Person `@id`, byline and JSON-LD unchanged. No guide,
  description or unique link removed; 22 duplicate links removed (5 suite cards, 17 buttons).

## Limits

No visitor behaviour was observed. Page height is a proxy for effort, not a result. The
question door (2,742 px at 390 px) was left as designed; it is the page's router.
