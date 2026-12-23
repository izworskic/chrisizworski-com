# Find a ship on the Great Lakes

December 15, 2026 · Existing canonical /great-lakes-freighter-tracking/

## What a visitor can do

Someone on shore can put a name to a ship. Someone following a particular freighter can type part of a name or its MMSI, open the report, then save the ship or check a nearby watch. Proximity describes the last reported position. It cannot verify a passage, berth or arrival time.

The December map-first design put both the live chart and the name field well below the opening content on a phone. A search-only entry would lose the person who sees a ship but has no name. The chosen layout combines the chart and a matching list. On small screens the results move up as a visitor searches. Desktop keeps the two together. Counts on the overview zoom to the underlying reports and retain exact positions for selection. The chart, name search and watch list use the same feed. The list works without the map and a timestamped snapshot remains readable without JavaScript.

## Discovery and ownership

The finalized private Search Console comparison through December 12 shows demand for finding ships and opening a live map, with room for more clicks at existing ranks. Preserve the leading subject and ownership in the title, name the map and explain the actual lookup in the snippet and opening copy. Answer how to identify a ship from shore, find a named vessel and interpret missing data. Keep existing photo rights, preview, canonical, publisher, ad placement, weekly recording and local tool URLs. The directory still handles discovery by port. Local tools own passage decisions. Add no duplicate landing pages.

- [Google title guidance](https://developers.google.com/search/docs/appearance/title-link) and [snippets](https://developers.google.com/search/docs/appearance/snippet) inform alignment of visible content and metadata. Google selects the displayed result.
- [Northern Coasts](https://thenortherncoasts.com/ships) pairs a map with shore viewing. [BoatNerd](https://ais.boatnerd.com/passage/port/port-huron) organizes passage reports by place. The useful connection here is from one recent position to the relevant watch and a repeat lookup.
- [Natural Earth lakes, 1:10m v5.0.0](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/) are [public domain](https://www.naturalearthdata.com/about/terms-of-use/). The dedicated overview uses a WGS84 union of the five lakes, Lake Saint Clair, Georgian, Saginaw and Whitefish bays, North Channel and St. Marys River, simplified at 0.012 degrees and rounded to 0.001. Generalized outlines are for orientation only. Detail uses the existing OpenStreetMap layer. The overview never determines which vessel reports qualify.
- Retain provider attribution, 30-minute AIS limit, 15-minute movement evidence and the bridge's separate rights gate. Future observations must not appear in the initial snapshot. A refresh failure keeps only unexpired reports. Missing reports cannot prove empty water.

## How to decide whether it worked

Keep private figures and search rows in the private analytics workflow. Exclude the deployment day. Check the first seven complete days for regressions, compare 28 days to the previous 28, then repeat after 56 days. Recompute page CTR from total clicks and impressions. Check the same leading tracking and map phrases separately, including movement into positions one through five, and compare within position bands. Check mobile separately when available. Count incremental relevant map, name and identification impressions, including which URL wins them. Compare against seasonal shipping demand, winter layup and local page changes. Report query coverage separately from page totals.

An increase in comparable CTR with stable or growing relevant impressions and clicks supports keeping the listing. Falling impressions with steady rank call for a season and demand check. Rising impressions with weaker CTR call for a query and snippet inspection before another rewrite. Watch local cannibalization. Do not infer causation or revenue from an opening week.

The first usable board, typed search, intentional ship open and successful search selection emit tracker_view, tracker_search, tracker_ship_open and tracker_search_found. Compare opens to usable boards and successful selections to searches. Also observe tracker_group_open, tracker_type_filter, tracker_map_expand, tracker_save, tracker_local_watch, tracker_layup and tracker_feed_error. These are first occurrences per document with a canonical location. Never send typed text, vessel IDs, coordinates or saved names as parameters. Check event availability privately before calculating ratios. Missing data stays unknown.

## Acceptance and reversal

Check 320 through 1440 pixel layouts, keyboard selection, grouped markers, clear, expand and restore, type and corridor filters, simple and saved-name returns, outage, expiry and the no-script list. Keep the shared hub and Mackinac watch working. For a regression revert the page, finder files, shared script change, snapshot guard, sitemap date and associated expectations as one change. No storage or provider migration.
