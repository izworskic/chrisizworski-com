"use strict";

// Fixed scope; no visitor data, upstream calls, public surface or real figures in Git.
const engine = require("../../ops/growth-command-center/engine.js");
const shippingPaths = Object.freeze([
  "/great-lakes-freighter-tracking/", "/soo-locks/", "/duluth-canal-park/", "/welland-canal/",
  "/great-lakes-freighter-winter-layup/", "/great-lakes-gazette/", "/detroit-river-freighters/",
  "/st-lawrence-seaway/", "/thousand-islands-ships/", "/st-clair-river-ships/",
  "/eisenhower-lock/", "/calumet-freighter-watch/", "/cuyahoga-freighter-watch/"
]);
const seasonalPaths = Object.freeze(["/national-tools/white-christmas/", "/national-tools/white-christmas/forecast/"]);
const valid = n => typeof n === "number" && Number.isFinite(n) && n >= 0;
const count = n => Number.isSafeInteger(n) && n >= 0;
const metric = (value, reason) => ({ value, state: value === null ? "not-measured" : "measured", ...(value === null ? { reason } : {}) });
const missing = reason => metric(null, reason);
const exactRow = (source, path) => {
  const matches = Array.isArray(source?.records) ? source.records.filter(r => r?.page === "https://chrisizworski.com" + path) : [];
  return matches.length === 1 ? matches[0] : null;
};
const matchedWindow = (source, w) => source?.reportWindow?.startDate === w.start && source?.reportWindow?.endDate === w.end;
function searchMetrics(row, reason) {
  const clicks = row && count(row.clicks) ? row.clicks : null;
  const impressions = row && count(row.impressions) ? row.impressions : null;
  const consistent = clicks !== null && impressions !== null && clicks <= impressions;
  return {
    clicks: metric(consistent ? clicks : null, reason),
    impressions: metric(consistent ? impressions : null, reason),
    ctrPercent: metric(consistent && impressions > 0 ? 100 * clicks / impressions : null, "missing, invalid or zero denominator"),
    averagePosition: metric(consistent && impressions > 0 && valid(row.position) && row.position > 0 ? row.position : null, reason)
  };
}

function buildCommercialScorecard(snapshot, now = new Date()) {
  const w = snapshot.window || {}, s = snapshot.sources || {}, status = snapshot.status || {};
  const age = (now.getTime() - Date.parse(snapshot.generatedAt)) / 3600000;
  const fresh = Number.isFinite(age) && age >= 0 && age <= 36;
  const complete = engine.days(w.start, w.end) === 28;
  const comparable = complete && engine.comparable(w);
  const ready = name => fresh && complete && status[name]?.state === "ok";
  const gscReady = ready("gsc");
  const gaReady = ready("ga4") && matchedWindow(s.ga4, w) && s.ga4.partialExport === false;
  const adsReady = ready("adsense") && matchedWindow(s.adsense, w) &&
    status.adsense?.pageAttribution === "available" && s.adsense?.sitewide === false && s.adsense?.partialAttribution === false;
  const reason = !fresh ? "stored snapshot stale or undated" : !complete ? "window not finalized 28-day scope" : "source unavailable, row missing, or evidence incomplete";
  const rows = [...shippingPaths, ...seasonalPaths].map(path => {
    const search = searchMetrics(gscReady ? exactRow(s.gsc, path) : null, reason);
    const previous = searchMetrics(gscReady && comparable ? exactRow(s.previous, path) : null, "prior matching window or row unavailable");
    const ga = gaReady ? exactRow(s.ga4, path) : null;
    const ad = adsReady ? exactRow(s.adsense, path) : null;
    const active = ga && count(ga.activeUsers) ? ga.activeUsers : null;
    const returning = ga && count(ga.returningUsers) && active !== null && ga.returningUsers <= active ? ga.returningUsers : null;
    return {
      path, cluster: shippingPaths.includes(path) ? "shipping" : "white-christmas",
      search, previousSearch: previous,
      clickChange: metric(search.clicks.value !== null && previous.clicks.value !== null ? search.clicks.value - previous.clicks.value : null, "comparable search rows required"),
      impressionChange: metric(search.impressions.value !== null && previous.impressions.value !== null ? search.impressions.value - previous.impressions.value : null, "comparable search rows required"),
      views: metric(ga && count(ga.views) ? ga.views : null, reason),
      sessions: metric(ga && count(ga.sessions) ? ga.sessions : null, reason),
      activeUsers: metric(active, "return metrics not collected or unavailable"),
      returningUsers: metric(returning, "return metrics not collected or unavailable"),
      returningSharePercent: metric(returning !== null && active >= 200 ? 100 * returning / active : null, "return metrics unavailable or fewer than 200 active users"),
      ownedToolHandoffs: metric(ga && s.ga4.commercialMetrics?.scope === "shipping-owned-destination-ids-v1" && matchedWindow(s.ga4.commercialMetrics, w) && s.ga4.commercialMetrics.status?.handoffs?.state === "ok" && count(ga.ownedToolHandoffs) ? ga.ownedToolHandoffs : null, "matched, complete covered-destination event report unavailable"),
      adRevenueUsd: metric(ad && valid(ad.earnings) ? ad.earnings : null, "complete matched page revenue attribution unavailable"),
      reliability: missing("independent Sentinel receipt required; analytics collection is not uptime evidence")
    };
  });
  return {
    version: 1, private: true, fresh, comparableSearchWindows: comparable,
    window: { start: w.start || null, end: w.end || null, prevStart: w.prevStart || null, prevEnd: w.prevEnd || null },
    rows,
    caveats: ["Search source is capped; absent rows are not zero.", "GA4 users and sessions are non-additive across pages.",
      "Handoffs count tool_open events for fixed shipping-network destination IDs, not unique visitors or all navigation. Missing rows are not zero.", "Returning users use GA4 reporting identity; consent and blockers can undercount.", "Reliability requires independent evidence.", "No causal uplift claim."]
  };
}
module.exports = { buildCommercialScorecard, shippingPaths, seasonalPaths };
