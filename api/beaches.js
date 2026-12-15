const catalog = require("../data/beaches.json");
const fallbackBuoys = require("../data/buoy-fallback.json");
const { beachConditions } = require("../lib/shorefeel/beach-network.js");
const gov = require("../lib/gov-weather.cjs");
const { mergeLatestWithStationMetadata, parseLatestObservations } = require("../lib/ndbc");
const {
  chooseNearestStation,
  getSeasonStatus,
  matchAlertToBeach,
  matchNwsAlertsToBeach,
  matchNwsSwimRiskToBeach,
  normalizeBeachGuardAlerts,
  normalizeNwsAlerts,
  parseNwsSurfForecast,
  postedFlagStatus,
  scoreBeach,
} = require("../lib/beach-report");

const USER_AGENT =
  "ChrisIzworskiMichiganBeachReport/1.0 (+https://chrisizworski.com/great-lakes-beaches/)";
const BEACHGUARD_PAGE = "https://mienviro.michigan.gov/nsite/beach/map/results";
const BEACHGUARD_SETTINGS = "https://mienviro.michigan.gov/nsite/api/settings/getWslSettings";
const BEACHGUARD_SEARCH = "https://mienviro.michigan.gov/nsite/ss/explorersites";
const NDBC_LATEST = "https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt";
const NWS_ALERT_AREAS = ["MI", "LM", "LH", "LS", "LE", "LC"];
const NWS_SURF_OFFICES = ["APX", "GRR", "DTX", "MQT", "IWX", "DLH"];
const NWS_FORECAST_ZONES = "https://api.weather.gov/zones/forecast?area=MI&limit=500";
const NWS_BEACH_FORECAST = "https://www.weather.gov/greatlakes/beachhazards";
const DNR_BEACH_SAFETY = "https://www.michigan.gov/dnr/education/safety-info/beach-safety";

async function fetchWithTimeout(url, options = {}, timeout = 15_000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeout) });
}

function cookieHeader(response) {
  const values =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter(Boolean);
  return values.map((value) => value.split(";")[0]).filter(Boolean).join("; ");
}

async function fetchBeachGuardAlerts({ strict = false } = {}) {
  const headers = { Referer: BEACHGUARD_PAGE, "User-Agent": USER_AGENT };
  const settingsResponse = await fetchWithTimeout(BEACHGUARD_SETTINGS, { headers }, strict ? 7000 : 15000);
  if (!settingsResponse.ok) throw new Error("BeachGuard settings returned " + settingsResponse.status);
  const cookie = cookieHeader(settingsResponse);
  await settingsResponse.text();

  const body = {
    insertUpdateList: [
      {
        displayHeight: 900,
        displayWidth: 1440,
        filterValuesJson: [
          { attributeName: "Advisory Type", attributeValue: "Contamination Advisory" },
          { attributeName: "Advisory Type", attributeValue: "Closed" },
          { attributeName: "Accessibility", attributeValue: "Private Owned, Public Access" },
          { attributeName: "Accessibility", attributeValue: "Public Owned, Public Access" },
        ],
        isIncludeUnmappable: "true",
        reportId: null,
        latitudeMax: "48.5",
        latitudeMin: "41.5",
        longitudeMax: "-82.0",
        longitudeMin: "-90.6",
        modeId: "BEACH",
        searchTerm: "",
        responseContentType: "application/json",
        filterString: "",
      },
    ],
  };
  const searchResponse = await fetchWithTimeout(BEACHGUARD_SEARCH, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Referer: BEACHGUARD_PAGE,
      "User-Agent": USER_AGENT,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  }, strict ? 7000 : 15000);
  if (!searchResponse.ok) throw new Error("BeachGuard search returned " + searchResponse.status);
  const payload = await searchResponse.json();
  const alerts = normalizeBeachGuardAlerts(payload);
  if (strict && (!Array.isArray(payload?.insertUpdateList) || payload.insertUpdateList.length !== alerts.length || alerts.some(a => !a.site_id || !a.name || !Number.isFinite(a.lat) || !Number.isFinite(a.lng)))) {
    throw new Error("BeachGuard response incomplete or unrecognized");
  }
  return alerts;
}

