# Skill evaluation: shoreline-microclimate-validation

Status: NOT VERIFIED. Candidate only. Baseline source observation: the existing nearest-pixel wind sector is not a surveyed coastline normal and the legacy hour arrays lack wind context. This is not an independent fresh-context behavioral evaluation. Run baseline and skill cases in fresh contexts before activation.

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

Required: trigger accuracy >=90%, zero owner-only false triggers, paired improvement without regressions. Record actual fresh-context results, not fabricated passes. No new source, dependency or production access required for cases.
