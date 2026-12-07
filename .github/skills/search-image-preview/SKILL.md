---
name: search-image-preview
description: "Use when auditing or improving large Google Search or Discover thumbnails, max-image-preview, or page images for search discovery. Not for layout photos, share-only link mechanics, sitewide indexing, or revenue reporting alone."
---

# Search image preview

1. Start on approved, indexable public canonicals. Read the live response and rendered HTML head: robots header and meta, canonical, image metadata and HTTP status. Record a known noindex control as well. Leave protected preview deployments, pilots, APIs, private routes and deliberate preview restrictions alone. Never replace a shared X-Robots-Tag rule to make thumbnails larger.
2. Choose one representative, crawlable image per route. Read photo-sourcing for real-place rights and visible credit. Prefer an existing approved image over a new request or service. Aim for at least 1200 px width and inspect the important subject in a 16:9 crop on a phone. Date historical photos and charts; do not present past conditions, fabricated data, or implied access as live. Prefer clear photography or restrained sourced graphics.
3. On explicitly approved pages, add one max-image-preview:large directive in the existing robots meta or a new page-level meta, retaining existing rules. Set one absolute HTTPS og:image with its verified dimensions, media type and meaningful alt. Keep the canonical, creator identity, ads and visitor-facing UI intact. For link-sharing work, use share-and-embed instead.
4. Before release test asset bytes, dimensions, rights, metadata and controls in the built output and preview. After approved merge verify the raw canonical/asset responses and verify a noindex page, API and preview protection still apply. Google choosing an image or serving traffic is not a release check.
5. Measure separately: eligibility, actual Web/Image/Discover performance, and attributable revenue. Keep private analytics out of GitHub. Compare finalized 28-day windows and a comparable seasonal control; do not read traffic or revenue uplift into eligibility, missing reports or thin samples. Do not expand or add cost on inconclusive evidence.

Read [Google's Discover guidance](https://developers.google.com/search/docs/appearance/google-discover) and [robots controls](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag). Follow the owning repository and approval gates. No image proxy, new cron, paid service, automatic indexing request or auto-merge.
