# Duluth Canal Park Visual Discovery — source and derivative evidence

**Status:** PR preparation; not merged. Exact-head hosted preview and owner browser inspection remain pending.

- **Owning repository:** \`izworskic/chrisizworski-com\`
- **Canonical URL:** https://chrisizworski.com/duluth-canal-park/
- **Catalog:** \`config/visual-discovery.json\`, ID \`duluth-canal-park\`
- **Cohort:** next central-repository Visual Discovery activation after Welland Canal.
- **Branch:** \`agents/visual-discovery-duluth-canal-park-20261211\`
- **PR:** not yet opened; no competing Duluth Visual Discovery PR exists.

## Initial production diagnosis

The production HTML was inspected separately from the checked-in source. The live page used the dynamic \`/api/duluth-social-card\` endpoint for both \`og:image\` and \`twitter:image\`; JSON-LD referenced that same social-card image rather than a distinct Discover derivative. The live response already included \`max-image-preview:large\` and the canonical Chris Izworski Person entity. The source HTML retained an older Commons photograph and did not contain the complete social/Discover metadata contract. The build-time Duluth metadata generator was therefore updated as well as the static page.

## Photo source and rights

- **Original file:** [USEPA GL collection 148 — Duluth Aerial Lift Bridge](https://commons.wikimedia.org/wiki/File:USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg)
- **Direct original:** https://upload.wikimedia.org/wikipedia/commons/5/58/USEPA_GL_collection_148_DuluthAerialLiftBridge.jpg
- **Subject:** lake freighter Edgar B. Speer passing beneath Duluth's Aerial Lift Bridge at the Duluth-Superior Harbor.
- **Source collection:** U.S. EPA Great Lakes National Program Office (GLNPO) image collection.
- **Creator/author credit:** U.S. Army Corps of Engineers; photographer unknown.
- **Rights basis:** Wikimedia Commons identifies the image as a U.S. federal-government work in the public domain under 17 U.S.C. §105. The Commons record quotes the EPA GLNPO collection reuse notice: the images are public domain and credit must be given to the U.S. EPA Great Lakes National Program Office. The page caption and ImageObject retain that credit and link to the source record.
- **Date:** Commons says the image date is unknown. January 24, 2008 is the upload date, not the capture date. No capture date is asserted.
- **Historical disclosure:** the visible caption, social alt text and JSON-LD state that the photograph does not show current conditions or live vessel positions.

### Original-byte inspection

GitHub Actions run [#48896445429](https://github.com/izworskic/chrisizworski-com/actions/runs/48896445429) downloaded the exact Commons original. Wikimedia imageinfo byte count and SHA-1 matched the downloaded bytes; Pillow decoded the file as a 2860 × 1912 JPEG. The decoded source preview was visually inspected and depicts the stated Duluth subject.

| Property | Verified value |
| --- | --- |
| Original bytes | 933,630 |
| SHA-1 | \`57b1e74df815dbec0e600b8bf622dadb338dccca\` |
| SHA-256 | \`e4b80d41f7282ebca919cfab2e1c6e04e1ab32a04c435df9f705f444651b9a8c\` |
| Format / MIME | JPEG / image/jpeg |
| Dimensions | 2860 × 1912 |

## Working master and derivatives

Rendered with the repository's \`scripts/render-visual-discovery.py\` using Pillow 11.3.0. The master is a 16:9 crop/downscale from the verified original; no recolouring, compositing, text overlay or simulated live marker was added.

| Asset | Dimensions | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| [Working master](../../public/assets/visual-discovery/duluth-canal-park-source.webp) | 1600 × 900 | 158,734 | \`956790c9b62d53829ad319cbd228807395777cdb44aa9dcfa759e83ea25a7429\` |
| [Social derivative](../../public/assets/visual-discovery/duluth-canal-park-social.jpg) | 1200 × 630 | 125,176 | \`92b411c410c18345fe5af77d13407729f1112031909bb6e81b3aed1c55f8ff39\` |
| [Discover derivative](../../public/assets/visual-discovery/duluth-canal-park-discover.jpg) | 1200 × 675 | 134,534 | \`5767888a01d643792e29741789f2c22f30fd154a88eac41585a3a3f8a5e2cf51\` |

## Six thumbnail reviews

All six actual JPEG thumbnails were inspected. The bridge and freighter remain recognizable at 160 px; 390 and 600 px retain the vessel, bridge span, canal entrance and lighthouse context without clipping or an awkward crop. No text overlay or fabricated live status is present.

| Derivative | Width | Actual dimensions | Bytes | SHA-256 | Review |
| --- | ---: | ---: | ---: | --- | --- |
| Social | 160 | 160 × 84 | 4,591 | \`c9fe434c157d6c1bc376204bb4fb13d37050c1d041330c1773ce25b4af69d1cf\` | PASS |
| Social | 390 | 390 × 205 | 19,854 | \`9cc590119d4373831b7ed6e69bea68ac1275600aa10a70c69f75a7c7c0bc49c8\` | PASS |
| Social | 600 | 600 × 315 | 41,783 | \`755e02e6286c81f36a7fb3c321f6976bcfb4206b2a3e01d8c07e6de9e0a84b7d\` | PASS |
| Discover | 160 | 160 × 90 | 4,813 | \`9bcc57f5040b8e2062a3ddef3304a2b623d595a263bdee2ddf5daf08f227d1b8\` | PASS |
| Discover | 390 | 390 × 219 | 21,106 | \`4f0cbdee0f8fa3f9eb1afa96295e822ed72bca454e46d5b75d6a92128612379e\` | PASS |
| Discover | 600 | 600 × 338 | 44,282 | \`2a9a21c1252271b91b44a970f8ea7d7a6341452e9fe4c6cbf4c6cda2c13171f9\` | PASS |

Thumbnail files and contact sheet are retained in \`docs/visual-discovery-evidence/duluth-canal-park/\`.

## Page wiring and preservation

- \`og:image\` and \`twitter:image\` use the dedicated 1200 × 630 social derivative, with JPEG MIME type, dimensions and archival alt text.
- JSON-LD \`WebPage.primaryImageOfPage\` references the \`ImageObject\` for the 1200 × 675 Discover derivative.
- The \`ImageObject\` records creator, EPA GLNPO credit, public-domain legal basis, source page, direct original and the unknown capture date disclosure.
- \`max-image-preview:large\` is present.
- The canonical Chris Person entity remains \`https://chrisizworski.com/#person\`; visible footer says “Built by Chris Izworski.”
- The visible figure uses the verified working master and retains EPA GLNPO / U.S. Army Corps of Engineers attribution plus the historical-not-live disclosure.
- The Duluth AIS client, camera network, vessel map, source APIs and changing-conditions logic were not changed. Only page markup/metadata, Visual Discovery generator metadata, sitemaps, catalog, tests, evidence and image assets are in scope.
- The temporary branch-scoped renderer completed successfully in run #48896445429 and was removed before PR creation; \`.github/workflows/render-duluth-visual-discovery.yml\` is absent from the branch.

## Release gates

- **Original bytes / rights / subject:** PASS.
- **Working master and derivatives:** PASS.
- **Six actual thumbnail reviews:** PASS.
- **Static metadata / schema / visible attribution tests:** added in this PR branch; exact-head CI result pending.
- **Vercel build:** earlier iterations exposed a string-escaping defect in the existing build-time metadata generator; corrected on the branch. Exact-head deployment is being checked; no preview pass is claimed yet.
- **Branch sync:** main was unchanged at \`efd4b7a920ce074b3be9d4a651eaa63baead6efc\`; branch was 0 commits behind at last check.
- **Owner preview inspection:** pending.
- **Merge / production verification:** not authorized yet; no merge has been performed.
