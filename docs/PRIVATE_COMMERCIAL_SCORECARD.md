# Private commercial scorecard

Establish [decision value](DECISION_VALUE.md) before recommending an investment. Compare the visitor’s actual outcome with the best existing alternative and keep it separate from demand and measured earnings.

For authorized Search Console, GA4 and AdSense work, follow [the private archive instructions](../AGENTS.md#private-growth-data-for-agents). Agent access to the site totals is separate from the optional dashboard features documented below. Keep all real measurements private.

For a new tool or substantial redesign, carry the decision and source limitations into the private spec in the [tool design workflow](TOOL_DESIGN_WORKFLOW.md). Use only supported revenue dimensions. Keep private measurements out of public handoffs.

Pilot scope: shipping registry canonical owners, plus the White Christmas hub and forecast. Report each page independently. Compare finalized consecutive equal-length search windows; missing or truncated rows are not zero. GA4 page sessions are not unique visitors across pages. Report returning-user counts only when measured, rates only with an adequate denominator. Distinguish tool handoff event counts from unique sessions and exclude official-source links from owned-tool engagement. Report revenue only from AdSense page attribution, with site totals kept separate. Operational acceptance is independently sourced from Sentinel, not inferred from analytics status. Missing, stale, mismatched or unavailable evidence is explicit. No causal uplift claims.

## Native GA4 enrichment

The existing private GA4 collector makes three additional bounded aggregate reports, concurrently with page collection, using its existing read-only token and matched report dates. Active users and returning active users are calculated separately by exact pilot pagePath with both approved hostnames filtered together, without summing distinct users across host rows. The handoff report counts existing tool_open events filtered to an explicit shipping-network destination ID allowlist via customEvent:tool_id. The GA4 event-scoped custom dimension must exist and be reportable. Unknown registrations, errors, sampling, thresholding, truncated or malformed reports leave their metrics unavailable; no missing row becomes zero. Counts describe tracked events, not unique visitors or all tool navigation. The existing private report/storage/auth path is unchanged. No new credentials, schedule, provider, function or public analytics. Verify the optional dashboard metrics separately before using them. Source contract: https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema and https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/ResponseMetaData.

## Visual Discovery
Apply [Visual Discovery](VISUAL_DISCOVERY.md) to prioritize approved indexable tools by private search opportunity, season, page revenue where available and current image quality. Preserve the existing authorized data path and privacy contract. Measure Web CTR, Image Search and Discover separately using finalized matched windows; missing metrics are NOT MEASURED, not zero. No claim of uplift or additional data service.
