const {
  WIND_THRESHOLDS,
  mergeNwsForecast,
  normalizeMdotApproachEvents,
  parseOfficialConditions,
  selectWindObservation,
} = require("../lib/mackinac");

const URLS = Object.freeze({
  official: "https://www.mackinacbridge.org/wp-json/wp/v2/pages/1439",
  officialPage: "https://www.mackinacbridge.org/fares-traffic/conditions/",
  mackinawCityWind: "https://www.ndbc.noaa.gov/data/realtime2/MACM4.txt",
  straitsWind: "https://www.ndbc.noaa.gov/data/realtime2/45175.txt",
  nwsHourly: "https://api.weather.gov/gridpoints/APX/55,96/forecast/hourly",
  nwsGrid: "https://api.weather.gov/gridpoints/APX/55,96",
  mdotIncidents: "https://mdotjboss.state.mi.us/MiDrive/incidents/AllForMap/",
  mdotConstruction: "https://mdotjboss.state.mi.us/MiDrive/construction/AllForMap/",
});

const USER_AGENT =
  "MackinacBridgeLive/1.0 (+https://chrisizworski.com/mackinac-bridge-live/)";

async function fetchSource(url, type, timeoutMs = 8_000, signal) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const response = await fetch(url, {
    headers: {
      accept: type === "json" ? "application/geo+json, application/json" : type === "html" ? "text/html" : "text/plain",
      "user-agent": USER_AGENT,
    },
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok) throw new Error(`Source returned ${response.status}`);
  return type === "json" ? response.json() : response.text();
}

// Official status. Never inferred from wind, banners, navigation or a different provider.
//
// Dec 7 2026, primary source: the 5-minute cron (lib/mackinac-watch.js) reads the Authority with a 25 s
// budget and records every completed attempt, failures included (lib/mackinac-official-checks.js). This
// endpoint reads that record first. The status is "verified" only when the newest attempt succeeded with
// a valid report and started within the freshness window (6 minutes, tied to the 5-minute cadence).
// Otherwise it is "unconfirmed", and the newest successful report under 30 minutes old is returned for
// reference only, with the time it was read.
//
// The endpoint also makes its own direct read (REST first, HTML hedged after HEDGE_MS, READ_MS each, 8 s
// worst case inside the 10 s function limit). A successful direct read is newer evidence and can restore
// verification. It is stopped as soon as the record already verifies. A direct read that times out is
// not recorded: it ran on a shorter budget than the scheduled check and adds no evidence.
const checks = require("../lib/mackinac-official-checks");
const HEDGE_MS = 2_500;
const READ_MS = 5_500; // hedge 2.5 s + 5.5 s = 8 s worst case, inside the 10 s function limit
const STORE_READ_MS = 1_500;
let lastDirect = null; // this instance's last successful direct read: reference only, never verification

const usableStatus = checks.usableReport;

async function readRest(signal) {
  const status = parseOfficialConditions(await fetchSource(URLS.official, "json", READ_MS, signal));
  if (!usableStatus(status)) throw new Error("REST report not usable");
  return {...status, retrieval:"authority-rest"};
}

