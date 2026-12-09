# Au Sable River Map source recovery

`index.html` is the complete page recovered from the existing production host on
October 6, 2026. Its unedited SHA-1 exactly matched Vercel's original source file
identifier, as recorded in `provenance.json`.

The recovery changes only three canonical publisher references and a small,
static creator-profile credit. The title, canonical, map data, inline scripts,
FAQ, existing links, analytics and advertising integrations remain intact.

The original 50-file deployment manifest is recorded for repeatable deployment.
Only `index.html` is replaced; the other 49 source files retain their original
content hashes. Vercel can resolve these already-uploaded content hashes when
creating a preview with `deploymentId` set to the original deployment. Do not
deploy the page by itself: that would omit the APIs and share images.

Preview `dpl_3AowwfYzLbt8pGq2CzFFSFme193i` reached READY. Its source-file inventory
matches the original manifest, with exactly one changed file. The page returned
HTTP 200 with the expected new SHA-1, and both `/api/snapshot` and the `/trip`
share route returned HTTP 200.

Full auxiliary API source text remains to be recovered. The connector's file
content responses are truncated, so they must never be treated as complete
source files. The creator contract deliberately keeps this recovery pending
until those auxiliary sources are versioned; passing public HTML is a separate
claim from complete source ownership.

## Declared edits after recovery

`declared-edits.json` records every later change to `index.html` with the exact
original text it replaced, in the order applied. `tests/ausable-recovery.test.js`
undoes them and still proves every other original byte is unchanged. Add a
record for any future edit instead of loosening that test.

- 2026-12-09: weather moved from Open-Meteo to the National Weather Service
  (`api.weather.gov` hourly forecast for the current hour, called from the
  visitor's browser). Day length is computed locally. `/api/snapshot` was
  checked: it proxies the phenology site and makes no Open-Meteo call itself.
- 2026-12-09: the shared network Auto ads loader (`network-ads-v1.js`) was
  added before `</head>`, per `docs/AUTO_ADS_NETWORK.md`.

Neither change reaches production until this page is redeployed to the
`ausable-river-map` Vercel project as described above (only `index.html`
replaced). A merge here does not deploy it.

## Files recovered into the repo (2026-12-09)

All 49 supporting files are now in this folder, and each one's SHA-1 matches
`provenance.json` (`node scripts/audit-au-sable-source-recovery.cjs
--require-ready` reports `owner-source-verified`). `vercel.json`, `robots.txt`,
`sitemap.xml`, the Google verification file, `og.png` and the 44 `og/` share
images came from the live deployment; `api/share.js` (the `/trip` share route)
and `api/snapshot.js` (the phenology panel) came from the production
deployment's source through the Vercel API. The folder can now be deployed
from git as a whole.
