# Outdoor API fieldbook

Use this catalog at the start of each new tool and each improvement. It is a shared discovery resource for chrisizworski.com and its tool repositories. Keep one [catalog.json](catalog.json) on the central branch. It holds public research leads. Production adapters, credentials, operational status, user data and commercial analytics belong elsewhere.

## Find a source in seconds

From the central repository root, use Node without installation, credentials or network access.

```sh
node docs/outdoor-sources/lookup.cjs --region mi "quiet clear lake canoe launch"
node docs/outdoor-sources/lookup.cjs --tool saginaw-river-ship-watch "dock passage ais"
node docs/outdoor-sources/lookup.cjs --tool shorefeel "beach temperature wind" --json
node docs/outdoor-sources/lookup.cjs --tool living-garden "monarch host flower"
node docs/outdoor-sources/lookup.cjs --region mi "trout stocking tawas"
node docs/outdoor-sources/lookup.cjs --signal catalog "discovery search"
node docs/outdoor-sources/lookup.cjs --get mi-lake-contours
node docs/outdoor-sources/lookup.cjs --evidence hold
node docs/outdoor-sources/lookup.cjs --help
```

For a new tool, use the decision and a few concrete terms. For an existing tool, use its [registry ID](../../benchmarks/tool-network-registry.json) and name the missing capability. Search a second time by the needed field, e.g. “temperature at depth”. The default output has up to six leads. Only explicit region filters restrict coverage. These include broader regions where local coverage needs checking. A match is a relevance hint only. Unknown IDs raise an error. A zero-result search is a cue to investigate.

