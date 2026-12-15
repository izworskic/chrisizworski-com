# Can the same code describe a ship passing different places?

December 15, 2026 · M-16 extension of M-01 · Offline study for the existing tracker and local ship watches

## Decision

Share the comparison of two recorded positions. Keep each waterway's geography, observation cutoffs, movement limits and permission to publish separate. A change in distance to a point offshore cannot establish a passage. A river or bridge reference can show that two observations straddled a line. Neither observation establishes what will happen next.

The study has no connection to a live page or provider. It collects no user position and changes no site behavior, analytics, tracking events, feeds or permissions. All results have forecastEnabled set to false. The existing tracker, bridge and river code still own their live decisions.

## Reproduce

Run from the site root with Node. Both commands use existing local files.

- `node scripts/replay-shore-passage.cjs` reads the nine-day 2025 NOAA cargo archive and two Mackinac examples.
- `node scripts/replay-shore-passage.cjs --expanded` reads 79 days including those first nine. The archive reader verifies the existing checksums. The study compares individual intervals by vessel, reference, direction and both observation times.
- `node --test tests/shore-passage-study.test.js` also exercises seven St. Clair and Detroit River viewpoints in both directions, 500 seeded reversals, source changes, faults and time boundaries.

## What transferred

| Test | Evidence | Limit |
| --- | --- | --- |
| Saginaw River | The first 2,097 rows reproduced 54 intervals at ten references, including parks and bridges. The larger 110,959-row archive reproduced 274 of 276 historical intervals and added zero. | These are comparisons to the existing local calculation. A single journey can contribute at multiple references. They do not measure prediction accuracy. |
| Inner Saginaw Bay | In the larger archive, 214 pairs moved closer to the start of the mapped channel and 134 farther away. The other 1,668 pairs lacked eligible timing or motion evidence, including ineligible ship types. | Geographic screen only. Both endpoints must be north of the first mapped point, with movement comparisons limited to five kilometers. The reference represents neither a private location nor a visibility model. |
| Straits of Mackinac | The two examples from August 15, 2025 bracketed the center span in opposite directions. The other four pairs failed time or geometry checks. | Uses the existing center-span projection and half-width. Two examples cannot calibrate an arrival model. |
| St. Clair and Detroit | The existing river configuration supplied all seven public references without changes to the comparison engine. Synthetic crossings passed in both directions at each location. | This verifies software transfer only. Test cutoffs have no local operational approval. |

Two Smith Park intervals in the larger sample had a reported speed of 0.6 or 0.5 knots at one endpoint. The earlier comparison used displacement along the channel. The shared study additionally requires both speed reports to meet the local 0.7-knot minimum. It withheld both intervals. Keep these omissions visible in the regression test.

## Using the comparison

The shared study accepts consecutive historical or synthetic observations of one cargo vessel or tanker and an explicit evaluation time in UTC milliseconds. Group and order by vessel, collapse matching duplicates and preserve conflicts as interruptions. Pass every consecutive pair without skipping poor data. The script uses the second observation time for historical replay. Delayed receipt needs its own evaluation.

For each waterway, supply a versioned projection, references and local limits. A projection returns distance in kilometers along a reviewed path, signed distance across a bridge axis, or absolute range from a selected point. Return null outside suitable geometry. The two projected values are shared across the references on that path. Direction follows the supplied axis. The channel approach uses the existing Saginaw 240-meter offset and 30–240 second comparison interval. The bridge uses a narrower 180-second comparison interval for this replay. Retain the existing local implementations for operational decisions.

The engine returns either a reason for withholding or recorded change. It never interpolates an exact crossing time. Both positions can be on opposite sides within the uncertainty of a chart or a GPS fix, and a ship may turn or stop between reports. A change along a winding channel differs from the straight-line distance a person sees on a map.

## Next evidence

First replay independent historical voyages on another waterway, with local stops, turns, missing reports and alternate destinations. Check that a viewer would actually see the ship from each public point. Keep visibility, range and time separate. Before live use, confirm rights for derivative analysis and validate the local model with withheld voyages and prospective observations against a simple baseline. In the separate 163-day Saginaw study, the largest of the 27 groups had 13 observed crossings in its test set, below the required 30. No group enabled forecasts.

Sources include [the regional archive manifest](../../../research/saginaw-ais/continuous-cohort-manifest.json), [the multi-season study](../../../research/saginaw-ais/multiseason-research-result.json), [Mackinac NOAA cases](../../../tests/fixtures/mackinac-noaa-passages.json), [Saginaw reference geometry](../../../public/saginaw-river-ship-watch/corridor.json) and [the St. Clair and Detroit configuration](../../../data/passage-corridors/st-clair-detroit.json).
