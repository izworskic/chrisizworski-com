// Only used by the production collector after verifyEarningsToken. Project fixed
// provider columns and known public paths. Never forward raw URLs or diagnostics.
import recovery from "./adsense-recovery.js";
import commercial from "./commercial-scorecard.js";
import edition from "../../public/assets/home-edition.js";

const paths = new Set([...recovery.paths, ...commercial.shippingPaths, ...commercial.seasonalPaths,
  ...Object.values(edition.slugs).map(slug => "/" + slug + "/"),
  "/michigan-cross-country-skiing/", "/snowmobile/", "/lake-effect-snow/", "/full-moon/",
  "/national-tools/rocket-launch-live/", "/saginaw-river-ship-watch/", "/isle-royale-map/",
  "/isle-royale-ferry/", "/living-garden/", "/green-bay-freighter-watch/", "/milwaukee-freighter-watch/"]);
const SITE = "chrisizworski.com";
// Projection boundaries, not an assertion of delivery or account configuration.
// Channel names identify directory prefixes. They can overlap the domain row.
const prefixes = ["/", "/soo-locks/", "/isle-royale-map/", "/national-tools/white-christmas/",
  "/great-lakes-freighter-tracking/", "/welland-canal/", "/heirloom-tomatoes-michigan/",
  "/michigan-snow-totals/", "/duluth-canal-park/"];
const channelKeys = new Map(prefixes.map(p => [SITE + p.slice(0,-1), p]));
const methods = new Map([["Auto ads","auto"],["Ad unit","unit"],["Ad units","unit"],
  ["Manual","manual"],["Global settings","global"],["Other","other"]]);
const active = ["ACTIVE_VIEW_MEASURABILITY", "ACTIVE_VIEW_VIEWABILITY", "ACTIVE_VIEW_TIME"];
const money = ["ESTIMATED_EARNINGS", "IMPRESSIONS"];
const definitions = {
  visibility: ["OWNED_SITE_DOMAIN_NAME", ["IMPRESSIONS", ...active]],
  coverage: ["OWNED_SITE_DOMAIN_NAME", ["AD_REQUESTS", "MATCHED_AD_REQUESTS"]],
  formats: ["AD_FORMAT_CODE", [...money, ...active]],
  devices: ["PLATFORM_TYPE_CODE", [...money, "PAGE_VIEWS", ...active]],
  pages: ["PAGE_URL", [...money, "PAGE_VIEWS", ...active]]
};
const ensure = (ok, code = "archive-schema") => { if (!ok) throw new Error(code); };
// Keep only closed categories. No upstream messages, raw URLs, IDs or cells.
const reason = err => {
  switch (err?.message) {
    case "archive-date": return "window_mismatch";
    case "archive-warning": return "provider_warning";
    case "archive-count": return "row_count";
    case "archive-schema": return "invalid_response";
    case "adsense-400": return "request_rejected";
    case "adsense-401":
    case "adsense-403": return "permission";
    case "adsense-429": return "rate_limit";
    default: return "unavailable";
  }
};
const parts = date => date.split("-").map(Number);
function keyFor(kind, raw) {
  ensure(typeof raw === "string" && raw.length > 0);
  if (kind === "pages") {
    // Exact canonical cohort. Never forward parameters, credentials, aliases or other hosts.
    if (!raw.startsWith("https://" + SITE + "/")) return null;
    const path = raw.slice(("https://" + SITE).length);
    return paths.has(path) ? path : null;
  }
  if (kind === "formats") ensure(/^[A-Z][A-Z0-9_]{0,39}$/.test(raw));
  else if (kind === "devices") ensure(/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(raw));
  else ensure(raw === SITE);
  return raw;
}