async function readHtml(signal) {
  const html = await fetchSource(URLS.officialPage, "html", READ_MS, signal);
  // Scope to the actual report, not repeated status badges in the page header.
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || "";
  const report = main.match(/<h3\b[^>]*class=["'][^"']*\bstatus\b[^"']*["'][^>]*>[\s\S]*?<div\b[^>]*class=["'][^"']*\bcondition-description\b[^"']*["'][^>]*>[\s\S]*?<\/div>/i)?.[0] || "";
  const status = parseOfficialConditions(report);
  if (!usableStatus(status)) throw new Error("HTML report not usable");
  return {...status, retrieval:"authority-html"};
}

async function readScheduledChecks(nowMs) {
  const { stateReady, stateCommand } = require("../lib/tool-state");
  if (!stateReady()) throw new Error("state store not configured");
  return checks.readChecks(cmd => stateCommand(cmd, { timeoutMs: STORE_READ_MS }), nowMs);
}

async function fetchOfficialConditions({rest = readRest, html = readHtml, scheduled = readScheduledChecks, hedgeMs = HEDGE_MS, nowMs = Date.now} = {}) {
  const startedMs = nowMs();
  const controller = new AbortController();
  let startHtml;
  const htmlGate = new Promise(resolve => { startHtml = resolve; });
  const timer = setTimeout(startHtml, hedgeMs);
  const restRead = rest(controller.signal).catch(err => { startHtml(); throw err; });
  // If REST wins before the hedge, or the record already verifies, the HTML read never starts.
  const htmlRead = htmlGate.then(() => controller.signal.aborted ? Promise.reject(new Error("skipped")) : html(controller.signal));
  let directDone = null;
  const directRead = Promise.any([restRead, htmlRead]).then(
    status => {
      lastDirect = { status, readMs: startedMs };
      return (directDone = { status, startedMs });
    },
    () => (directDone = false),
  );
  const emptyReport = parseOfficialConditions("");
  try {
    // null means "store unavailable": no evidence, never "nothing failed".
    const stored = await Promise.resolve().then(() => scheduled(startedMs)).catch(() => null);
    // The record verifies on its own: answer now and stop the direct read, unless it already succeeded
    // (a direct read started with this request is newer than any completed scheduled attempt).
    const early = checks.decideOfficial({ checks: stored, direct: directDone || null, memory: lastDirect, nowMs: nowMs(), emptyReport });
    if (early.verification.state === "verified") {
      controller.abort();
      return early;
    }
    await directRead;
    const direct = directDone || null;
    return checks.decideOfficial({ checks: stored, direct, memory: lastDirect, nowMs: nowMs(), emptyReport });
  } finally {
    clearTimeout(timer);
    // Settle the losing or skipped reads quietly.
    restRead.catch(() => {}); htmlRead.catch(() => {});
  }
}
fetchOfficialConditions._resetLastGood = () => { lastDirect = null; };

// Edge cache. Unconfirmed: 15 s. Verified: at most 60 s and never past the check's own window. A
// failure recorded while a verified copy is cached can stay hidden for that long; the page re-checks
// the check time itself, so this bounds staleness, it does not extend verification.
function cacheControlFor(official, nowMs) {
  if (official?.verification?.state !== "verified") return "public, s-maxage=15, stale-while-revalidate=15";
  const left = Math.floor((Date.parse(official.verification.fresh_until) - nowMs) / 1000);
  if (!(left > 0)) return "public, s-maxage=0, must-revalidate";
  return `public, s-maxage=${Math.min(60, left)}, stale-while-revalidate=${Math.min(30, left)}`;
}
function sourceState(result, name, url) {
  return {
    name,
    url,
    available: result.status === "fulfilled",
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=240");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const [
    officialResult,
    mackinawResult,
    straitsResult,
    hourlyResult,
    gridResult,
    incidentsResult,
    constructionResult,
  ] =
    await Promise.allSettled([
      fetchOfficialConditions(),
      fetchSource(URLS.mackinawCityWind, "text"),
      fetchSource(URLS.straitsWind, "text"),
      fetchSource(URLS.nwsHourly, "json"),
      fetchSource(URLS.nwsGrid, "json"),
      fetchSource(URLS.mdotIncidents, "json"),
      fetchSource(URLS.mdotConstruction, "json"),
    ]);

  const official =
    officialResult.status === "fulfilled"
      ? officialResult.value
      : {...parseOfficialConditions(""),retrieval:"unavailable",verification:{state:"unconfirmed",reason:"no-recent-check",last_attempt_at:null,last_attempt_ok:null}};
  // An unconfirmed answer must not be served from the edge for minutes; retry soon. A verified one is
  // never cached past its own freshness window. The page re-checks checked_at itself, so a stale edge
  // copy can only ever end verification, never renew it.
  res.setHeader("Cache-Control", cacheControlFor(official, Date.now()));

  const stations = [
    {
      id: "MACM4",
      name: "Mackinaw City",
      latitude: 45.777,
      longitude: -84.721,
      text: mackinawResult.status === "fulfilled" ? mackinawResult.value : null,
    },
    {
      id: "45175",
      name: "Mackinac Straits West",
      latitude: 45.825,
      longitude: -84.772,
      text: straitsResult.status === "fulfilled" ? straitsResult.value : null,
    },
  ];
  const currentWind = selectWindObservation(stations);
  const forecast =
    hourlyResult.status === "fulfilled"
      ? mergeNwsForecast(
          hourlyResult.value,
          gridResult.status === "fulfilled" ? gridResult.value : {},
          36,
        )
      : [];
  const approachEvents = normalizeMdotApproachEvents(
    incidentsResult.status === "fulfilled" ? incidentsResult.value : [],
    constructionResult.status === "fulfilled" ? constructionResult.value : [],
  );

  const sources = {
    official_status: {
      name:"Mackinac Bridge Authority",url:URLS.officialPage,
      available:official.available,retrieval:official.retrieval,
      verification:official.verification?.state || "unconfirmed",
    },
    current_wind: {
      name: "NOAA National Data Buoy Center",
      url: "https://www.ndbc.noaa.gov/station_page.php?station=macm4",
      available: Boolean(currentWind),
    },
    hourly_forecast: sourceState(
      hourlyResult,
      "National Weather Service",
      "https://forecast.weather.gov/MapClick.php?lat=45.779&lon=-84.726",
    ),
    approach_traffic: {
      name: "Michigan Department of Transportation Mi Drive",
      url: "https://mdotjboss.state.mi.us/MiDrive/",
      available:
        incidentsResult.status === "fulfilled" ||
        constructionResult.status === "fulfilled",
      complete:
        incidentsResult.status === "fulfilled" &&
        constructionResult.status === "fulfilled",
    },
  };

  return res.status(200).json({
    fetched_at: new Date().toISOString(),
    degraded: official.verification?.state !== "verified" || !currentWind || forecast.length === 0,
    official,
    current_wind: currentWind,
    forecast: {
      location: "Mackinaw City south approach",
      generated_at:
        hourlyResult.status === "fulfilled"
          ? hourlyResult.value?.properties?.generatedAt || null
          : null,
      hours: forecast,
      note: "Forecast winds are for the Mackinaw City approach. The Bridge Authority uses its own bridge-mounted gauges.",
    },
    approach_traffic: {
      available: sources.approach_traffic.available,
      complete: sources.approach_traffic.complete,
      radius_miles: 25,
      events: approachEvents,
      note:
        "Mi Drive incidents and construction within 25 miles of the bridge. This is approach-road information, not a bridge wait-time feed.",
      source_name: sources.approach_traffic.name,
      source_url: sources.approach_traffic.url,
    },
    cameras: [
      {
        id: "north",
        label: "Mackinaw City looking north",
        image_url: "/api/mackinac-media?asset=camera&direction=north",
      },
      {
        id: "south",
        label: "St. Ignace looking south",
        image_url: "/api/mackinac-media?asset=camera&direction=south",
      },
    ],
    thresholds: WIND_THRESHOLDS,
    sources,
  });
};

module.exports.fetchOfficialConditions = fetchOfficialConditions;
module.exports.cacheControlFor = cacheControlFor;
