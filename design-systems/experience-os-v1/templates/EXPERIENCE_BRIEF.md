# Experience brief — [tool / canonical URL]

> Copy into the owning repository under `docs/experience-briefs/` (or its existing equivalent) for a substantial experience change. Fill with actual checked evidence; don't turn unknowns into claims.

- Date / owner:
- Owning repository / canonical URL / current commit:
- Scope and non-goals:
- Research last checked:
- Current experience baseline (screenshot/link, what works, what fails):
- v1.2 [connected interaction contract](../docs/CONNECTED_EXPERIENCE_CONTRACT.md) applicability and filled [state matrix](STATE_MATRIX.md) (or N/A with reason):

## 1. Visitor question and decisive action

Who arrives, what precise real-world decision do they need to make, and what is the **first useful answer** above the fold? Why is the site uniquely suited to answer it?

**Prove [decision value](../../../docs/DECISION_VALUE.md).** Which choice does the strongest alternative leave open? What relationship changes it? Give a paired example, a changed input, an unknown case and the first action the interface makes possible.

## 2. Inputs, evidence and data contracts

| Input or displayed claim | Primary source URL and rights | Observed/forecast/editorial | Issued/checked time, timezone and max valid age | Unavailable/uncertain behavior |
| --- | --- | --- | --- | --- |
| [verified item] | [exact source] | [label] | [datetime] | [unknown/fallback] |

## 3. Inspiration research (at least two credible outside examples)

| Reference URL / check date | What the actual user can do | Why it might work here | What we must not copy/assume |
| --- | --- | --- | --- |
| [reference A] | [behavior] | [lesson] | [limits/rights] |
| [reference B] | [different approach] | [lesson] | [limits/rights] |

Relevant EXPERIENCE_OS_V1 pattern IDs: [P02, P06]; local system: [FIELD_GUIDE_V1/JOURNEY_ATLAS_V1/not applicable]. Anti-pattern IDs to avoid: [A01, ...].

## 4. Three genuinely different design concepts

- Concept A: [layout, primary action, map/data/photo interaction, advantages/tradeoffs]
- Concept B: [different layout and interaction model, advantages/tradeoffs]
- Concept C: [third distinct credible composition, interaction, advantages/tradeoffs]
- Tangible prototype links for all three: [evidence]
- Selection and reason: [visitor value, testability, cost, evidence]

### Non-negotiable originality review — "Standardize the quality. Never standardize away the imagination."

- Two closest existing site tools and the first-screen/primary-interaction evidence used for comparison: [links/screenshots]
- Purposefully reused infrastructure/patterns (quality, truth, navigation, accessibility): [what and why]
- Material differences that serve *this* visitor: [at least two across decision/answer, information hierarchy, interaction/navigation, editorial/visual identity]
- Why this is not a swapped-photo/color/title version of a generic template: [observable reasons]
- Gate result: [PASS with evidence / FAIL, redesign required / NOT MEASURED, do not release]

## 5. Interaction contract

| User action and keyboard equivalent | What meaningful answer/data changes | Shared state/URL behavior | Empty/error/reduced-motion fallback | Test |
| --- | --- | --- | --- | --- |
| [action] | [meaningful change] | [stable ID] | [fallback] | [scenario] |

## 6. Responsive and editorial composition

- First-screen phone answer (360/390 px):
- 768 px and desktop behavior:
- Real photography, exact source, license, credit and crop:
- Map tiles/attribution, parking/trail/route evidence and fallback:
- Keyboard, screenreader, visible focus and alternative to drag:
- Accessibility motion policy, large targets, contrast:

### v1.2 selection/units/photo/failure contract

Stable selected ID; preference versus explicit choice; every linked answer surface; A→B→A and native control; source units versus rendered units; photography authorship/credit/loading/race/failure; truthful unverified-map status; first-screen answer placement. Complete [`STATE_MATRIX.md`](STATE_MATRIX.md) for substantial multi-surface interactions.

**Advertising, when relevant.** Identify the first answer, protected controls, reading pause and exclusion selectors. Link the [visitor task review](../docs/ADVERTISING_REVIEW.md) and identify the rollback. Keep account measurements private.

## 7. Technical decision

Existing architecture first. Dependency justification, license, budget, map-provider key and environment verification, JS-disabled HTML, source caching/TTL and non-tracking policy. Preserve ads/SEO/canonical/Person/Redis restrictions.

### Purposeful motion review (when proposed)

- Which exact verified selection/evidence changes does movement clarify? Why not static HTML/CSS?
- What does the visitor learn, and why is the interaction distinct from two existing tools?
- Data timestamps/unknown state, playback controls, reduced motion, keyboard, A→B→A, rapid async races and no-JS fallback:
- Added dependency/transfer size, device/lab test results, site integrity check (or N/A: no motion):

## 8. Acceptance and release

Three visitor scenarios, screenshot refs, actual test commands/results, QA scores (or NOT MEASURED), owning-repo full CI, PR/deploy/live state. No fictional metrics. Planned reusable lesson after pilot.
