# Outdoor API fieldbook

Use this catalog at the start of each new tool and each improvement. It is a shared discovery resource for chrisizworski.com and its tool repositories. Keep one [catalog.json](catalog.json) on the central branch. It holds public research leads. Production adapters, credentials, operational status, user data and commercial analytics belong elsewhere.

## Find a source in seconds

From the central repository root, use Node without installation, credentials or network access.

```sh
node docs/outdoor-sources/lookup.cjs --region mi "quiet clear lake canoe launch"
node docs/outdoor-sources/lookup.cjs --tool saginaw-river-ship-watch "dock passage ais"
node docs/outdoor-sources/lookup.cjs --tool shorefeel "beach temperature wind" --json
node docs/outdoor-sources/lookup.cjs --tool living-garden "monarch host flower"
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

## Keep the catalog useful

The initial research on 2026-12-16 combines the original 75 entries with 45 subsequent discoveries. The checked-in records are authoritative for future work. They are searchable without the separate interactive snapshot.

- Keep records alphabetized by stable lowercase ID. Check both the URL and underlying dataset for duplicates. Update the original entry when a service moves. Keep IDs stable and mark withdrawn or doubtful sources on hold with the reason and next check.
- Copy a similar record. Supply the source name, decision, constraints and fallback, official HTTPS documentation or service URL, practical keywords and broad geographic scope. The region is the intended use here. A signal describes the primary use and can be one of inventory, observation, estimate, forecast, bulletin or catalog. Format describes the preferred access method.
- Use docs for documentation or metadata review, sample for a query returning records or catalog metadata, index for a dated file listing, and hold for a known blocker. Include a reproducible public example URL for sample and index. Label any failed test accurately. Do not store secrets, signed links, sensitive coordinates or raw payloads. Keep evidence linked to the exact product. A working listing does not establish usable file contents.
- The reviewed date is the last source inspection, never the observation time or a certification. Recheck the provider when shortlisted. Update the date only when the evidence is renewed. A hold is excluded by default. Read holds explicitly when looking for known issues.
- Run the offline checks below and try representative searches before submitting changes. Existing repository ownership, attribution, privacy and release rules apply.

```sh
node docs/outdoor-sources/lookup.cjs --check
node --test tests/outdoor-sources.test.js
```
