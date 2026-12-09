"use strict";

// G-034: fixed five-page cohort. Private, additive measurement only.
// AdSense PAGE_URL is a complete URL and may include query parameters.
const paths = Object.freeze([
  "/soo-locks/", "/great-lakes-freighter-tracking/", "/welland-canal/",
  "/michigan-snow-totals/", "/heirloom-tomatoes-michigan/"
]);
const metrics = Object.freeze(["ESTIMATED_EARNINGS", "PAGE_VIEWS", "AD_REQUESTS", "MATCHED_AD_REQUESTS", "IMPRESSIONS"]);
const fields = ["earnings", "pageviews", "requests", "matchedRequests", "impressions"];
const integer = n => Number.isSafeInteger(n) && n >= 0;
const valid = n => typeof n === "number" && Number.isFinite(n) && n >= 0;
const count = v => typeof v === "string" && /^\d+$/.test(v) && integer(Number(v)) ? Number(v) : null;
const amount = v => typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v) && valid(Number(v)) ? Number(v) : null;
const unavailable = reason => ({ state: "not-measured", reason });
function canonicalPath(raw) {
  try {
    const u = new URL(raw);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || u.port ||
        !["chrisizworski.com", "www.chrisizworski.com"].includes(u.hostname)) return null;
    const p = u.pathname.endsWith("/") ? u.pathname : u.pathname + "/";
    return paths.includes(p) ? p : null;
  } catch { return null; }
}
function validRow(row) {
  return row && valid(row.earnings) && fields.slice(1).every(k => integer(row[k])) &&
    row.matchedRequests <= row.requests;
}
function sum(a, b) {
  return Object.fromEntries(fields.map(k => [k, a[k] + b[k]]));
}
function readPeriod(report) {
  const data = report?.data;
  const rows = data?.rows;
  const matched = count(String(data?.totalMatchedRows ?? ""));
  // The Page URL breakdown omits low-volume pages and has no All row. A truncated or warned
  // response cannot establish even the returned cohort as complete.
  if (!Array.isArray(rows) || matched === null || matched !== rows.length ||
      (data.warnings || []).length || typeof report.index !== "function") return unavailable("incomplete-page-report");
  const indices = ["PAGE_URL", ...metrics].map(k => report.index(k));
  if (!indices.every(i => Number.isSafeInteger(i) && i >= 0) || new Set(indices).size !== indices.length)
    return unavailable("invalid-report-headers");
  const by = new Map(), seen = new Set(), invalid = new Set();
  for (const row of rows) {
    const raw = row?.cells?.[indices[0]]?.value;
    const path = canonicalPath(raw);
    if (!path) continue;
    const values = indices.slice(1).map((i, j) => (j === 0 ? amount : count)(row.cells?.[i]?.value));
    const next = Object.fromEntries(fields.map((k, j) => [k, values[j]]));
    if (seen.has(raw) || !validRow(next)) { invalid.add(path); continue; }
    seen.add(raw);
    const merged = by.has(path) ? sum(by.get(path), next) : next;
    if (!validRow(merged)) { invalid.add(path); continue; }
    by.set(path, merged);
  }
  return { state: "complete-report", rows: paths.map(path => ({
    path, ...(invalid.has(path) ? unavailable("invalid-or-duplicate-page-row") :
      by.has(path) ? { state: "measured", counts: by.get(path) } : unavailable("page-not-attributed"))
  })) };
}
const iso = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(Date.parse(s)).toISOString().slice(0, 10) === s;
function withinPageUrlWindow(window, now = new Date()) {
  if (!iso(window?.startDate) || !iso(window?.endDate)) return false;
  const start = Date.parse(window.startDate + "T00:00:00Z");
  const end = Date.parse(window.endDate + "T00:00:00Z");
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const earliest = today - 30 * 86400000;
  return end >= start && (end - start) / 86400000 + 1 === 28 && start >= earliest && end < today;
}
async function collectRecoveryYield({window, now = new Date(), request}) {
  if (!withinPageUrlWindow(window, now))
    return {window, ...unavailable("current-window-outside-finalized-28-days-or-last-30-days")};
  try {
    return {window, ...readPeriod(await request({window, dimensions:["PAGE_URL"], metrics:[...metrics], limit:10000}))};
  } catch { return {window, ...unavailable("page-yield-report-unavailable")}; }
}
const ratio = (n, d, scale = 1) => d > 0 && Number.isFinite(n / d * scale) ? n / d * scale : null;
function figures(row) {
  if (!validRow(row)) return unavailable("invalid-or-missing-counts");
  return {state:"measured", ...Object.fromEntries(fields.map(k => [k,row[k]])),
    coverage:ratio(row.matchedRequests,row.requests),
    requestRpm:ratio(row.earnings,row.requests,1000),
    pageRpm:ratio(row.earnings,row.pageviews,1000),
    requestsPerPageview:ratio(row.requests,row.pageviews),
    impressionsPer1000Pageviews:ratio(row.impressions,row.pageviews,1000)};
}
function buildRecoverySummary(snapshot, now = new Date()) {
  const w = snapshot?.window || {};
  const current = {startDate:w.start,endDate:w.end};
  const report = snapshot?.sources?.adsense?.recoveryYield;
  const age = (now.getTime() - Date.parse(snapshot?.generatedAt)) / 3600000;
  const ready = Number.isFinite(age) && age >= 0 && age <= 36 &&
    withinPageUrlWindow(current, now) && snapshot?.status?.adsense?.state === "ok" &&
    report?.window?.startDate === current.startDate && report?.window?.endDate === current.endDate &&
    report?.state === "complete-report";
  function read(path) {
    if (!ready) return unavailable("fresh-complete-current-page-report-required");
    const matches = Array.isArray(report.rows) ? report.rows.filter(r => r?.path === path) : [];
    return matches.length === 1 && matches[0].state === "measured"
      ? figures(matches[0].counts) : unavailable("page-not-attributed-or-invalid");
  }
  return {version:1, private:true, window:current,
    rows:paths.map(path => ({path,current:read(path)})),
    comparison:unavailable("historical-page-url-breakdown-is-not-assumed-available"),
    caveat:"Current attributed AdSense page rows only. The Page URL breakdown covers popular pages in the last 30 days, requires a minimum impression threshold and has no All row. Missing pages are not zero; no page-level trend or causal uplift is claimed."};
}
module.exports = {paths, metrics, readPeriod, withinPageUrlWindow, collectRecoveryYield, buildRecoverySummary};
