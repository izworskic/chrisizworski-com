'use strict';

const engine = require('../public/assets/i70-corridor-engine.js');

const NWS_HEADERS = {
  'User-Agent': '(chrisizworski.com, chris@chrisizworski.com)',
  Accept: 'application/geo+json',
};

function kmhToMph(kmh) {
  if (typeof kmh !== 'number' || !Number.isFinite(kmh)) return null;
  return Math.round(kmh * 0.621371);
}

function metersToMiles(m) {
  if (typeof m !== 'number' || !Number.isFinite(m)) return null;
  return Math.round((m / 1609.344) * 10) / 10;
}

function cToF(c) {
  if (typeof c !== 'number' || !Number.isFinite(c)) return null;
  return Math.round((c * 9) / 5 + 32);
}

async function fetchJson(url, timeoutMs = 6000) {
  const res = await fetch(url, {
    headers: NWS_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function normalizeStation(raw, id, label) {
  const list = Array.isArray(raw?.features) ? raw.features : (raw?.properties ? [raw] : []);
  const chosen = list.find((f) => typeof f?.properties?.temperature?.value === 'number') || list[0];
  const p = chosen?.properties;
  if (!p) return null;
  return {
    stationId: id,
    label,
    observedAt: p.timestamp || null,
    tempF: cToF(p.temperature?.value),
    windMph: kmhToMph(p.windSpeed?.value),
    windGustMph: kmhToMph(p.windGust?.value),
    visibilityMiles: metersToMiles(p.visibility?.value),
    textDescription: p.textDescription || '',
  };
}

function normalizeForecast(raw, label) {
  const periods = raw?.properties?.periods;
  if (!Array.isArray(periods) || !periods.length) return null;
  const current = periods[0];
  return {
    label,
    name: current.name || 'Current',
    tempF: typeof current.temperature === 'number' ? current.temperature : null,
    windSpeed: current.windSpeed || '',
    shortForecast: current.shortForecast || '',
    detailedForecast: current.detailedForecast || '',
  };
}

/**
 * Classify NWS weather context for the I-70 mountain corridor.
 * Never claims operational road closure/chain activation status (CDOT/COtrip owns that).
 */
function classifyCorridorWeather({ stations = [], alerts = [], forecasts = [] } = {}) {
  const validStations = (Array.isArray(stations) ? stations : []).filter(Boolean);
  const validAlerts = Array.isArray(alerts) ? alerts : [];
  const validForecasts = (Array.isArray(forecasts) ? forecasts : []).filter(Boolean);

  if (!validStations.length && !validAlerts.length && !validForecasts.length) {
    return {
      signal: 'UNAVAILABLE',
      label: 'NWS mountain weather unavailable — check COtrip.org',
      summary: 'NWS stations and forecast feeds did not return fresh readings. Check COtrip.org for live CDOT cameras, closures, and Traction/Chain Law status.',
    };
  }

  const visList = validStations.map((s) => s.visibilityMiles).filter((v) => typeof v === 'number');
  const windList = validStations.flatMap((s) => [s.windGustMph, s.windMph]).filter((v) => typeof v === 'number');
  const minVis = visList.length ? Math.min(...visList) : null;
  const maxWind = windList.length ? Math.max(...windList) : null;

  const hasSevereAlert = validAlerts.some((a) => /winter storm warning|blizzard|high wind warning|avalanche warning/i.test(a.event || ''));
  const hasAdvisoryAlert = validAlerts.some((a) => /advisory|watch|wind|winter|snow|fog/i.test(a.event || ''));

  if (hasSevereAlert || (minVis !== null && minVis <= 1.0) || (maxWind !== null && maxWind >= 45)) {
    return {
      signal: 'SEVERE_MOUNTAIN_WEATHER',
      label: 'Severe NWS winter/wind alert near I-70 — verify COtrip.org',
      summary: `NWS reports ${validAlerts.length ? `${validAlerts[0].event}` : 'low visibility / high wind'} (${minVis !== null ? `${minVis.toFixed(1)} mi vis` : 'vis N/A'}, ${maxWind !== null ? `${maxWind} mph wind/gust` : 'wind N/A'}). Confirm Code 15/16 and closures on COtrip.org before departing.`,
    };
  }

  if (hasAdvisoryAlert || (minVis !== null && minVis <= 3.0) || (maxWind !== null && maxWind >= 28)) {
    return {
      signal: 'WINTER_ADVISORY_OR_WIND',
      label: 'Active NWS mountain advisory or gusty wind context',
      summary: `NWS shows ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'variable'} visibility and gusts up to ${maxWind !== null ? `${maxWind} mph` : 'moderate'} along high passes. Code 15 Traction Law applies 24/7 Sept 1 – May 31.`,
    };
  }

  return {
    signal: 'CLEAR_CORRIDOR',
    label: 'Calm NWS mountain readings — verify COtrip.org for traffic',
    summary: `NWS airport stations show ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'clear'} visibility and ${maxWind !== null ? `${maxWind} mph` : 'light'} winds. High-altitude weather changes rapidly; check COtrip.org for live incidents and Code 15/16 status.`,
  };
}

async function fetchI70CorridorStatus() {
  const [kccuRaw, klxvRaw, alertsRaw, tunnelRaw, vailRaw] = await Promise.allSettled([
    fetchJson('https://api.weather.gov/stations/KCCU/observations?limit=3'),
    fetchJson('https://api.weather.gov/stations/KLXV/observations?limit=3'),
    fetchJson('https://api.weather.gov/alerts/active?zone=COZ034,COZ035,COZ039,COZ040'),
    fetchJson('https://api.weather.gov/gridpoints/BOU/31,61/forecast'),
    fetchJson('https://api.weather.gov/gridpoints/BOU/20,55/forecast'),
  ]);

  const kccu = kccuRaw.status === 'fulfilled' ? normalizeStation(kccuRaw.value, 'KCCU', 'Copper Mountain / Red Cliff Pass (KCCU)') : null;
  const klxv = klxvRaw.status === 'fulfilled' ? normalizeStation(klxvRaw.value, 'KLXV', 'Leadville Airport (KLXV)') : null;
  const stations = { kccu, klxv };

  const alerts = alertsRaw.status === 'fulfilled' && Array.isArray(alertsRaw.value?.features)
    ? alertsRaw.value.features.slice(0, 6).map((f) => ({
        event: f.properties?.event || 'NWS Alert',
        headline: f.properties?.headline || '',
        severity: f.properties?.severity || '',
      }))
    : [];

  const tunnelForecast = tunnelRaw.status === 'fulfilled' ? normalizeForecast(tunnelRaw.value, 'Eisenhower Tunnel (11,158 ft)') : null;
  const vailForecast = vailRaw.status === 'fulfilled' ? normalizeForecast(vailRaw.value, 'Vail Pass Summit (10,662 ft)') : null;
  const forecasts = { tunnel: tunnelForecast, vail: vailForecast };

  const weatherSignal = classifyCorridorWeather({
    stations: [kccu, klxv],
    alerts,
    forecasts: [tunnelForecast, vailForecast],
  });

  return {
    checkedAt: new Date().toISOString(),
    operationalAuthority: {
      name: 'Colorado Department of Transportation (CDOT)',
      cotripUrl: 'https://www.cotrip.org/',
      tractionLawUrl: 'https://www.codot.gov/travel/winter-driving/tractionlaw',
    },
    weatherSignal,
    stations,
    forecasts,
    alerts,
  };
}

module.exports = {
  ...engine,
  classifyCorridorWeather,
  fetchI70CorridorStatus,
};
