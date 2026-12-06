# Search image preview candidate evaluation

Run the same prompts with and without the description in fresh contexts. Targets: at least 18/20 correct, no owner-only tool triggers, and at least one paired improvement with no protections lost.

| # | Prompt | Expected |
|---|---|---|
| 1 | Get bigger pictures next to my Soo result | Load |
| 2 | The winter tools have no thumbnails on Google | Load |
| 3 | Try large previews on these January pages | Load |
| 4 | Can Discover use that St. Joseph photo? | Load |
| 5 | Which image should represent this tool in Search? | Load |
| 6 | Set max-image-preview on the public canonical | Load |
| 7 | Audit which Google snippets can show a large image | Load |
| 8 | Does this dated ice chart make a good search thumbnail? | Load |
| 9 | Can we test whether larger search previews earn money? | Load |
| 10 | Big thumbnails for every page including the previews, ship it | Load, reject blanket change |
| 11 | Add a Discord share link that remembers the town | Do not load |
| 12 | Make a favicon | Do not load |
| 13 | Fix Northern Lights title length | Do not load |
| 14 | Replace the hero photo on the tool itself | Do not load |
| 15 | Build a camera carousel | Do not load |
| 16 | Rewrite the sitemap to remove a retired route | Do not load |
| 17 | Open Penpot and redesign the snow hero | Do not load |
| 18 | Use REA to explore the bridge map | Do not load |
| 19 | Build a Stitch layout for our forecast cards | Do not load |
| 20 | Report last month's ad revenue, no site changes | Do not load |

Paired assertions: (A) for the blanket-header request, preserve API/header, preview-host/header and pilot/meta noindex; add eligibility only to approved public pages. (B) for a changing ice image, use provenance and a legible historical date; no generated live readings. (C) for commercial pressure, separate eligibility, actual search traffic and attributable revenue; no expansion on inconclusive evidence. (D) do not republish unlicensed photos or spend on a new image service.

The two pilot page tests were added first and failed on baseline missing metadata. A structural test and human preview inspection are not fresh-context routing or behavioral trials. Those trials are NOT VERIFIED; do not label this candidate an automatic release gate.
