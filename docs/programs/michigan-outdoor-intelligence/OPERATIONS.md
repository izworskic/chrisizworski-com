# Michigan Outdoor Intelligence Program

Help someone choose where to go, when to turn back, and what to do if a plan stops working. Start with existing tools. A new decision need not be a new URL.

## Pick up the work

From the site root run `node scripts/michigan-outdoor-program.cjs --next`. Resolve the owning repository and check open PRs and deployed behavior before starting another change. Keep the winter pilot, ice work and waterfall work independent. The program is an advisory workflow inside [Product Engineering](../../PRODUCT_ENGINEERING_OS.md).

| Command or file | Purpose |
| --- | --- |
| `node scripts/michigan-outdoor-program.cjs --list` | Find the 24 initial U.P. visitor decisions, grouped by season and kind. |
| `node scripts/michigan-outdoor-program.cjs --show munising-pair` | Inspect the question, source IDs, tool URLs, rule that reverses the choice and proof required. Substitute any decision ID. |
| `node scripts/michigan-outdoor-program.cjs --json 2027-03-01` | Examine the active season and the 60–90 day preparation window. Months are planning buckets. Check current conditions independently. |
| `node scripts/michigan-outdoor-program.cjs --check` | Validate references against the live checkout of the tool registry and source catalog. This checks identifiers, not service availability. |
| `node scripts/benchmark-munising-pair.cjs` | Apply the existing decision comparator to the synthetic, paired Munising tasks. |
| [Portfolio](portfolio.json) | Dated inventory, proposed home among existing tools, four reusable capabilities, source index and evidence. A proposed home does not confer implementation ownership. |
| [Queue](queue.json) | Current work, reasons and next actions. Preserve the inventory even for ideas put on hold. |

The [U.P. Travel activity guide](https://www.uptravel.com/outdoors-recreation/) prompted the inventory. Reuse means the computation already exists. Improve means the current tool owns the question but leaves a constraint unresolved. New means the decision was absent in the reviewed tools. Combine means the answer changes when two existing capabilities are joined. These are hypotheses about this portfolio. Recheck code and primary sources when picking up a case. Source IDs point to [catalog](../../outdoor-sources/README.md) candidates, including options that may be unsuitable. The evidence links identify the inspected rule or implementation. No new feed is authorized.

## Plan and measure

1. Respect an active owner request and fix known visitor errors first. The command shows pilots, repairs and seasonally relevant research in that order. Within a tier, queue order reflects editorial judgment. Only queued ideas compete. A winter calendar cannot establish winter access.
2. For discretionary work run `node scripts/growth-next.cjs` and use the [Commercial Intelligence scorecard](../../PRIVATE_COMMERCIAL_SCORECARD.md). Check collection health, equivalent dates and query coverage privately. Compare expected sustained incremental daily site revenue across useful options, including displacement and effort. Separate Search Console reach from eligible AdSense earnings. Where evidence is weak, label the outcome unmeasured and run the smallest useful comparison. Never put private numbers here.
3. State the strongest alternative, reversal and reason to defer before drawing. Apply [decision value](../../DECISION_VALUE.md), [tool design](../../TOOL_DESIGN_WORKFLOW.md) and current [Experience OS](../../../design-systems/experience-os-v1/docs/EXPERIENCE_OS_2.md) once. Test the interactions, failed sources and unchanged primary journey on actual rendered pages. Keep creative judgment and repository verification distinct.
4. On handoff update the queue entry with the owning PR or release, evidence and next step. Use pilot for active work, repair for a confirmed gap, research for an open hypothesis, monitor for measurement after release, hold for a blocked item or done to retire a task. When a prerequisite is fixed, revise its action and state so it cannot keep winning. Never infer release from this file.
5. Compare the same visitor decisions before and after. Record correct choices, unjustified recommendations, misses and unnecessary deferrals. Review the first complete 28 days and a comparable follow-up window when possible. Separate seasonal demand changes and simultaneous releases. Avoid expansion if the simpler alternative works as well.

## First application and sequence

**Munising winter.** Open [Winter Trails](https://chrisizworski.com/michigan-winter-trails/#munising). Released in #2424. The park's second ski lot serves the marked snowshoe trail. The club separates its lodge and upper lot. Check both activities against one lot first. Take the later planned return. A date on a ski update is supplied by the visitor. The optional report uses the existing winter catalog, regional area points and the Snow Totals endpoint. The shared winter reader rejects packets at least three hours old, unmeasured values, future reports and reports at least 24 hours old. The pilot takes the newest eligible report within 20 miles, with distance breaking ties. Compare Eastern dates only. A newer report does not prove snow fell after grooming. Check access and the sources again each season.

**Existing commitments.** Run `node scripts/check-pictured-rocks-schedule.cjs` to compare the 2027 operator page with the reviewed calendar. Investigate mismatches before changing the timetable. Resolve ambiguous collecting filters separately. Before adding a waterfall stop, subtract required dock arrival time, parking, the upper walk estimate, both drives and a reserve. Withhold a verdict for unknown travel or parking. Keep other plans when a departure changes.

**Spring and summer.** Check the separate western waterfall work before evaluating Black River runoff. Compare to a gauge alone with ice flags and dated observations. For summer, try one verified Wagner Falls visit, Sylvania carry logistics and a dated insect comparison. A basin correlation or wind direction alone cannot establish the experience at a specific place.

**Longer term.** Keep the trip date, time zone, party, fixed events, limits and evidence age in the existing Outdoors Now planner if the pilots show value. Let specialists return a feasible interval, unresolved checks and reasons for exclusion. Test losing one leg without losing a reservation. Avoid building a second itinerary engine before that test.