function project(data, kind, dimensions, metrics, window, limit) {
  const names = [...dimensions, ...metrics];
  ensure(data.headers.length === names.length && data.headers.every((h,i) =>
    h.name === names[i] && (h.name !== "ESTIMATED_EARNINGS" || h.currencyCode === "USD")));
  for (const k of ["startDate","endDate"]) {
    const [year,month,day] = parts(window[k]);
    ensure(data[k]?.year === year && data[k].month === month && data[k].day === day, "archive-date");
  }
  ensure(data.warnings == null || (Array.isArray(data.warnings) && !data.warnings.length), "archive-warning");
  if (data.rows == null && String(data.totalMatchedRows) === "0") return {status:"empty"};
  // An otherwise valid page response can omit both row fields. Record the
  // absence of evidence, never a zero or a complete cohort. A missing count
  // with ANY rows still fails the strict completeness check below.
  if (kind === "pages" && data.totalMatchedRows === undefined &&
      (data.rows === undefined || (Array.isArray(data.rows) && !data.rows.length)))
    return {status:"empty"};
  ensure(Array.isArray(data.rows) && data.rows.length <= limit &&
    String(data.totalMatchedRows) === String(data.rows.length), "archive-count");
  const rows = [], seen = new Set();
  for (const { cells } of data.rows) {
    ensure(Array.isArray(cells) && cells.length === names.length);
    const row = {};
    if (dimensions[0] === "URL_CHANNEL_NAME") {
      row.key = channelKeys.get(cells[0].value);
      if (!row.key) continue;
      if (kind === "channelSegments") {
        row.format = keyFor("formats",cells[1].value);
        row.device = keyFor("devices",cells[2].value);
        if (!["ON_PAGE","ANCHOR","INTERSTITIAL","SIDE_RAIL","IN_ARTICLE","IN_FEED","MULTIPLEX"].includes(row.format) ||
            !["Desktop","HighEndMobile","Tablet","ConnectedTV","Other"].includes(row.device)) continue;
        // Never expose placement IDs or arbitrary localized labels.
        row.method = dimensions.length === 4 ? methods.get(cells[3].value) : "all";
        if (!row.method) continue;
      }
    } else {
      row.key = keyFor(kind, cells[0].value);
      if (row.key === null) continue;
    }
    const identity = JSON.stringify(row);
    ensure(!seen.has(identity));
    seen.add(identity);
    for (const [i, name] of metrics.entries()) {
      const v = cells[i+dimensions.length].value;
      const isActive = active.includes(name);
      if (isActive && (v === "" || v == null)) { row[name] = null; continue; }
      ensure(typeof v === "string" && v.length <= 32);
      if (name === "ESTIMATED_EARNINGS") ensure(/^-?\d+(?:\.\d+)?$/.test(v) && Math.abs(Number(v)) <= 1e12);
      else if (isActive) ensure(/^\d+(?:\.\d+)?$/.test(v) && Number(v) <= (name === "ACTIVE_VIEW_TIME" ? Number.MAX_SAFE_INTEGER : 1));
      else ensure(/^\d+$/.test(v) && Number.isSafeInteger(Number(v)));
      row[name] = v;
    }
    if (kind === "coverage") ensure(Number(row.MATCHED_AD_REQUESTS) <= Number(row.AD_REQUESTS));
    rows.push(row);
  }
  if (!rows.length) return { status: "empty" };
  return { status: "reported", rows };
}

async function channelReport(kind, window, request) {
  const split = kind === "channelSegments";
  const dimensions = split ? ["URL_CHANNEL_NAME","AD_FORMAT_CODE","PLATFORM_TYPE_CODE","AD_PLACEMENT_NAME"]
    : ["URL_CHANNEL_NAME"];
  const metrics = split ? [...money,...active] : [...money,"PAGE_VIEWS",...active];
  const limit = split ? 256 : 32;
  // Restrict to the fixed first-party channel names. A provider may reject a
  // filter or metric combination. Independently validate each response and
  // keep any reduced report explicitly distinguishable from Auto ads.
  const attempts = [
    [dimensions, metrics, true],
    [dimensions, metrics, false],
    [dimensions.slice(0,3), split ? [...money,...active.slice(0,2)] : [...money,"PAGE_VIEWS"], true]
  ];
  for (const [i, [dims, fields, channelScope]] of attempts.entries()) {
    try {
      const {data} = await request({dimensions:dims, metrics:fields, limit, window,
        ...(channelScope ? {channelNames:[...channelKeys.keys()]} : {})});
      return project(data, kind, dims, fields, window, limit);
    } catch (error) {
      if (!["adsense-400","archive-warning"].includes(error?.message) || i === attempts.length-1)
        return {status:"unavailable",reason:reason(error)};
    }
  }
}

