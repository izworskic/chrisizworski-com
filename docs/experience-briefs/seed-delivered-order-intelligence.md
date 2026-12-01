# Delivered Order Intelligence — research acceptance, December 1, 2026

## Implemented
- scripts/seed-finder/delivered-order.mjs: exact merchandise minimum and bounded exhaustive assignment search for delivered, single-store and multi-store plans. Higher-price packets remain eligible for threshold optimization; search-cap results explicitly lack proof of optimality.
- scripts/seed-finder/adapt-harvest-order.mjs: exact saved pack identity, source timestamp and store status, no inferred equivalence or destination eligibility.
- scripts/seed-finder/review-shipping-policy.mjs: changed, failed, incomplete or expired structured policy evidence quarantines the rate. Unchanged observations never advance independent approval timestamps or promote a quarantined policy.

## Evidence
Seven delivered-order test groups and three policy-review test groups passed in isolated JavaScript execution (committed module/test source loaded, node:test/assert replaced with minimal assertion harness). Includes independent exhaustive oracle for 60 deterministic four-line, three-store cases. Not the repository Node test runner or full CI.
Captured Cherokee Purple probe: index blob 53ca48dca7fd2222ddb1b66b66b56b27f55e9852, tomato blob 3fd3f694b05fc699ddcad7b543af9200e289a896; generatedAt 2026-12-01T22:18:08.872Z. 32 reported available pack-size options; selected Baker Creek 25-seed packet $3.50 x 2 = $7.00. Delivered price withheld. Snapshot consistency assumed for this isolated probe only; native URL parser not available in execution sandbox, fixture URL shim used. Real checkout, source revision consistency and browser acceptance NOT VERIFIED.

## Winter weekly review
Proposed Monday morning Detroit time, December through March. Review all 19 official policy sources; capture observed date, old/new values, source URL, applicability, explicit geographic restrictions, minimums, price basis and promotion dates. Compare with approved baseline through assessPolicyReview; preserve failed checks and quarantine material changes. Never auto-approve rates. Independent reviewer confirms source and checkout cases before enabling. Automation creation attempted but account has 5 of 5 scheduled tasks; no recurring task was created. No production scheduler changed.

## Release blockers
All 19 researched policies remain autoApply:false. Approved destination, ordinary packet applicability, minimum, price basis and checkout evidence still needed. Actual harvest adapter not wired to UI. Search budget is a transparent limit, not a guarantee of large-basket optimality. No production deployment, full CI, independent review or browser proof. Shopping List #2095 and hub #2094 both latest observed CI green; no independent review receipts observed. No merge performed.
