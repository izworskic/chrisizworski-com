# What can the visitor decide now?

Owner direction · December 17, 2026 · Applies to every tool, website, hub and guide, new or existing, in every season.

**Maximize the number of real decisions people can make correctly by connecting evidence they would otherwise have to interpret themselves.** Start with the activity, place, time and constraints. Give the visitor an answer that changes what they can do, the reason it matters and a practical next step. Preserve a useful way forward when the evidence runs out.

## Before choosing a layout or funding a build

Complete this sentence in the existing brief, issue or plan.

> Someone trying to ___ at ___ must choose between ___ and ___. Today they have to reconcile ___ with ___. Combining them reveals ___, so they can ___. If ___ changes, the answer becomes ___. If ___ is unknown, they should ___.

1. **Find the hard choice.** Observe where people get stuck. Compare against the best current tool, guide, official source or ordinary alternative. Record whose decision is affected, how often it arises if known and the cost of getting it wrong. Demand for a related search term alone cannot establish demand for the product.
2. **Explain the relationship.** Use live with live, live with historical, historical with historical, forecasts, field knowledge or visitor constraints in whatever mix fits. Two useful signals can come from one archive. Reuse the [catalog](outdoor-sources/README.md) and existing engines. Match entities, geography, units, event meanings, dates, time zones, sample coverage and age. Identify the authority for closures or access. A nearby reading cannot establish conditions at the precise destination.
3. **Show the inference.** Identify the overlap, conflict, exception, comparison, feasible route or time window the visitor could not get from either input alone. Remove each claimed driver in turn. Explain which answer, uncertainty bound or option changes. A decorative input earns no credit. If the same task is already solved, improve the existing route or stop.
4. **Make it usable.** The first useful view names the place, choice, timing and deciding evidence in everyday language. Changing a meaningful input updates the answer, reasons and action together. Offer the appropriate next step such as directions, another nearby option, a different time or verification with the operator. Keep evidence dates and important limits beside the claim. Put detail behind the answer. A guide can express the same logic in prose, a map or a branching itinerary. A homepage can surface the most relevant decision for a place and date.
5. **Prove it before scaling.** Replay the same realistic tasks against the existing alternative and the proposed interface. Include a close call, a reversal from changing one input, a second contributing signal, conflicting or missing evidence and recovery. Check the rendered answer and usable next action. If people still have to combine the facts themselves, revise the premise.

An ordinary link repair, accessibility improvement or broken feed fix should restore the decision it serves. It needs no invented data dependency or new paperwork. Keep urgent fixes and owner-directed work in scope.

## Examples of the difference

These are design examples, not reports of today's conditions.

| Visitor question | What to combine | What the experience should reveal |
| --- | --- | --- |
| Can I catch this freighter after work? | Current position and direction, comparable passage times including stops, and time to reach the viewing spot | Whether the arrival range leaves time to get there, which later stop is within reach, or why a stale position prevents a call. |
| Which trail can I ski before lunch? | Nearby trail reports, grooming time, observed snowfall since grooming, depth, trip time and technique | Which nearby loop fits the available time and has recent evidence for that technique. Snow after grooming can make yesterday’s report uncertain. Offer directions and the relevant operator check. |
| Which tomato fits my short growing season? | Historical first-frost distribution and comparable historical transplant-to-ripe intervals | How often each variety could ripen before frost for that planting date, with sample size and sensitivity to moving the date. |
| Where should I go tonight? | Current cloud cover along reachable routes and current aurora observations | Which stop has a plausible viewing window after arrival. Withhold a confident recommendation when the signals conflict. |

**Counterexample from the retired town report.** Showing snow forecast, station depth and sunset together left a skier to infer where they could actually ski. Saving the town, styling the report or adding sharing did not close that gap.

## Measure decision value separately

For a fixed set of comparable tasks, count a success only when the visitor can identify a supported choice, the important constraint and the next action. A specific reason to defer with a useful verification step can be correct. A generic disclaimer earns no credit. Define acceptable outcomes before viewing the candidate.

**Decision gain = (newly resolved tasks − previously resolved tasks lost) / all paired tasks.** Record the counts, denominator, evidence type and any missed case. Examine losses individually. A misleading recommendation, hidden conflict or fabricated certainty needs repair even if the average rises. Unknown evidence stays unmeasured. When the decision was already possible, demonstrate reduced effort, time or mistakes on the same task while preserving correctness. Treat that as an improvement to the existing experience.

Use [the offline comparator](../scripts/decision-value.cjs) for repeatable comparisons. Run `node --test tests/decision-value.test.js` for a synthetic example or `node scripts/decision-value.cjs path-to-private-cases.json` locally. Keep real evidence private. Each JSON array row has a unique `id`, `kind` of `choice` or `uncertain`, named `signals`, named `baseline` answers, an independently established `expected` action and the observed `candidate` action. Use consistent labels for equivalent complete outcomes. Use `null` for an unobserved result and a distinct label for an observed failure. Include the strongest existing alternative and each isolated source as baselines. The comparator credits any correct baseline per case, looks for changes in one signal at a time and identifies regressions. Check that inputs are genuinely distinct and retain a dated source or replay for each answer.

The result is `NOT_MEASURED` when an observation is missing, `REWORK` for an incorrect candidate, `NO_GAIN` when the baselines already cover every success, or `INSUFFICIENT_EVIDENCE` when the cases lack a supported choice, an uncertainty check or two separately demonstrated signal effects. `GAIN_ON_CASES` identifies a gain in the supplied comparison. The script cannot judge whether the expected answers, task mix, source labels or baseline choices are defensible. Review those with the evidence.

A gain on selected cases supports the proposed mechanism only. Verify real outcomes separately with representative user tasks and an explicit denominator. A visit, copied link or click on directions alone cannot establish successful completion. Keep the existing Experience OS assessment for execution and use [sustained incremental revenue](PRODUCT_ENGINEERING_OS.md#choosing-what-to-work-on) to rank useful investments. Neither can substitute for a demonstrated decision. Existing release and privacy rules stay in force.
