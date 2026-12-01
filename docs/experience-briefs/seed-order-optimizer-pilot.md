# Seed order optimizer: bounded research pilot
This branch is isolated from the open shopping list PR #2095. No production change, no second open PR for Seed Finder. Once the shopping list is independently reviewed and deployed, reconcile the pilot against that exact release.

## Decision
Compare (1) lowest seed-only cost across participating stores, (2) cheapest complete single-store basket, (3) cheapest complete basket using at most two stores, and (4) cheapest estimated total among those one/two-store baskets for which the visitor supplied flat shipping assumptions. Unknown shipping is never zero; results are not checkout quotes. Tax, discounts, regional restrictions, minimum orders and shipping thresholds are unmodeled. No automatic purchase or substitution.

## Evidence contract
Each line is the same crop and variety, selected pack quantity, and exact selected offer. Alternative packs require an equal explicit seed count and matching declared traits; unknown count remains bound to the exact offer. The caller must supply only the same crop and variety and derive freshness from verified source observations. A named match is not proof of genetic equivalence. Availability is the reported source state, not a guarantee. An incomplete basket cannot claim a complete cost. Ordered lines excluded.

## Next gate
1. Review the selected-offer identity and source timestamp contract in #2095. Establish independent data integrity review.
2. Adapt actual harvested offer records to this contract, including unknown traits, explicit observed freshness and failed providers. Test with real fixture captures across several stores.
3. Research official shipping policies before adding anything other than explicit visitor assumptions; policies must include geography, exclusions, thresholds and checked date. No scraping checkout or account data.
4. Preview plan before applying; preserve visitor choices, show differences and require explicit acceptance. No account, extra API, service worker or scheduled deployment.
5. Exhaustive fixture oracle, browser and mobile verification, independent review, full CI and owner merge approval. No business outcome measured.

The pure prototype ran seven assertion checks in an isolated JavaScript execution, using synthetic fixtures only. Repository test suite and browser integration NOT VERIFIED. No production route or UI.
