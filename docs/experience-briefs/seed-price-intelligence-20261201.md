# Seed Price Intelligence OS — implementation evidence, 2026-12-01

Intake: preserve historical seed prices and help returning gardeners understand changes without introducing a paid database, new API, new cron, or automatic purchase decisions. IMPLEMENT; lead historical-data-intelligence. Extend existing Seed Finder PR #2095; no second tool PR.

## Historical baseline
The complete existing data revision 5f08dc3d88ae62a8a0b1a8b8a9df8409f2f4a51e is pinned by research/seed-price-baseline-2026-12-01. Its index reports 2026-12-01T22:18:08.872Z, 19 successful retailers, 58 crops and 10,054 varieties. Raw published observations, not independently validated prices or checkout quotes. No manufactured earlier records.

## Implemented on PR branch
- Price intelligence: exact store/product URL/packet label proxy for observation identity, separate price, count and stock status. Missing is not sold out; failed read is not a price observation; duplicate identity and significant price changes are review events.
- Proposed weekly publisher pins the previous data commit, builds dated manifest, crop deltas and quality summary, preserves raw snapshots through commit ancestry, and performs a non-force ref update. Main remains a parent for deployment-ignore compatibility. No new schedule; non-main automatic pushes test without full retailer crawling, manual branch runs retain the full read.
- Public feed index carries observation-bound quality holds. Finder excludes held listings, shopping list excludes held offers and rejects inconsistent index/crop dates. Unresolved material holds persist until reviewed; an explicit audited clearance mechanism is still needed. This is conservative and can temporarily reduce coverage.
- Shopping list summarizes price increases/decreases and changes in known count, recalculates selected-pack merchandise subtotals and keeps exact pack choices. A count change needs a new explicit selection. Up to four previous weekly packet observations are fetched only on request from pinned historical commits; gaps are disclosed. Full multi-season history remains accessible through the archive manifest, not a full seasonal chart.
- Six focused engine test groups executed in an isolated JS harness using a simple fixture URL shim; all passed. Shopping unit tests and browser replay committed but not executed in that harness. Full exact-head CI and independent review required. First real weekly history publication and public browser proof not yet available.

## Remaining gates
Release of #2095: exact-head CI, independent review, merge approval, production browser verification and Sentinel integration. No shipping policies enabled and no delivered-order optimizer integration. Optimizer must consume the same quality-filtered, revision-consistent offers and recompute all four strategies when independently approved shipping evidence becomes available. Add auditable hold clearance and multi-season visitor UI before claiming complete price intelligence. No outcome or savings measured.
