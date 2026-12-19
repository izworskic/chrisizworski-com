# From a visitor’s question to an interactive tool

Use this workflow inside [Product Engineering](PRODUCT_ENGINEERING_OS.md) and [Experience OS](../design-systems/experience-os-v1/docs/EXPERIENCE_OS_2.md) for new visitor tools and substantial redesigns. Continue existing work at its first unfinished step. For small repairs, use the relevant regression checks. Existing ownership, release authority and CI requirements stay in force.

## 1. Identify the decision

Use [decision value](DECISION_VALUE.md) for sites, guides and tools. Before proposing layouts, describe the unresolved choice, the relationship between signals and the action it makes possible. Compare a strong existing alternative and a case where changing one input reverses the choice. If the combination leaves visitors doing the same work, revisit the question.

Apply [platform intelligence](PLATFORM_INTELLIGENCE.md) before choosing a new engine or changing a decision. Carry one identical visitor scenario from the existing answer through the proposed answer, loss of evidence, recovery and rollback. Verify the first useful action on phone and desktop. For a static guide, record why a calculation adds no value when applicable.

**Every new tool and every existing-tool improvement.** Before choosing sources or design, consult the [outdoor source catalog](outdoor-sources/README.md). Run `node docs/outdoor-sources/lookup.cjs "visitor decision"` (add `--tool <registry-id>` for existing tools), or read the catalog directly. Record the useful source IDs or why current data suffice in the existing plan. Check gaps and contribute reusable discoveries. A match never authorizes a feed. For separate owners, consult this central resource and keep implementation in the owning repository.

Inspect the current phone and desktop experience, the canonical entry points, the owning generator and the last release. Write the visitor’s question in their own words. Explore at least one competing question. Establish what research would make you change your mind.

- Follow the [private archive instructions](../AGENTS.md#private-growth-data-for-agents) for authorized measurement. Pin complete dates, property, timezone, collection health, page and page-query coverage. Compare equivalent weeks in the relevant season. Record release dates and simultaneous changes.
- Group disclosed queries into mutually exclusive tasks with reproducible rules. Keep bare place names ambiguous. Report the fraction of page impressions represented. Never distribute hidden terms across the visible groups. Calculate CTR from total clicks and impressions and weight position by impressions.
- Use the [commercial scorecard](PRIVATE_COMMERCIAL_SCORECARD.md) to check the actual dimensions, attribution and maturity of each source. A site total cannot establish earnings for a page. Keep search visibility, task completion and incremental earnings separate.
- Look beyond search terms. Read operator guidance and actual interfaces, local field references and first-hand accounts of friction. Verify event meaning, timestamps, geography, permissions and exceptions against authoritative sources. Document uncertainty and a useful fallback.
- Choose the strongest supportable question. Prioritize a visitor decision people can act on. Preserve secondary routes when evidence is incomplete.

Keep raw or derived private metrics, real queries, interview notes, access details and private prototypes out of public files, generated assets, logs and PRs. Public documentation can describe a decision, its limitations and the reproducible test.

## 2. Interview the owner

Use evidence first. Ask only the questions still material to the build. Reuse answers the owner has already supplied. A compact interview can cover these choices.

1. Which decision matters most when the available evidence points in different directions?
2. What would make you reject the design even if every fact were right?
3. Which feature or behavior has earned its place? Which local detail would a regular visitor recognize?

Record owner decisions separately from assumptions and research findings. Clarify release scope only where needed.

## 3. Write one private spec before building

| Field | Fill in |
| --- | --- |
| Decision | Visitor, place, context, five-second question, correct answer and immediate action |
| Decision gain | Best alternative, evidence that must be combined, changed action, withheld answer, paired task results |
| Evidence | Dated baseline, source links, intent groups, limits, alternative and what would overturn the choice |
| Identity | Local physical relationships, distinctive detail, credible visual and owner rejection criteria |
| Engine | IDs, units, event meanings, source authority, geography, freshness, timezone, uncertainty and unavailable state |
| Interaction | Entry state, primary path, secondary path, next action, deep link, selection, Back and recovery |
| Preservation | Existing features, indexable text, canonical, attribution, privacy, accessibility, cost and ads |
| Proof | Cases with inputs and outcomes, before and after, phone and desktop, review status, measurement and rollback |

## 4. Build an interactive HTML prototype

Compare credible compositions under the current Experience OS standard. Make the selected proposal usable end to end. Include real-length names, one conflicting reading, stale or incomplete data, no match, change of location, a return path and any seasonal break. Label recordings and synthetic data. Keep mockups private and free of production telemetry. Preserve a useful path without scripts.

Test the primary task at 360 and 390 px, on a tablet and at desktop width. Cover keyboard use, text enlargement, failed imagery, long labels and slow or missing sources. Hide the title and check whether the physical relationships, copy and actions still identify the place. Reject a layout that could move to another location by changing a name alone.

When testing with people, show the starting screen for five seconds, hide it and ask for the decision and what the information cannot guarantee. Reveal the answer after recall. Let the visitor try the next action without coaching. Record only anonymous observations privately. Use different first-time viewers for competing starting screens. Report functional checks separately from actual visitor outcomes.

## 5. Iterate and hand off

Keep the working parts when a specific label, sequence or layout fails. Retest the same case. If the evidence changes the lead question, the source cannot support the promise or a material misunderstanding persists after revision, archive the experiment and its lessons. Start again from the corrected spec. Preserve the working product and unrelated user changes.

Use this assignment with the implementing agent in the authorized workspace.

> Read [private spec], try [prototype and exact starting state] and reproduce [baseline]. Implement [one user-visible change] in [owning source]. Preserve [contracts]. Use [verified inputs]. When [failure] occurs, show [fallback]. Demonstrate [success, conflict, no data and return]. Report tested revision, files, remaining uncertainty, rollback and next authorized piece. Revisit the spec if the evidence changes.

Build in small reversible steps. Start with data contracts and fixtures. Then deliver the first answer, the connected journey, the hard cases and the release candidate. Reuse working engines. Do not let snapshots, review controls or sample names leak into live answers. Verify the owning source, generated output, data, browser, accessibility, SEO, identity, ads and required CI. Follow the existing release rules. After an authorized launch compare complete 28- and 56-day periods with appropriate seasonal controls where data supports it. Report unknown outcomes explicitly.

## Seaway example

The river page uses the physical order of seven locks. The Eisenhower entry opens at the public deck. The operator owns the queue. Radio reports establish nearby observations only. A ship’s checkpoint estimate may differ from the lock list. A local-time comparison can check regular visitor hours without predicting a ship’s arrival. Exercise Snell versus Eisenhower, the two Beauharnois chambers, Iroquois’s variable lift and lost AIS reception. Reuse the investigation and testing process on other tools while designing each around its own decision.
