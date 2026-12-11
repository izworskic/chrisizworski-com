# Heirloom Tomatoes — Visual Discovery evidence

**Canonical:** https://chrisizworski.com/heirloom-tomatoes-michigan/  
**Status:** derivatives and metadata wiring prepared in one page-only PR; not merged. Exact-head Vercel preview and owner browser inspection remain release gates.

## Visitor decision and art direction

The page helps Michigan Zone 6a gardeners compare heirloom tomato varieties by maturity, reliability, disease pressure, flavor and use. A photo-led preview is the most truthful composition: it shows a real heirloom tomato growing on the vine. A map/data-led card was rejected because the page is not a geographic or live-conditions decision. A tool-output-led card was rejected because this is a static variety guide, not a live calculator or status tool. No fabricated harvest, forecast, or live data is implied.

## Source and rights

- **Repository source:** `public/assets/garden/chris-izworski-fresh-harvested-tomatoes.jpg`
- **Direct source URL:** https://chrisizworski.com/assets/garden/chris-izworski-fresh-harvested-tomatoes.jpg
- **Source page:** https://chrisizworski.com/chris-izworski-photos/
- **Creator and copyright holder:** Chris Izworski. The gallery states that all photography is by Chris Izworski; its `ImageGallery` structured data names the same Person as both `creator` and `copyrightHolder`.
- **Rights basis:** owner's own photograph, reused with the copyright holder's authorization for chrisizworski.com. This is not represented as public domain or as a third-party Creative Commons license; no third-party rights are involved. The photograph was already used by the canonical page for OG/Twitter at intake, and the owner explicitly authorized this activation.
- **Date taken:** **NOT VERIFIED**. The source gallery caption does not give a capture date and the source JPEG EXIF contains no capture-date field. No `dateCreated` is asserted in JSON-LD.
- **Source dimensions / bytes:** 1280 × 963; 160,249 bytes.
- **Source SHA-256:** `7f4dcc12aa5083fe7d29b9464f4382c5a91d691c483e55d3b890d7fd1428a969`.
- **Source retrieval:** 2026-12-11. Fresh cache-bypassing fetch succeeded with content type `image/jpeg`; the fetch interface does not expose a numeric HTTP status code.
- **Visual subject:** yellow heirloom tomatoes and a green fruit ripening on the vine at Freighter View Farms in Bay City, Michigan.

The gallery's legacy figcaption says “freshly harvested red tomatoes,” but the inspected image bytes show yellow and green fruit still ripening on the vine. That caption was not reused. The accepted caption and alt text describe the visible image accurately.

### Accepted attribution and image text

- **Alt:** Yellow heirloom tomatoes and a green fruit ripening on the vine at Freighter View Farms in Bay City, Michigan; photo by Chris Izworski.
- **Caption:** Yellow heirloom tomatoes ripening on the vine at Freighter View Farms in Bay City, Michigan.
- **Description:** A close view of yellow and green heirloom tomatoes ripening on the vine in a Freighter View Farms garden in Bay City, Michigan; photo by Chris Izworski.
- **Credit text:** Photo by Chris Izworski, Freighter View Farms.
- **Copyright notice:** Copyright © Chris Izworski. Owner-authored photography, reused with the photographer's permission.
- **Visible page credit:** “Featured photograph by Chris Izworski, Freighter View Farms,” linked to the original photo gallery.

The JSON-LD primary ImageObject carries the catalog's exact alt text as its `name`, plus its caption, description, credit and copyright notice. Its `creator` identifies Chris Izworski and Freighter View Farms; `copyrightHolder` identifies Chris. No formal third-party license or capture date is invented.

## Derivatives

Rendered by `scripts/render-visual-discovery.py` with the repository-pinned Pillow 11.3.0 dependency. The renderer enforces the output path, crop ratio, source dimensions, no-enlargement rule, JPEG format and 300 KiB output ceiling. Both derivatives are well below the size ceiling.

| Role | Crop box in source pixels | Output | Bytes | SHA-256 |
| --- | --- | ---: | ---: | --- |
| Social / OG / Twitter | `[0, 160, 1280, 832]` | 1200 × 630 JPEG | 112,045 | `a5b9c4a7607ecd62935c0fc1c06d3bee76bb7dfdcaa37afbb2871e7cd3ed4381` |
| Discover / JSON-LD | `[0, 120, 1280, 840]` | 1200 × 675 JPEG | 123,789 | `eaa2f768e62ebda65d05f32f7328a715db7254e1fd4bc743d0c6b498e7eaea55` |

## Thumbnail inspection

All six thumbnails were generated from the committed derivatives and inspected at the requested widths. The yellow tomato subject remains recognizable at 160 px; at 390 and 600 px the fruit, stems and vine detail remain clear. The central-right tomato remains fully visible; the left fruit is partly outside the original source framing, not cut by an accidental crop. No important subject is lost, and there is no text or watermark.

| Role | 160 px | 390 px | 600 px |
| --- | --- | --- | --- |
| Social | ![Social thumbnail 160](heirloom-tomatoes-michigan/social-160.jpg) | ![Social thumbnail 390](heirloom-tomatoes-michigan/social-390.jpg) | ![Social thumbnail 600](heirloom-tomatoes-michigan/social-600.jpg) |
| Discover | ![Discover thumbnail 160](heirloom-tomatoes-michigan/discover-160.jpg) | ![Discover thumbnail 390](heirloom-tomatoes-michigan/discover-390.jpg) | ![Discover thumbnail 600](heirloom-tomatoes-michigan/discover-600.jpg) |

**Thumbnail verdict:** PASS — subject legible at all widths; no bad crop.

## Render and release evidence

- **Renderer workflow:** https://github.com/izworskic/chrisizworski-com/actions/runs/48799081756
- **Render commit:** `eabeaa6477e8b6beb1be3cc302b641707ef38b39`
- **Source SHA-256 and both derivative hashes:** recorded in `config/visual-discovery.json`; the renderer regression test reproduces the committed outputs.
- **PR exact-head CI:** to be verified after the single activation PR is opened.
- **Exact-head Vercel preview:** to be identified and fetched after the final branch head is pushed.
- **Owner browser inspection:** pending. The owner will inspect page rendering and both derivative dimensions in the exact-head Vercel preview.
- **Merge / publication:** not approved. Do not merge until the owner confirms the preview inspection.
