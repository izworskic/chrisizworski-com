# Native Google Search Console analytics

This subsystem replaces the paid GSC Wizard dependency for first-party Search Console performance analysis.

## What it does

- Reads `sc-domain:chrisizworski.com` through the Google Search Console Search Analytics API.
- Uses finalized data with a two-day lag by default for certified comparisons.
- Independently collects a rolling seven-day awareness report including today using Google dataState=all. Missing rows are unavailable, not zero. Google's first_incomplete_date is used when present; otherwise completeness remains unconfirmed. Page rows are capped at 140 per date (980 total), non-exhaustive, with independent daily requests so older observations cannot crowd out newer dates. One property request and seven date-scoped page requests run concurrently with eight-second timeouts; per-date page coverage is explicit. The stored awareness payload drops page rows above 512 KB. This report is not used for certified comparisons.
- Compares current 28 days, previous 28 days, same period one year ago, current 7 days, and previous 7 days.
- Retrieves page and query rows with Search Console pagination.
- Classifies pages as `BREAKOUT`, `EMERGING`, `STABLE`, `DECAYING`, `SEASONAL`, or `NEW_UNPROVEN`.
- Builds site-specific CTR benchmarks by ranking bucket and estimates recoverable clicks.
- Aggregates pages into tool families.
- Stores full reports privately in private Postgres tool state in the existing free Supabase project for 400 days.
- Emits a compact `gsc_analytics_summary` object to Vercel runtime logs so portfolio analysis can be inspected without publishing raw query data.
- Runs daily from `.github/workflows/gsc-analytics.yml` using short-lived GitHub OIDC authentication, so no GitHub secret is required to trigger the protected collector.

## Security

Raw Search Console data is never written to the public repository or a public endpoint. `/api/gsc-analytics?view=report` and `view=collect` and `view=preliminary` require either the existing `CRON_SECRET` bearer token or a verified short-lived GitHub OIDC token from the exact GSC analytics workflow on the repository's `main` branch. The health view exposes only readiness booleans.

The Google credential must be stored as a Vercel secret, never committed.

## One-time Google setup

1. Enable the Google Search Console API in a Google Cloud project.
2. Create a service account and a JSON key.
3. In Google Search Console, add the service-account email as a user on `sc-domain:chrisizworski.com` with read access.
4. Add the JSON key to Vercel as a sensitive environment variable named `GSC_SERVICE_ACCOUNT_JSON` for Production and Preview.

Alternatively set both `GSC_CLIENT_EMAIL` and `GSC_PRIVATE_KEY` as sensitive environment variables.

## Existing Vercel configuration

The deployment uses:

- `GSC_SITE_URL=sc-domain:chrisizworski.com`
- `GSC_FINAL_LAG_DAYS=2`
- `GSC_MAX_PAGE_ROWS=10000`
- `GSC_MAX_QUERY_ROWS=10000`
- existing `UPSTASH_REDIS_REST_URL`
- existing `UPSTASH_REDIS_REST_TOKEN`
- existing `CRON_SECRET`

## Endpoints

- `GET /api/gsc-analytics?view=health` — readiness only.
- `GET /api/gsc-analytics?view=collect` — protected collection run.
- `GET /api/gsc-analytics?view=report` — protected latest full report, including preliminary observations from the existing daily collection.
- `GET /api/gsc-analytics?view=preliminary` — protected on-demand awareness report, no persistence.

The owner-authenticated Growth Command Center includes an on-demand recent-observations section. For agent reporting follow [the private archive instructions](../AGENTS.md#private-growth-data-for-agents) and separate provisional observations from mature comparisons. Priority-page rows are non-exhaustive; missing rows do not establish zero traffic.

## Local/manual run

```bash
node scripts/gsc-report.mjs
```

Use `--no-persist` to calculate without writing to Redis.

## Tests

```bash
node --test tests/gsc-analytics.test.js
```

The repository-wide `npm test` command also includes this test automatically because it runs `tests/*.test.js`.

## Scheduling

`.github/workflows/gsc-analytics.yml` runs once daily at `11:37 UTC` and can also be started with `workflow_dispatch`. The workflow requests a GitHub OIDC token whose audience is the GSC analytics endpoint. The endpoint verifies the token signature plus repository ID, owner ID, `main` ref, exact workflow ref, hosted-runner claim, event type, expiration, and audience before collection.

This avoids modifying the large root `vercel.json` and avoids storing the Vercel cron secret in GitHub.