**From another repository or a connector-only session**, read [the central catalog](https://github.com/izworskic/chrisizworski-com/blob/main/docs/outdoor-sources/catalog.json) at a pinned main commit. Use GitHub file search or find in the file on source IDs, decision words and keywords. Read the complete matching records, including evidence and limits. If using a central checkout, run the command there and work in the owning repository. Avoid mirrored catalogs. If central access is unavailable, record that gap, use the owning repository's sources and verify the publisher directly.

## Use the result

1. Check the owner's existing adapter and nearby tools first. Decide what changes for a visitor, which missing fact could change that answer and how old it can be. For layout or wording work, a brief “existing data suffice” with rationale completes the lookup.
2. Compare candidates by actual local coverage, reliability, independence and cost. Several services can repackage the same observation. Keep one line in the existing plan or PR describing the decision, IDs considered, reuse or gap and fallback. No extra artifact is needed.
3. Before adding a feed, follow [public-data-scout](../../.agents/skills/public-data-scout/SKILL.md) and the owning repo’s source and freshness checks. Read the primary terms for commercial display, caching, attribution, media and redistribution. Verify fields, units, version, max age, local time, quota and key handling. Inspect dated samples and exercise stale, missing, invalid, partial and failed responses. Preserve unknowns. Verify current rights even on a previously used source.
4. Check the publisher for gaps and better options when the catalog falls short. Add a reusable discovery or correct the existing record in the same central PR where practical. For work outside this repository, bring the change back here in scope or note the candidate in the handoff. Do not activate a vendor, add a polling job or change a public answer just to use a source.

## Starting combinations

| Decision | Candidate IDs | Test before relying on the result |
| --- | --- | --- |
| Which launch on a clear, quiet lake? | mi-lake-clarity, mi-boat-access, mi-lake-contours, nps-sound, mdot-traffic, nws-weather | Join to the correct lake, verify current access and keep historical clarity and modeled noise separate from wind. |
| Will the ship reach downtown Bay City? | usace-docks, usace-channels, noaa-ais, usace-vessels | Split comparable tracks by direction and stops. Do not infer a berth from proximity alone. |
| Is a beach about to cool? | canada-wcps, canada-waves, glos-seagull, chicago-beaches | Backtest by location and depth. Reject sentinel values such as the negative wave fields seen in a Chicago sample. |
| Which snow report applies to a trail? | iem-lsr, nohrsc-snow, ncei-climate, nws-weather | Distinguish observed snowfall interval, estimated depth and forecast. |
| When will leaves turn along this hike? | mi-forest-stands, usfs-trails, usa-npn | Match stand type, survey vintage and current phenology. Leave gaps visible. |
| Which butterfly plants fill a bloom gap? | globi, itis, usa-npn, gbif | Separate nectar visits from larval hosts. Confirm regional suitability and rights. |
| Where could I see the aurora? | swpc-ovation, nasa-black-marble, usno-events, nws-weather | Verify forecast time, clouds and horizon. A satellite light map does not measure current sky darkness. |
| Which Lake Huron rivers received trout? | glfc-stocking, mi-stocking-sites, mi-trout-streams, mi-trout-regs | Filter release records by species and year. Check stream identity and the current DNR guide. Never infer public access or catch odds. |
| When does it get dark enough to see meteors? | sunrise-sunset, usno-events, seven-timer, canada-astronomy | Compare local twilight and moon times with the forecast’s valid hours. Decode cloud, transparency and seeing separately. |
| Which beach has a history of sudden cooling? | glahf-upwelling, glahf-shoreline, glos-seagull, canada-wcps | Use 2006–2012 upwelling history to select sites for a backtest. Require recent nearshore observations before changing an answer. |
| How does this river compare with a typical week? | usgs-flow-normals, usgs-channel-visits, usgs-water | Use measurement time. A Saginaw field record updated in 2026 describes an ice measurement from 2003. |

## Where to look next

Use `--signal catalog` to find machine-readable directories. Search by geography, field and publisher. Follow a result to its original dataset, terms and sample. Record that source once, even when several directories list it. Search `--evidence hold` for leads awaiting access, rights or cost decisions.

| Starting point | What to try |
| --- | --- |
| [RapidAPI free collection](https://rapidapi.com/collection/list-of-free-apis) | Look up `rapid-geodb`, `rapid-weatherapi` and `rapid-weatherbit`. Compare the marketplace allowance and bandwidth charges with direct provider terms. A free tier can require enrollment. |
| [Google Cloud APIs](https://cloud.google.com/apis) | Use `google-discovery` for supported service versions and `earth-engine-catalog` for source imagery. Check billing and display restrictions per product. For a directions link, [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) work without a key. |
| [api.data.gov](https://api.data.gov/) | Start with [Data.gov’s v4 search](https://resources.data.gov/catalog-api/) for datasets. Check [gateway limits](https://api.data.gov/docs/rate-limits/) and [USGS access](https://api.waterdata.usgs.gov/docs/ogcapi/keys/) for actual calls. A catalog record is metadata. |
| [Code-Garage](https://code-garage.com/en/blog/powerful-free-apis-for-projects-applications-website) | Trace leads to the publisher, including `nasa-donki` and `open-food-facts`. Review the holds on OpenSky, Trefle and OpenWeather before proposing them. |
| [Mixed Analytics](https://mixedanalytics.com/blog/list-actually-free-open-no-auth-needed-apis/) | Try the saved examples for `open-topo-data`, `sunrise-sunset`, `seven-timer` and `inat-observations`. Check attribution, quotas and ad-supported use separately from authentication. |
| [GitHub](https://github.com/AdamCottrill/GLFishStockR), [U-M fisheries services](https://arcgis-server.lsa.umich.edu/arcgis/rest/services/IFR) and [Canadian open data](https://github.com/ECCC-MSC/open-data) | Read public clients and service metadata for parameters, units and dates. The GLFishStockR client led to the `glfc-stocking` example. Confirm access and limits with the agency. |

## GitHub and Hugging Face

The 2026-12-16 expansion follows 19 leads from GitHub and 13 from Hugging Face. The platform keywords describe where the research started. For a public product, prefer the publisher link in the record. A public repository can be a wrapper, a historical snapshot or a reference implementation. Check the underlying source before adding a dependency.

```sh
node docs/outdoor-sources/lookup.cjs "github detroit riverwalk"
node docs/outdoor-sources/lookup.cjs "huggingface lake effect radar"
node docs/outdoor-sources/lookup.cjs --evidence hold "huggingface"
node docs/outdoor-sources/lookup.cjs --get hf-storm-radar --json
```

### Four tests to try first

| Existing decision | Examples and checks |
| --- | --- |
| Where did the lake-effect snow band actually land? | [Silurian statistics](https://datasets-server.huggingface.co/statistics?dataset=Silurian/nexrad-storm-catalog&config=default&split=train) returned 1,496 U.S. lake-effect event and radar pairs. Deduplicate events, select Michigan cases, then compare archived `noaa-hrrr` runs with `noaa-nexrad` scans and independent `iem-lsr` reports. Hold out full storms. Verify dates and radar coverage. |
| Will a freighter continue past the next park? | Use [PyTSA](https://github.com/nikpau/pytsa) as a reference on splitting tracks. Its code is GPL-licensed. Test stop and turn logic on local `noaa-ais` trips. German tracks in `hf-inland-tracks` are for testing code only. The single-ship scenes in `hf-ship-images` cannot establish arrival accuracy. |
| Is the nearshore temperature unusual? | The `glsea-lake-averages` sample returned 16.32 °C for Huron on day 180 of 2024. Reuse ShoreFeel’s existing access. Compare lake means with local `glos-seagull` observations at known depths. [LakeBeD statistics](https://datasets-server.huggingface.co/statistics?dataset=eco-kgml/LakeBeD-US-CSE&config=default&split=train) include a depth minimum of −99,999. Check flags, units and original lake files before any aggregation. |
| Has this forest started to turn? | The [PhenoCam client](https://github.com/bluegreen-labs/phenocamr) documents transition dates. Reuse the existing fall-color code and compare a fixed camera region against its own history. The Sanford series is a southern Michigan example. Check canopy type and local observations before extending any claim. |

Other useful starting points include [EasySnowData](https://github.com/egagli/easysnowdata) for snow products, [LAGOS-US](https://github.com/cont-limno/LAGOSUS) for lake joins, [MobilityData](https://github.com/MobilityData/gbfs) for operator feeds, [Skyfield](https://github.com/skyfielders/python-skyfield/blob/master/documentation/earth-satellites.rst) for satellite visibility and the [Global Meteor Network](https://github.com/gmn-data-platform/gmn-data-platform) for shower records. For a growing-degree-day calculation, compare [UC ANR’s methods](https://github.com/ucanr-igis/degday) and record thresholds, start date and formula before comparing seasons.

### Hub revisions reviewed on 2026-12-16

Follow the pinned links to reproduce the review. The ordinary catalog and viewer URLs can change. Dates below describe Hub revisions. The data may be much older. License labels come from the cards and require upstream verification. The two noncommercial collections stay on hold. Previewing a file listing or a schema does not validate individual records.

| Catalog ID | Repository at reviewed revision | Updated | Card license |
| --- | --- | --- | --- |
| `hf-storm-radar` | [Silurian/nexrad-storm-catalog](https://huggingface.co/datasets/Silurian/nexrad-storm-catalog/tree/cd99f0cc777eeb2e4387e20164b2fb8c53a9955f) | 2026-11-14 | APACHE-2.0 |
| `hf-lake-ice` | [monster-monash/LakeIce](https://huggingface.co/datasets/monster-monash/LakeIce/tree/012402e11e9d400be7b414c01d344a0957ba8e83) | 2025-04-14 | CC-BY-4.0 |
| `hf-snow-water` | [Geoweaver/SnowWaterEquivalent_trainingdata](https://huggingface.co/datasets/Geoweaver/SnowWaterEquivalent_trainingdata/tree/e119a55c4edccecf0d114efd81bc15b94a8a864f) | 2025-01-28 | CC-BY-4.0 |
| `hf-lakebed` | [eco-kgml/LakeBeD-US-CSE](https://huggingface.co/datasets/eco-kgml/LakeBeD-US-CSE/tree/1c3f6cf6c08e94b503fab9c1e1125e8164328106) | 2024-12-05 | CC-BY-4.0 |
| `hf-torrent` | [skyan1002/flash-flood-benchmark-data](https://huggingface.co/datasets/skyan1002/flash-flood-benchmark-data/tree/80ca81165ce6f255704b0bb205e56642d082ed47) | 2026-08-26 | CC-BY-4.0 |
| `hf-water-masks` | [giswqs/s2-water-dataset](https://huggingface.co/datasets/giswqs/s2-water-dataset/tree/4b21c17e86f2ea67fbb927817e194631d05b51c9) | 2026-02-22 | CC-BY-4.0 |
| `hf-ship-images` | [embed2scale/S1-single-ship-downstream](https://huggingface.co/datasets/embed2scale/S1-single-ship-downstream/tree/f72be474b44c339ef9870f4a2641c99589d7c6b9) | 2026-08-24 | CC-BY-4.0 |
| `hf-inland-tracks` | [kawihss/ais-inland-vessel-trajectories](https://huggingface.co/datasets/kawihss/ais-inland-vessel-trajectories/tree/08e8ad3a0f976a1cd84a7d41db7c0f9e7b2e5601) | 2026-07-02 | CC-BY-4.0 |
| `hf-fire-images` | [ibm-esa-geospatial/ImpactMesh-Fire](https://huggingface.co/datasets/ibm-esa-geospatial/ImpactMesh-Fire/tree/00c6719952d591a7dcf6a8bfc1a245f2694c5e29) | 2026-09-25 | CC-BY-4.0 |
| `hf-birdset` | [DBD-research-group/BirdSet](https://huggingface.co/datasets/DBD-research-group/BirdSet/tree/f1e476b0ba15749927df577f194adca1e5513297) | 2026-05-08 | CC-BY-NC-4.0 |
| `hf-phenology` | [dcher95/PPE-Global](https://huggingface.co/datasets/dcher95/PPE-Global/tree/96dfc71f9fe931134020ea9a8c5aaf4540d7741c) | 2026-09-16 | CC-BY-NC-4.0 |

Use [Hub research](../../.agents/skills/hf-hub-research/SKILL.md) for a short read-only check of the card, revision, splits, rows, missing values and statistics. Reject mismatched geography and missing dates. When the viewer fails, fall back to the original release or leave the question open. No model code, weights, gated content, remote jobs or subscriptions are needed to search this catalog.

For a possible **offline experiment only**, consider whether a buoy temperature forecast can beat the current method, persistence and seasonal normals on the same withheld dates, locations and horizons. Two forecasting models were inspected through metadata only. [Amazon Chronos-Bolt Tiny](https://huggingface.co/amazon/chronos-bolt-tiny/tree/a0e552de83495b5c28c14c71c374f3e33280b340) uses `chronos-forecasting` (2025-11-21, 8.7M parameters). [Google TimesFM 2.5](https://huggingface.co/google/timesfm-2.5-200m-pytorch/tree/1d952420fba87f3c6dee4f240de0f1a0fbc790e3) uses `timesfm` with PyTorch (2025-10-02, 231.3M parameters). Both list Apache-2.0 and require separate runtime packages. Neither was run or counted as a data source. Confirm terms, code, memory and cost before any experiment. Follow [model evaluation](../../.agents/skills/ml-justification/SKILL.md) and keep the existing answer unless local errors and missed cold-water events improve.

## Keep the catalog useful

The 2026-12-16 snapshot has 222 entries across APIs, maps, files and grids. The latest 32 include 17 response samples or metadata checks, one dated file index, 11 documentation reviews and three holds. The checked-in records are authoritative for future work. They are searchable without the separate interactive snapshot.

- Keep records alphabetized by stable lowercase ID. Check both the URL and underlying dataset for duplicates. Update the original entry when a service moves. Keep IDs stable and mark withdrawn or doubtful sources on hold with the reason and next check.
- Copy a similar record. Supply the source name, decision, constraints and fallback, official HTTPS documentation or service URL, practical keywords and broad geographic scope. The region is the intended use here. A signal describes the primary use and can be one of inventory, observation, estimate, forecast, bulletin or catalog. Format describes the preferred access method.
- Use docs for documentation or metadata review, sample for a query returning records or catalog metadata, index for a dated file listing, and hold for a known blocker. Include a reproducible public example URL for sample and index. Label any failed test accurately. Do not store secrets, signed links, sensitive coordinates or raw payloads. Keep evidence linked to the exact product. A working listing does not establish usable file contents.
- The reviewed date is the last source inspection, never the observation time or a certification. Recheck the provider when shortlisted. Update the date only when the evidence is renewed. A hold is excluded by default. Read holds explicitly when looking for known issues.
- Run the offline checks below and try representative searches before submitting changes. Existing repository ownership, attribution, privacy and release rules apply.

```sh
node docs/outdoor-sources/lookup.cjs --check
node --test tests/outdoor-sources.test.js
```
