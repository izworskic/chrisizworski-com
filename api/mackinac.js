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
  "MackinacBridgeLive/1.0 (+https://chrisizworski.com/mackinac-bridge-live/; contact: izworski@gmail.com)";

async function fetchSource(url, type, timeoutMs = 8_000) {
  const response = await fetch(url, {
    headers: {
      accept: type === "json" ? "application/geo+json, application/json" : type === "html" ? "text/html" : "text/plain",
      "user-agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Source returned ${response.status}`);
  return type === "json" ? response.json() : response.text();
}

// The Authority publishes the same condition block in its public HTML and REST
// response. Retry only if the primary cannot provide a recognized dated status.
// Bound both attempts to eight seconds total, below the browser's 15-second deadline.
// Never infer status from wind, banners, navigation or a different provider.
//
// Dec 7 2026: the Authority's site sometimes answers slowly. The old sequential 4 s + 4 s reads
// both failed during a slow minute and every visitor saw "unavailable". Now the REST read starts
// at once, the HTML read joins after HEDGE_MS (or as soon as REST fails), each gets READ_MS, and
// the first usable report wins. If both fail, a report this instance read in the last
// LAST_GOOD_MS is returned, marked "authority-last-good" with the time it was read, so the page
// can say so. Nothing is ever inferred from wind or another provider.
const HEDGE_MS = 2_500;
const READ_MS = 5_500; // hedge 2.5 s + 5.5 s = 8 s worst case, inside the 10 s function limit
const LAST_GOOD_MS = 15 * 60_000;
const SHARED_LAST_GOOD_MS = 30 * 60_000;
let lastGood = null;

const usableStatus = status => status.available && status.level !== "unknown" &&
  Boolean(status.updated_text) && !/could not be read/i.test(status.message);

async function readRest() {
  const status = parseOfficialConditions(await fetchSource(URLS.official, "json", READ_MS));
  if (!usableStatus(status)) throw new Error("REST report not usable");
  return {...status, retrieval:"authority-rest"};
}

async function readHtml() {
  const html = await fetchSource(URLS.officialPage, "html", READ_MS);
  // Scope to the actual report, not repeated status badges in the page header.
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || "";
  const report = main.match(/<h3\b[^>]*class=["'][^"']*\bstatus\b[^"']*["'][^>]*>[\s\S]*?<div\b[^>]*class=["'][^"']*\bcondition-description\b[^"']*["'][^>]*>[\s\S]*?<\/div>/i)?.[0] || "";
  const status = parseOfficialConditions(report);
  if (!usableStatus(status)) throw new Error("HTML report not usable");
  return {...status, retrieval:"authority-html"};
}

// The 5-minute cron in lib/mackinac-watch.js reads the Authority with a 25 s budget and stores its last
// usable report under this key for 30 minutes. Visitors fall back to it when their own read times out.
const SHARED_LAST_GOOD_KEY = "mackinac:official:last-good";
async function readSharedLastGood() {
  const { stateReady, stateCommand } = require("../lib/tool-state");
  if (!stateReady()) return null;
  const raw = await stateCommand(["GET", SHARED_LAST_GOOD_KEY], { timeoutMs: 1500 });
  if (!raw) return null;
  const saved = JSON.parse(raw);
  const readAt = Date.parse(saved?.readAt);
  if (!saved?.status || !Number.isFinite(readAt) || !usableStatus(saved.status)) return null;
  return { status: saved.status, readAt };
}

async function fetchOfficialConditions({rest = readRest, html = readHtml, shared = readSharedLastGood, hedgeMs = HEDGE_MS, nowMs = Date.now} = {}) {
  let startHtml;
  const htmlGate = new Promise(resolve => { startHtml = resolve; });
  const timer = setTimeout(startHtml, hedgeMs);
  const restRead = rest().catch(err => { startHtml(); throw err; });
  const htmlRead = htmlGate.then(() => html());
  // The cron's stored report is fetched alongside the HTML read so a total failure costs no extra wait.
  const sharedRead = htmlGate.then(() => shared()).catch(() => null);
  try {
    const status = await Promise.any([restRead, htmlRead]);
    lastGood = {status, readAt: nowMs()};
    return status;
  } catch {
    const now = nowMs();
    let held = lastGood && now - lastGood.readAt <= LAST_GOOD_MS ? lastGood : null;
    const fromCron = await sharedRead;
    if (fromCron && now - fromCron.readAt <= SHARED_LAST_GOOD_MS && fromCron.readAt <= now + 60_000 &&
        (!held || fromCron.readAt > held.readAt)) held = fromCron;
    if (held) {
      return {...held.status, retrieval:"authority-last-good", read_at:new Date(held.readAt).toISOString()};
    }
    return {...parseOfficialConditions(""),retrieval:"unavailable"};
  } finally {
    // If REST won before the hedge, the HTML read never starts.
    clearTimeout(timer);
    // Settle the losing read quietly.
    restRead.catch(() => {}); htmlRead.catch(() => {});
  }
}
fetchOfficialConditions._resetLastGood = () => { lastGood = null; };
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
      : {...parseOfficialConditions(""),retrieval:"unavailable"};
  // A failed or last-good read must not be served from the edge for minutes; retry soon.
  if (!official.available || official.retrieval === "authority-last-good") {
    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=15");
  }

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
    degraded: !official.available || !currentWind || forecast.length === 0,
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
