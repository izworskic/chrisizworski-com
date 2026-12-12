# Michigan Ice Visual Discovery — central cohort evidence

**Activation:** Michigan Ice (10 of 10 in the owner-directed sequence)  
**Current cohort count:** 9 of 10 merged and production-verified  
**Owning repository:** [izworskic/michigan-ice-report](https://github.com/izworskic/michigan-ice-report)  
**Owner-source PR:** [#4 — Michigan Ice NOAA photo-led Visual Discovery activation](https://github.com/izworskic/michigan-ice-report/pull/4)  
**Canonical URL:** https://chrisizworski.com/michigan-ice/  
**Central repository:** izworskic/chrisizworski-com

## Ownership and mirror boundary

The Visual Discovery catalog and tool-network registry identify `/michigan-ice/` as the canonical route. The page generator is owned by `izworskic/michigan-ice-report` (`gen_site.py`, `gen_chrome.py`). The central repository serves the canonical static mirror and owns the cohort catalog/evidence. The central mirror is synced from the owning repository's generated build artifact; the generated HTML is not hand-edited as a substitute for changing the source generator.

The owner repository's Vercel project is intentionally configured to redirect to the canonical host and has no linked preview deployment. The browser-inspection preview is therefore the Vercel preview of the central mirror PR.

## Baseline diagnosis

Before the activation, the live canonical page had:
- correct canonical URL;
- Open Graph image pointing to the existing dated NOAA ice-cover chart;
- Twitter card set to `summary`, with no Twitter image;
- no `WebPage.primaryImageOfPage` or `ImageObject` in JSON-LD;
- `max-image-preview:large` already present in the live mirror;
- the canonical Chris Izworski Person entity and visible creator attribution already present.

The existing February 21, 2025 historical chart remains in the repository as a useful alternate and is not described as a current observation.

## Selected source and rights

- **Photograph:** [Ice cover on Tawas Bay.jpg](https://commons.wikimedia.org/wiki/File:Ice_cover_on_Tawas_Bay.jpg)
- **Original bytes:** https://upload.wikimedia.org/wikipedia/commons/c/ca/Ice_cover_on_Tawas_Bay.jpg
- **Creator:** Gabrielle Farina / NOAA Great Lakes Environmental Research Laboratory.
- **Location/date:** Tawas Bay, Lake Huron, Michigan; January 2024 (month precision only).
- **Rights basis:** public domain as a U.S. federal government work. The Commons file record identifies the NOAA GLERL creator and federal-work determination. Attribution is retained.
- **Original:** JPEG, 2048 × 1536, 751,830 bytes.
- **Original SHA-1:** `c62ec4c0cc87cda2182f5910997f0040bec59823`.
- **Original SHA-256:** `6151d69a16e5f6e52fac94ae7a6296e05163d2a2d1627e9970bf8a8b1da0b114`.

The exact original was downloaded from Wikimedia, HTTP 200 and `image/jpeg` were confirmed, byte count and SHA-1 matched the Commons record, SHA-256 was calculated, and the JPEG was decoded and visually inspected. The original file is retained in a temporary renderer artifact, not committed. The 1600 × 900 WebP working master is committed in the central repository at `public/assets/visual-discovery/michigan-ice-source.webp` (334,152 bytes; SHA-256 `731c5c98d17bb303028e2b24c53526809819140511045f4435125adb043a2db8`).

## Derivatives

- **Social / OG / Twitter:** 1200 × 630 JPEG; crop `[0,30,1600,870]`; 230,266 bytes; SHA-256 `7b3220d5736a0f80d750ce687878ed0fd0d9bbbfe46b4e409ab46accfa3b29f7`; URL path `/assets/visual-discovery/michigan-ice-social.jpg`.
- **Discover / JSON-LD:** 1200 × 675 JPEG; full 16:9 master; 243,441 bytes; SHA-256 `faab724d836544e5eb283f69b94c17bcf90b75425ac5012befd0d67af6cbd992`; URL path `/assets/visual-discovery/michigan-ice-discover.jpg`.

Both public derivatives are below 300 KiB. No text overlay or compositing is used.

## Thumbnail review

All six actual JPEG thumbnails were inspected at 160, 390 and 600 px for both derivatives. Result: **PASS**.

| Variant | Dimensions | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Social 160 | 160 × 84 | 5,243 | `92dbeb205e5dd86dd189238d26aed86ecf8ba55d5e702c96f437731be1e05afc` |
| Social 390 | 390 × 205 | 25,376 | `5e1dcc8f6af45f84e60ece3a41a38f648d8f061bcbe19ed445c82b0da2b7112e` |
| Social 600 | 600 × 315 | 57,556 | `9fe00d93180883e2aea7340bf248e63439b2d9da132f87117d7c5e09be17aa20` |
| Discover 160 | 160 × 90 | 5,581 | `b01c27eed7bf456a5507e117ce5f0e5131be280cbab37b8ff55b6c5b06595f04` |
| Discover 390 | 390 × 219 | 26,942 | `86ee3c990c0f57bfd5af231e73ace388fb9413b3fe65bbd82cf2d63130880a0a` |
| Discover 600 | 600 × 338 | 61,222 | `3e885f42b10053f35f1faa847bf12371fec40598efdff705960f6e2e0e62d84a` |

At 160 px the breakwall and frozen bay remain recognizable; 390/600 preserve the shoreline ice texture and breakwall. No edge artifacts, clipped subjects or text overlays were found. The social crop keeps the breakwall and ice edge; Discover retains more sky and foreground.

## Metadata and identity contract

- Open Graph and Twitter use the social 1200 × 630 derivative, with `summary_large_image`, JPEG type, explicit dimensions and meaningful alt.
- `WebPage.primaryImageOfPage` references an `ImageObject` whose URL and content URL use the Discover 1200 × 675 derivative.
- The canonical Chris Izworski Person entity remains the page author/publisher.
- The visible footer retains `Built by Chris Izworski` and adds a discreet Gabrielle Farina / NOAA GLERL photo credit, public-domain basis, January 2024 date and historical/not-current disclosure.
- `max-image-preview:large` is present on the canonical page only.

Alt/caption: “Ice-covered Tawas Bay, Lake Huron, Michigan, January 2024. Historical NOAA photograph; not current conditions.”

## Safety and release boundary

The change is limited to the canonical root page's preview metadata and visible photo credit. It does not change current-data APIs, calculations, freshness handling, regional pages, ice-safety wording or visitor decision logic. The owner-source verifier checks the existing safety banner, live-data placeholders and `ice.js` reference, and confirms that the nine supporting pages do not acquire the new preview metadata.

**Owner-source verification:** PR #4 is open at exact head `725771687ec70f177c022bfdcec9be4da687877e`. Generated-site CI run [#48913172727](https://github.com/izworskic/michigan-ice-report/actions/runs/48913172727) completed terminal green at that head. The owner repository has no linked Vercel preview project; the central canonical preview is the browser-inspection gate.\n\n**Release state:** the central mirror/catalog PR and its exact-head CI and READY Vercel preview remain gates. No merge has been performed. Chris's browser inspection and explicit merge confirmation are required. Production verification and cohort completion (10/10) are intentionally deferred until the post-merge prompt.