// NWS gridpoint forecast for each beach (public domain, free for any use). The
// Open-Meteo free API this replaced is for non-commercial sites only.
const WEATHER_BUDGET_MS = 16_000;
async function fetchWeather(beaches, { fetchFn = fetch, now = new Date() } = {}) {
  const nowMs = now.getTime();
  const today = gov.localDate(nowMs);
  const dates = [today, gov.addDays(today, 1), gov.addDays(today, 2)];
  // 16 s budget for all beaches inside the 25 s function limit: whatever has not
  // answered by then is left out, so alerts and buoys still return.
  const rows = await gov.mapLimit(beaches, 10, async (beach) => {
    const { props } = await gov.grid(beach.lat, beach.lng, { fetchFn, now: nowMs });
    const hours = gov.hourlyFromGrid(props, nowMs - 12 * gov.HOUR, nowMs + 4 * gov.DAY);
    const days = gov.dailyFromGrid(props, hours, dates, { lat: beach.lat, lon: beach.lng });
    // The forecast hour that contains "now" stands in for current conditions,
    // as the replaced model's current block did. It is a forecast, not a reading.
    const hourStart = Math.floor(nowMs / gov.HOUR) * gov.HOUR;
    const current = hours.find((h) => h.t === hourStart) || null;
    const forecast = days.map((day) => ({
      date: day.date,
      temperature_max_f: day.hi,
      temperature_min_f: day.lo,
      apparent_temperature_max_f: day.apparentHi,
      precipitation_probability_max: day.popMax,
      weather_code: day.code,
      sunshine_hours: null,
      wind_gusts_max_mph: day.gustMax,
      sunrise: day.sunrise == null ? null : gov.localStamp(day.sunrise),
      sunset: day.sunset == null ? null : gov.localStamp(day.sunset),
    }));
    return {
      current: {
        observed_at: current ? gov.localStamp(current.t) : null,
        valid_at_utc: current ? new Date(current.t).toISOString() : null,
        temperature_f: current?.tempF ?? null,
        apparent_temperature_f: current?.apparentF ?? null,
        weather_code: current?.code ?? null,
        wind_mph: current?.windMph ?? null,
        wind_from_deg: current?.dirDeg ?? null,
        wind_gust_mph: current?.gustMph ?? null,
        precipitation_in: current?.precipIn ?? null,
      },
      today: forecast[0] || null,
      forecast,
    };
  }, { deadlineMs: WEATHER_BUDGET_MS });
  if (!rows.some((row) => row.status === "fulfilled")) {
    throw new Error("NWS forecast unavailable: " + String(rows[0]?.reason?.message || "no beaches returned").slice(0, 80));
  }
  return rows.map((row) => (row.status === "fulfilled" ? row.value : null));
}

async function fetchBuoys() {
  const response = await fetchWithTimeout(NDBC_LATEST, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!response.ok) throw new Error("NDBC returned " + response.status);
  const observations = parseLatestObservations(await response.text());
  return {
    status: "live",
    stations: mergeLatestWithStationMetadata(observations, fallbackBuoys.stations),
  };
}

