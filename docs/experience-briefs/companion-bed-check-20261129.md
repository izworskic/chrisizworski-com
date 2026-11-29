# Companion planting: from article to bed check (November 29, 2026)

Owner request: use the Product Engineering OS to transform one of the gardening guides.

## Routing record

- **Task / mode / canonical:** IMPLEMENT, substantial (a new interactive mode on an existing guide).
  Canonical `https://chrisizworski.com/companion-planting-zone-6a/`, source
  `public/companion-planting-zone-6a/index.html`. URL, title, description, H1 and schema unchanged.
- **Why this guide:** of the 17 catalogue guides, six were still plain articles and none had been
  touched since November 13, so no other agent's work was in flight. The tomato and frost tools were
  edited the same day by another agent and were left alone. Last spring freeze duplicates the frost
  tool and heirloom tomatoes overlaps the matchmaker. Companion planting had a real decision buried in
  a 12-row table and eight evidence sections.
- **Visitor decision:** "I am planning a bed. What can grow together, what should I keep apart, and
  what could I add to help?" Winter is bed-planning season.
- **Demand (Google autocomplete proxy, not Search Console):** the phrasing is crop-shaped
  ("what to plant with tomatoes", "what not to plant next to garlic", "companion planting for
  cucumbers"), plus "companion planting chart" and "companion planting garden layout". Search Console
  for this page: NOT MEASURED this session.
- **Capabilities used:** experience-investment (two concepts), garden tool value function
  (`benchmark:garden-tools`), playwright-browser-qa (local Chrome, 360/390/1280 px), plain-voice on
  every answer string. Rejected: any feed, API route, ML or map. The data already lives on the page.

## Two concepts

1. **Crop lookup.** Pick one crop, see friends and foes. Matches the crop-shaped searches.
2. **Bed check (selected).** Pick everything going into a bed. One plant gives the crop lookup;
   two or more check every pair and suggest a helper herb or flower that clashes with nothing.
   Covers the layout searches and the actual planning decision, so it is the lookup plus more.

## Rules the tool follows

- Every pairing is one the guide already states. Ratings (Strong, Good, Moderate) are the guide's
  own evidence labels and appear only on pairs from its evidence sections; pairings that appear only
  in the bed plans or quick reference are shown as "Not rated". Pairs the guide says nothing about
  read "No known conflict", never "works together".
- The one conditional pairing (tomatoes and the cabbage family, a problem when crowded) follows a
  spacing switch.
- Fixed while transforming: the quick reference blamed the tomato and corn conflict on "vine borer";
  the guide's own evidence section names corn earworm. The table now matches.
- Progressive enhancement: the answer card ships with a correct static tomato answer, and the plant
  picker stays hidden until the script wires it. The article below is unchanged.

## Evidence

- `benchmark:garden-tools`: the page joins the garden tool set at 100. Mutation-tested: a wrong pest
  name or an invented rating drops Correct to 0.
- `tests/companion-bed-check.test.js`: six tests on placement, answers, the spacing switch, ratings
  and suggestions.
- Browser: answer card starts at 704 px on a 390 x 844 phone, no script errors at 360, 390 or 1280 px.
  The quick reference table had pushed the page to 476 px wide on phones before this change; it now
  scrolls inside its own box, and the page no longer scrolls sideways.
- Cost: one static script and inline CSS. No function, cron or rewrite.

## Limits

No visitor behaviour observed. The benchmark is an automated proxy, not usability research.
Companion planting research at garden scale is thin; the tool says so on the page.
