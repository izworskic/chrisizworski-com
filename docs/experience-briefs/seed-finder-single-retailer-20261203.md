# Seed Finder: compare one retailer

Mode IMPLEMENT / RETURN; lead Experience Investment. Canonical: /seed-finder/. Intake: only winter guide PR #2112 was open; no Seed Finder overlap. This is an optional shopping-list decision, not a redesign of search or an automatic checkout. Existing cart selections, search and historical source contracts remain authoritative.

## Decision and alternatives

The visitor has saved varieties and needs to know whether one retailer can cover the remaining list, and what standard shipping does to the estimate. The original notebook only totals already selected items, excluding shipping; the visitor must separately reconstruct every alternative. The catalog tool finds suppliers and print catalogs, and the Matchmaker chooses cultivars; neither compares an existing list with pack and shipping evidence.

- Selected: compact answer inside the saved list. One control opens it, the visitor confirms eligible destination, and a headline plus expandable store rows gives the answer, missing varieties, actual packet choices and source links. Mobile and desktop use the same single-column disclosure, avoiding another wide price table.
- Rejected: a dedicated planner with checkout buttons and split-store suggestions. It would compete with the list, require extra shipping scope, and make incomplete coverage look actionable. Keep the same browser, document order, HTML and existing JS. No Python, Java, Rust, network request, dependency, service or data acquisition changes are warranted.

## Price and shipping evidence

Public retailer sources checked December 3 UTC. Estimate standard shipping to the contiguous United States and D.C. only for standard-count or explicitly labeled packets of the eight common vegetable crops named in the UI. Exclude weight-based, bulk, specialty packages and unknown policy conditions rather than estimating. Carrier, stock quantities, tax, discounts, account terms and final charges must be confirmed at checkout. Minimum dollar thresholds below concern shipping only unless explicitly stated otherwise.

| Retailer | Published basis | Source |
| --- | --- | --- |
| Baker Creek | Free standard domestic shipping; no order minimum. The promotional free-packet threshold is not a shipping threshold. | [FAQ](https://www.rareseeds.com/pages/faq) |
| Burpee | Standard seed-packet shipping is $3.95; product and regional exceptions are outside modeled scope. | [Shipping information](https://www.burpee.com/pages/shipping-information) |
| Johnny's | Domestic standard charge by subtotal: $8.50 through $30; $12.50 through $50; $15 through $100; $19 through $150; $23.50 through $200; free above $200. Bulky and special-account exceptions excluded. | [U.S. shipping](https://www.johnnyseeds.com/customer-support/shipping/shipping-usa.html) |
| MIgardener | Packet-only orders $19.99 or more ship free; below threshold there is no reliably published dollar charge, so show but do not rank. | [Shipping questions](https://migardener.com/pages/shipping-questions), [packet-only terms](https://migardener.com/pages/free-shipping-offer-seeds-only) |
| Pinetree | $4.95 under $30; $7.95 under $70; $10.95 under $100; $13.95 under $150; free from $150. Alaska/Hawaii extra-charge terms are excluded. | [Shipping info](https://www.superseeds.com/pages/shipping-info) |

Policy estimates expire after 35 days without rechecking. Existing weekly retailer feed governs dates, failed stores, holds, and stock; no missing evidence is treated as available. Do not mutate saved quantities or selections. Saved packet keys must remain confirmed; alternatives at a different store match known count and organic/hybrid flags. If no packet is selected, use the least expensive eligible packet at each retailer without claiming equal seed counts or padding the cart toward free shipping. Rank only complete eligible comparisons, and show incomplete stores separately with reasons. Never claim mathematical optimality beyond those baskets.

## Acceptance

Test exact tier boundaries, one-store gaps, unverified shipping, policy expiry, unsupported crops, ordered removal, quantity updates, preservations of the existing list/search/guide handoff, and unavailable or held packets. Inspect phone/desktop rendering and actual complete/partial states; no purchase or provider calls in browser QA. Verify after deploy with live public feed and test selections in a fresh browser, without checkout. Outcomes NOT MEASURED. Record exact-head CI, independent review, and owner merge approval separately.