async function report(kind, window, request, exactCohort = false) {
  const [dimension, metrics] = definitions[kind];
  const limit = kind === "pages" ? 5000 : 64;
  const get = async fields => {
    const {data} = await request({dimensions:[dimension], metrics:fields, limit, window,
      ...(exactCohort && kind === "pages" ? {exactPaths:[...paths]} : {})});
    return project(data, kind, [dimension], fields, window, limit);
  };
  try {
    return await get(metrics);
  } catch (err) {
    // A provider may reject an Active View combination. Never relax the
    // ownership filter, row limits, dates or validation for the reduced report.
    const unavailable = error => kind === "pages"
      ? { status: "unavailable", reason: reason(error) } : { status: "unavailable" };
    // Discard incomplete data entirely. Only a separately validated,
    // narrower URL request can recover the same period.
    const retryCount = error => kind === "pages" && !exactCohort && error?.message === "archive-count";
    if (retryCount(err)) return report(kind, window, request, true);
    if ((err?.message === "adsense-400" || (kind === "pages" && err?.message === "archive-warning")) &&
        metrics.includes("ESTIMATED_EARNINGS")) {
      try { return await get(metrics.filter(m => !active.includes(m))); }
      catch (retry) {
        // Only retry a repeated rejection, once, with the exact canonical
        // URLs instead of a second dimension. Never bypass a warning or
        // retry a quota, permission, transport or validation failure.
        if (retryCount(retry) || (kind === "pages" && !exactCohort && err.message === "adsense-400" &&
            retry?.message === "adsense-400")) return report(kind, window, request, true);
        return unavailable(retry);
      }
    }
    return unavailable(err);
  }
}

export async function advertisingReport(days, now, request, allowPages) {
  ensure(Number.isInteger(days) && days >= 58 && days <= 70);
  const today = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Los_Angeles"}).format(now);
  const before = n => new Date(Date.parse(today + "T00:00:00Z") - n * 86400000).toISOString().slice(0,10);
  const windows = {};
  // Derive both mature periods from the existing bounded archive request.
  // No user-selected filters, arbitrary dates, metrics or URLs.
  await Promise.all([["current28",0], ["prior28",28]].map(async ([label, offset]) => {
    const lag = days - 55 + offset;
    const window = { startDate: before(lag+27), endDate: before(lag) };
    const pairs = await Promise.all([...Object.keys(definitions),"channels","channelSegments"].map(async kind => {
      if (kind === "channels" || kind === "channelSegments")
        return [kind, allowPages ? await channelReport(kind, window, request) : {status:"disabled"}];
      if (kind === "pages" && (!allowPages || lag+27 > 30))
        return [kind, {status:allowPages ? "outside_retention" : "disabled"}];
      return [kind, await report(kind, window, request)];
    }));
    const reports = Object.fromEntries(pairs);
    windows[label] = {...window, reports};
    // Exclude the partial activation day. While new channels are building
    // history, pair them with a separately dated, identical domain window.
    const firstDay = "2026-12-17";
    if (allowPages && label === "current28" && window.startDate < firstDay && firstDay <= window.endDate &&
        reports.channels.status === "reported" && reports.channelSegments.status === "reported") {
      const dates = {startDate:firstDay, endDate:window.endDate};
      const [channels,channelSegments] = await Promise.all(["channels","channelSegments"].map(
        kind => channelReport(kind, dates, request)));
      windows[label].channelSample = {...dates,channels,channelSegments};
    }
    // A mature 28-day request can straddle Google's rolling retention boundary.
    // Never replace or relabel the original. Pair a separate three-week report
    // with same-date site visibility, or leave the comparison unmeasured.
    if (label === "current28" && allowPages && lag+20 < 30 &&
        (reports.pages.status === "outside_retention" ||
         (reports.pages.status === "unavailable" &&
          ["request_rejected","window_mismatch","provider_warning","row_count"].includes(reports.pages.reason)))) {
      const dates = {startDate:before(lag+20), endDate:before(lag)};
      const pages = await report("pages", dates, request);
      const visibility = pages.status === "reported" ? await report("visibility", dates, request) : null;
      windows[label].pageSample = {...dates, pages, visibility};
    }
  }));
  return {schema:1, profile:"advertising-v1", site:SITE, currency:"USD", timezone:"America/Los_Angeles", windows};
}