async function fetchNwsAlerts() {
  const payloads = await Promise.all(
    NWS_ALERT_AREAS.map(async (area) => {
      const response = await fetchWithTimeout(
        "https://api.weather.gov/alerts/active?area=" + encodeURIComponent(area),
        { headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json" } },
      );
      if (!response.ok) throw new Error("NWS alerts for " + area + " returned " + response.status);
      return response.json();
    }),
  );
  const features = [];
  const seen = new Set();
  for (const payload of payloads) {
    for (const feature of payload?.features || []) {
      const id = feature?.id || feature?.properties?.id || JSON.stringify(feature);
      if (seen.has(id)) continue;
      seen.add(id);
      features.push(feature);
    }
  }
  return normalizeNwsAlerts({ features });
}

async function fetchNwsSwimRisks(now = new Date()) {
  const headers = { "User-Agent": USER_AGENT, Accept: "application/geo+json" };
  const [zoneResponse, officeResults] = await Promise.all([
    fetchWithTimeout(NWS_FORECAST_ZONES, { headers }),
    Promise.allSettled(
      NWS_SURF_OFFICES.map(async (office) => {
        const response = await fetchWithTimeout(
          "https://api.weather.gov/products/types/SRF/locations/" + office + "/latest",
          { headers },
        );
        if (!response.ok) throw new Error("NWS surf forecast for " + office + " returned " + response.status);
        return response.json();
      }),
    ),
  ]);
  if (!zoneResponse.ok) throw new Error("NWS forecast zones returned " + zoneResponse.status);

  const zonePayload = await zoneResponse.json();
  const zoneMetadata = new Map(
    (zonePayload?.features || [])
      .map((feature) => [
        feature?.properties?.id,
        { name: feature?.properties?.name, geometry: feature?.geometry || null },
      ])
      .filter(([id, metadata]) => id && metadata.name),
  );
  const forecasts = officeResults.flatMap((result) =>
    result.status === "fulfilled" ? parseNwsSurfForecast(result.value, zoneMetadata, now) : [],
  );
  const fulfilledCount = officeResults.filter((result) => result.status === "fulfilled").length;
  const issuedTimes = forecasts
    .map((forecast) => forecast.issued_at)
    .filter(Boolean)
    .sort();
  return {
    status: !forecasts.length
      ? "unavailable"
      : fulfilledCount === NWS_SURF_OFFICES.length
        ? "live"
        : "partial",
    forecasts,
    latest_issued_at: issuedTimes.at(-1) || null,
    office_status: NWS_SURF_OFFICES.map((office, index) => ({
      office,
      status: officeResults[index].status === "fulfilled" ? "live" : "unavailable",
    })),
  };
}

function sourceState(result, liveLabel) {
  if (result.status === "fulfilled") return { status: "live", label: liveLabel };
  return { status: "unavailable", label: liveLabel + " is temporarily unavailable" };
}

function buildWaterQuality(beach, beachGuardResult) {
  if (beachGuardResult.status !== "fulfilled") {
    return {
      state: "unavailable",
      label: "Official water-quality status unavailable",
      interpretation: "Do not interpret unavailable data as an all-clear.",
      official_url: BEACHGUARD_PAGE,
    };
  }
  const alert = matchAlertToBeach(beach, beachGuardResult.value);
  if (alert) return alert;
  return {
    state: "no-active-alert",
    label: "No active EGLE alert found",
    interpretation: "This is not a guarantee of safe water and does not mean a recent sample exists.",
    official_url: BEACHGUARD_PAGE,
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=1800");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Narrow cached read views: reuse the established EGLE connection and avoid
  // calling every coastal weather/buoy source for an inland lake visitor.
  const view = req.query?.view;
  if (view === "advisories") {
    try {
      const alerts = await fetchBeachGuardAlerts({ strict: true });
      return res.status(200).json({
        generated_at: new Date().toISOString(),
        sources: { beachguard: { status: "live", active_alert_count: alerts.length, official_url: BEACHGUARD_PAGE } },
        active_alerts: alerts,
      });
    } catch {
      res.setHeader("Cache-Control", "no-store");
      return res.status(503).json({ sources: { beachguard: { status: "unavailable", official_url: BEACHGUARD_PAGE } }, active_alerts: [] });
    }
  }
  if (view === "inland-temperature") {
    const { SITES, temperatureUrl, csvRows, sampleTemperature } = await import("../public/michigan-swimmers-itch/source-adapters.mjs");
    const lake = req.query?.lake;
    if (typeof lake !== "string" || !Object.hasOwn(SITES, lake)) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(400).json({ error: "Unknown inland lake" });
    }
    const site = SITES[lake], now = Date.now();
    try {
      const response = await fetchWithTimeout(temperatureUrl(site, now), { headers: { Accept: "text/csv", "User-Agent": USER_AGENT } }, 10000);
      if (!response.ok) throw new Error("Water Quality Portal unavailable");
      const length = Number(response.headers.get("content-length"));
      if (Number.isFinite(length) && length > 1500000) throw new Error("Oversize source response");
      const rows = csvRows(await response.text());
      const sample = sampleTemperature(rows, site, now);
      res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=3600");
      return res.status(200).json({ version: 1, lake, site_id: site.id, generated_at: new Date(now).toISOString(), sample });
    } catch {
      res.setHeader("Cache-Control", "no-store");
      return res.status(503).json({ version: 1, lake, site_id: site.id, sample: { status: "unavailable" } });
    }
  }

  const rawSlug = Array.isArray(req.query?.slug) ? req.query.slug[0] : req.query?.slug;
  const slug = rawSlug == null ? null : String(rawSlug).toLowerCase();
  if (slug && !/^[a-z0-9-]{2,80}$/.test(slug)) return res.status(400).json({ error: "Invalid beach slug" });

  const beaches = slug ? catalog.beaches.filter((beach) => beach.slug === slug) : catalog.beaches;
  if (!beaches.length) return res.status(404).json({ error: "Beach not found" });

  const now = new Date();
  const [beachGuardResult, weatherResult, buoyResult, nwsResult, swimRiskResult] = await Promise.allSettled([
    fetchBeachGuardAlerts(),
    fetchWeather(beaches, { now }),
    fetchBuoys(),
    fetchNwsAlerts(),
    fetchNwsSwimRisks(now),
  ]);

  const stations =
    buoyResult.status === "fulfilled" ? buoyResult.value.stations : fallbackBuoys.stations || [];
  const normalizedNwsAlerts = nwsResult.status === "fulfilled" ? nwsResult.value : [];
  const nwsSwimForecasts = swimRiskResult.status === "fulfilled" ? swimRiskResult.value.forecasts : [];
  const weatherRows = weatherResult.status === "fulfilled" ? weatherResult.value : beaches.map(() => null);
  const season = getSeasonStatus(now);

  const hydrated = beaches.map((beach, index) => {
    const weather = weatherRows[index];
    const lakeConditions = chooseNearestStation(beach, stations, now);
    const waterQuality = buildWaterQuality(beach, beachGuardResult);
    const hazards = matchNwsAlertsToBeach(beach, normalizedNwsAlerts);
    const matchedSwimRisk = matchNwsSwimRiskToBeach(beach, nwsSwimForecasts);
    const { geometry: _swimRiskGeometry, ...matchedSwimRiskFields } = matchedSwimRisk || {};
    const swimRisk = matchedSwimRisk
      ? matchedSwimRiskFields
      : {
          status: "unavailable",
          label: "NWS swim risk not available for this beach",
          interpretation:
            "No current NWS Surf Zone Forecast matched this beach. Do not treat missing swim-risk data as low risk.",
          official_url: NWS_BEACH_FORECAST,
        };
    const postedFlag = postedFlagStatus(beach);
    const rating = scoreBeach({
      beach,
      weather: weather?.today || null,
      lakeConditions,
      waterQuality,
      hazards,
      swimRisk,
    });
    return {
      ...beach,
      swimming: beach.swimming !== false,
      url: "/great-lakes-beaches/" + beach.slug + "/",
      weather,
      lake_conditions: lakeConditions,
      shore_feel: beachConditions(beach, weather, lakeConditions, now),
      water_quality: waterQuality,
      hazards,
      swim_risk: swimRisk,
      posted_flag: postedFlag,
      rating,
    };
  });

  const rankingInputsLive =
    beachGuardResult.status === "fulfilled" &&
    weatherResult.status === "fulfilled" &&
    buoyResult.status === "fulfilled" &&
    nwsResult.status === "fulfilled" &&
    swimRiskResult.status === "fulfilled" &&
    swimRiskResult.value.forecasts.length > 0;
  const eligible = rankingInputsLive
    ? hydrated
        .filter((beach) => beach.swimming)
        .filter((beach) => beach.rating.eligible === true)
        .filter((beach) => beach.water_quality.state === "no-active-alert")
        .filter((beach) => !beach.hazards.length)
        .filter((beach) => beach.swim_risk.status === "low")
        .sort((first, second) => second.rating.score - first.rating.score || first.name.localeCompare(second.name))
    : [];

  const response = {
    version: catalog.version,
    generated_at: now.toISOString(),
    season,
    methodology_url: "/great-lakes-beaches/#methodology",
    sources: {
      beachguard: {
        ...sourceState(beachGuardResult, "Michigan EGLE BeachGuard"),
        official_url: BEACHGUARD_PAGE,
        active_alert_count: beachGuardResult.status === "fulfilled" ? beachGuardResult.value.length : null,
        truth_rule: "No active alert is not the same as a recent test or a guarantee of safe water.",
      },
      weather: {
        ...sourceState(weatherResult, "National Weather Service point forecast"),
        official_url: "https://www.weather.gov/documentation/services-web-api",
      },
      buoys: {
        ...sourceState(buoyResult, "NOAA National Data Buoy Center observations"),
        official_url: "https://www.ndbc.noaa.gov/",
      },
      hazards: {
        ...sourceState(nwsResult, "National Weather Service land and Great Lakes alerts"),
        official_url: NWS_BEACH_FORECAST,
        active_alert_count: nwsResult.status === "fulfilled" ? nwsResult.value.length : null,
        truth_rule:
          "Relevant beach, severe-weather, marine, and lakeshore alerts are matched; unrelated advisories are excluded.",
      },
      swim_risk: {
        status: swimRiskResult.status === "fulfilled" ? swimRiskResult.value.status : "unavailable",
        label:
          swimRiskResult.status === "fulfilled" && swimRiskResult.value.status === "partial"
            ? "Some National Weather Service Surf Zone Forecast offices are unavailable"
            : swimRiskResult.status === "fulfilled" && swimRiskResult.value.status === "live"
              ? "National Weather Service Surf Zone Forecasts"
              : "National Weather Service swim-risk forecasts are unavailable",
        official_url: NWS_BEACH_FORECAST,
        latest_issued_at:
          swimRiskResult.status === "fulfilled" ? swimRiskResult.value.latest_issued_at : null,
        forecast_zone_count:
          swimRiskResult.status === "fulfilled" ? swimRiskResult.value.forecasts.length : null,
        office_status:
          swimRiskResult.status === "fulfilled" ? swimRiskResult.value.office_status : [],
        truth_rule:
          "Low, moderate, or high NWS swim risk is a forecast; it is not the posted flag at the beach.",
      },
      posted_flags: {
        status: "check-on-arrival",
        label: "Posted beach flags must be checked on arrival",
        official_url: DNR_BEACH_SAFETY,
        truth_rule:
          "Michigan park staff can change posted flags during the day, and this report does not claim a live statewide flag status.",
      },
    },
    active_alerts: beachGuardResult.status === "fulfilled" ? beachGuardResult.value : [],
    active_nws_alerts: nwsResult.status === "fulfilled" ? nwsResult.value : [],
    daily_ranking: {
      available: season.active && rankingInputsLive,
      state: !season.active ? "off-season" : rankingInputsLive ? "live" : "source-unavailable",
      explanation: !season.active
        ? "The daily ranking runs May 15 through September 15."
        : rankingInputsLive
          ? "Only beaches with complete score inputs, no matched official notice or alert, and an explicit low NWS swim risk are ranked."
          : "The daily ranking is withheld because an official notice, alert, weather, or swim-risk source did not return usable data.",
    },
    daily_top_slugs: season.active ? eligible.slice(0, 10).map((beach) => beach.slug) : [],
    count: hydrated.length,
    beaches: hydrated,
  };

  return res.status(200).json(response);
};

module.exports.fetchBeachGuardAlerts = fetchBeachGuardAlerts;
module.exports.fetchNwsAlerts = fetchNwsAlerts;
module.exports.fetchNwsSwimRisks = fetchNwsSwimRisks;
module.exports.fetchWeather = fetchWeather;
