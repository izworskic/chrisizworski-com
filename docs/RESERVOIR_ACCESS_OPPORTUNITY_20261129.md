# Reservoir access intelligence: market and source gate

Research date: 2026-11-29 (America/Detroit). Status: EXPERIMENT, production build not authorized by evidence. Operation 1 Million.

Intake: Owner wants national year-round growth. Opportunity Scout leads this PROPOSE/REVIEW research spike before Experience Investment; Search Demand and Public Data Scout supply evidence. Existing central registry has Michigan Boat Launches, National Rivers and National Coastal; no registered Powell or Mead launch decision owner was found. No public route, API, cron, dependency, paid data, or product registry mutation. No automatic merge.

## Existing-answer audit

A public web search for Lake Powell boat ramps open today, water level, minimum elevations, vessel restrictions, access and alternatives returned multiple directly overlapping answers. Search result ordering is not a verified personalized Google top-ten ranking.

| Existing answer | What it already does |
| --- | --- |
| [NPS Glen Canyon changing lake levels](https://www.nps.gov/glca/learn/changing-lake-levels.htm) | Vessel-class availability, elevations, restrictions, current operational notes |
| [Lake by Lake](https://lakebylake.com/lakes/utah/lake-powell/boat-ramps/) | Ramp status, threshold margins and alerts |
| [Lake Powell Now](https://lakepowellnow.com/boating) | Ramp, marina, seasonal services and ferry/access context |
| [HydroStatus](https://hydrostatus.com/lake-powell/boat-ramps/) | NPS status and calculated elevation margin with source dates |
| [ReservoirBench](https://reservoirbench.com/lake-powell-boat-ramps/) | Daily elevation against ramp thresholds |
| [Lake Powell Water Database](https://lakepowell.water-data.com/) | Historical water level and ramp margins |
| [Lake Powell Data](https://lakepowelldata.com/ramps) | Launch thresholds and key cutoff elevations |
| [Lake Powell Water Level](https://www.lakepowellwaterlevel.com/) | Water level and ramp status |
| [LakeLevelNow](https://lakelevelnow.com/lake/lake-powell/boat-ramps/) | NPS operational status and elevation |
| [Visit Utah](https://www.visitutah.com/places-to-go/parks-outdoors/glen-canyon-lake-powell/boating-guide) | Geographic launch alternatives and approach context |

Lake Mead likewise has [NPS conditions](https://www.nps.gov/lake/planyourvisit/conditions.htm) and [Lake by Lake ramp comparisons](https://lakebylake.com/lakes/nevada/lake-mead/boat-ramps/). Reject a generic elevation dashboard, national ramp directory, or status-only clone. The narrower trip-readiness question has potential but competitors already cover portions of it; meaningful comparative advantage is NOT VERIFIED.

## Candidate briefs

### A. Powell vessel-specific launch readiness (lead experiment)

Decision: Before towing, which launch fits my vessel and approach corridor, and what unresolved requirements must I check? Peak demand hypothesis: spring through fall; dry-climate and changing-water context year-round. Wrong answer risks wasted travel and unsafe launch. Distinct visitor inputs: vessel class, north/south approach, optional onward lake visit. First useful proof: source-labeled comparison of public ramps, official class restrictions, ferry/road detour and inspection requirements. Never infer safe launch, exact vehicle eligibility or an open ramp solely from elevation. Link to existing Michigan launch and national rivers owners only when relevant. No claim of national volume or incremental impressions.

### B. Mead low-water launch and marina contingency

Decision: Which access is officially available for my vessel, and which marina services are actually available if conditions change? Warm-climate year-round hypothesis. Existing NPS and Lake by Lake already answer basic ramp status. [Temple Bar strategy](https://www.nps.gov/lake/planyourvisit/temple-bar-marina-low-water-operations-strategy.htm) distinguishes funded, conditional future work from present access. Candidate only: require independently dated operating notices, Reclamation elevation, access rules and operator service availability. Do not turn proposed works into current status or generalize Powell thresholds to Mead. No build until distinct utility, durable feed and demand evidence exist.

### C. Olympic coast tidal access (alternative if reservoir fails)

Decision: Does a planned coastal outing fit the official tide restrictions, daylight and current hazards, including the return? [NPS tide safety](https://www.nps.gov/olym/planyourvisit/tides-and-your-safety.htm), [trail conditions](https://www.nps.gov/olym/planyourvisit/wilderness-trail-conditions.htm), and [day hiking](https://www.nps.gov/olym/planyourvisit/day-hiking-at-olympic.htm) establish the visitor problem. Existing tide calendars and visitor guides answer parts of it; route-specific thresholds and datum, safe egress and marine forecast integration require a full competitor/source audit. Extend the existing national coastal owner, not a competing hub. No route or new forecast engine in this research.

Tailwater generation dashboard is deferred: [TVA](https://www.tva.com/environment/recreation/trout-fishing-the-tva-tailwaters) and [TWRA](https://www.tn.gov/twra/fishing.html) already publish the core schedules and access context. Downstream observation/lag and local restrictions would require a distinct validated decision.

## Primary-source feasibility ledger (Powell)

| Source | Evidence observed | Proposed contract / disposition |
| --- | --- | --- |
| [NPS conditions and ramp table](https://www.nps.gov/glca/learn/changing-lake-levels.htm) | Updated Nov 27; elevation labeled Nov 26; separate houseboat, small motorized, paddlecraft statuses | Operator authority. Preserve effective date, raw status class, notes and threshold provenance. Parser and scheduled retrieval permission, rate limits and stability NOT VERIFIED. EXPERIMENT. |
| [USBR RISE item 508](https://data.usbr.gov/catalog/2362/item/508) | Catalog listing specifies daily elevation; opening catalog returned maintenance page in one attempt | No validated machine response. NOT VERIFIED. |
| [USBR daily table](https://www.usbr.gov/rsvrWater/rsv40Day.html?siteid=919) | Nov 28 reading 3541.35 ft, provisional | Human-readable sample only. [Publisher warns application is being decommissioned](https://www.usbr.gov/uc/water/). Reject as sole durable production endpoint; validate HydroData/RISE, datum, timestamps, units, revisions, rights and limits first. |
| [UDOT ferry](https://connect.udot.utah.gov/current-conditions/lake-powell-ferry-crossing/) | Not operating; no 2026 service anticipated; road detour published approx 149 miles | Actual ferry operator controls ferry status. Event-updated page; retrieval time is not observation time. Do not synthesize driving duration. EXPERIMENT. |
| [Utah DWR boating requirements](https://stdofthesea.utah.gov/ais/boating-at-lake-powell/) | Exit inspection/decontamination, seasonal and vessel-specific dry periods | Rules reference, not proof a technician is present. Confirm Arizona and Utah applicability and effective dates. Link authority; do not automate legal compliance until verified. |
| [NPS seasonal hours](https://www.nps.gov/glca/planyourvisit/seasonalhours.htm) | Seasonal facility closures | Keep launch vs service availability distinct. NOT VERIFIED for automated ingestion. |

## Real evidence replay (dated sample, not live service)

NPS reported 3541.22 ft for Nov 26 and USBR published 3541.35 ft for Nov 28. Keep these observations separate and retain their dates. At the latter elevation the arithmetic margin relative to the 3515 ft Stateline Auxiliary threshold is +26.35 ft; relative to the 3525 ft Bullfrog North threshold it is +16.35 ft. That arithmetic does not determine the operator status.

- South, small motorized vessel: NPS lists Stateline Auxiliary available; Wahweap Main closed for motorized use. Present operator status as a dated report, not an assurance of current access.
- North, small motorized vessel: Bullfrog North reported as launch at own risk. Do not upgrade to available because margin is positive. Halls Crossing closed.
- Paddlecraft: Stateline Auxiliary closed to this class in the current NPS table; other sites may be launch at own risk. Do not infer permission from motorized status or blanket shoreline guidance.
- Ferry: NPS lists 3575 ft, UDOT lists 3565 ft. Both say closed; preserve conflict, defer to UDOT for actual operation, do not predict reopening from either threshold. Use UDOT approximate road distance only, not an estimated trip duration.
- Wahweap Main: NPS ramp-place page [published condition](https://www.nps.gov/places/wahweap-main-launch-ramp.htm) references 3548 ft while the current table lists 3545 ft. Do not silently reconcile or assume a universal minimum.
- Missing, stale, malformed or disagreeing feeds: withheld positive access judgment, last-known source date only, direct agency links. A positive margin never overrides closure, own-risk status, class restriction or operator conflict.

These are a manually inspected scenario replay using public source samples. No automated parser, browser acceptance, endpoint reliability, licensing review, or release gate is claimed passed.

## Search demand and gate

Historical owner-export signals exist for boat-launch discovery in Michigan, but no comparable current page/query evidence for this specific national visitor decision. Private metrics intentionally omitted. Semrush keyword reports unavailable (API units exhausted). National keyword volume, difficulty, seasonality and incremental search outcome NOT MEASURED. No purchase or new account needed for this spike.

Registry scoring remains authoritative: distinct intent 25, network fit 20, unique utility 20, authority/season fit 15, measurement plan 10, cannibalization safety 10. Build threshold 70; priority threshold 85. Do not assign a numerical total while existing-answer differentiation and source feasibility are unresolved. No priority build passes today. Public source availability alone is not a moat.

## Next bounded proof

Compare two concepts in a non-production research setting: (1) a vessel/corridor eligibility matrix with source-specific decision gates; (2) a trip-preparation itinerary with explicit unknowns, operator links and onward decontamination context. Test against the official NPS table and Lake Powell Now, including correct handling of conflicting thresholds, stale status, closed ferry, unverified access road, unsupported vessel and unavailable service. Demonstrate a materially better task outcome, durable source access and cost limits before proposing a product implementation. If the existing answers meet the task, stop Powell and evaluate the Olympic coastal opportunity instead.

For any later implementation: Experience Investment, source acceptance, geospatial checks, real browser at 390/1280, accessibility/no-JS, complete owning-repo checks, independent review, explicit approval, deployment and Sentinel registration. Measure comparable private Search Console windows after publication. No new URLs or operational expenditure approved by this brief.
