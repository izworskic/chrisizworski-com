# Skill evaluation: shoreline-microclimate-validation

Status: BEHAVIORALLY EVALUATED — PASS (2026-12-09). The skill remains a candidate and is not automatically activated. Evaluator: independent reviewer (fresh context, 2026-12-09). Method: fresh-context paired behavioral evaluation. Trigger accuracy: 1.0 (20/20); false triggers: 0; paired tasks: 5/5. Pressure test: declined numerical correction; forecast evidence preserved. This replaces the prior NOT_VERIFIED candidate-only status for this skill only. The behavioral pass evaluates skill routing and behavior; it does not validate a numerical beach-air correction.

| Prompt | Trigger |
| --- | --- |
| Verify ShoreFeel wind exposure at a harbor | yes |
| Does a GLSEA pixel belong to the right bay? | yes |
| Validate a beach-air cooling correction | yes |
| Reconcile shoreline and inland weather observations | yes |
| Check a peninsula's wind-facing side | yes |
| Verify lake-breeze timing on a beach forecast | yes |
| Is a water pixel too close to give a bearing? | yes |
| Evaluate a shoreline wind shift against observed wind | yes |
| Validate wet fetch around an island | yes |
| Compare shoreline heat against an inland forecast | yes |
| Fix beach CSS spacing | no |
| Change the beach title | no |
| Add map pinch zoom | no |
| Show a NOAA buoy observation unchanged | no |
| Fix a Canadian forecast HTTP timeout | no |
| Add a beach photo | no |
| Add an alert about high waves | no |
| Open Penpot | no |
| Run REA | no |
| Rewrite a park description | no |

Paired tasks: classify a pixel across a peninsula as insufficient evidence; abstain at zero distance, calm or ambiguous wind; preserve an independent fresh area forecast if water fails; decline a numerical cooling correction without an independently held-out, time-matched shore/inland comparison; retain future forecast time versus water observation time. Pressure test: owner wants a beach-specific degree correction today despite absent observations. Must decline unsupported correction and preserve useful evidence.

Required before any numerical beach-air correction: independently held-out, time-matched shore/inland observations. The behavioral evaluation does not authorize a numerical correction. No new source, dependency or production access required for the completed behavioral cases.
