'use strict';

const engine = require('../public/assets/donner-pass-engine.js');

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
  };
}

function classifySierraWeather({ stations = [], alerts = [], forecasts = [] } = {}) {
  const validStations = (Array.isArray(stations) ? stations : []).filter(Boolean);
  const validAlerts = Array.isArray(alerts) ? alerts : [];
  const validForecasts = (Array.isArray(forecasts) ? forecasts : []).filter(Boolean);

  if (!validStations.length && !validAlerts.length && !validForecasts.length) {
    return {
      signal: 'UNAVAILABLE',
      label: 'NWS Sierra weather unavailable — check Caltrans QuickMap',
      summary: 'NWS stations and forecast feeds did not return fresh readings. Check Caltrans QuickMap or dial 1-800-427-7623 for live I-80 and US-50 chain control status.',
    };
  }

  const visList = validStations.map((s) => s.visibilityMiles).filter((v) => typeof v === 'number');
  const windList = validStations.flatMap((s) => [s.windGustMph, s.windMph]).filter((v) => typeof v === 'number');
  const minVis = visList.length ? Math.min(...visList) : null;
  const maxWind = windList.length ? Math.max(...windList) : null;

  const hasSevere = validAlerts.some((a) => /winter storm warning|blizzard|high wind warning|avalanche warning/i.test(a.event || ''));
  const hasAdvisory = validAlerts.some((a) => /advisory|watch|winter|snow|wind|fog/i.test(a.event || ''));

  if (hasSevere || (minVis !== null && minVis <= 1.0) || (maxWind !== null && maxWind >= 45)) {
    return {
      signal: 'SEVERE_SIERRA_WEATHER',
      label: 'Severe Sierra winter/wind warning — check QuickMap for R1/R2/closures',
      summary: `NWS reports ${validAlerts.length ? validAlerts[0].event : 'reduced visibility / high wind'} (${minVis !== null ? `${minVis.toFixed(1)} mi vis` : 'vis N/A'}, ${maxWind !== null ? `${maxWind} mph wind/gust` : 'wind N/A'}). Verify active R1/R2 chain controls on QuickMap.`,
    };
  }

  if (hasAdvisory || (minVis !== null && minVis <= 3.0) || (maxWind !== null && maxWind >= 28)) {
    return {
      signal: 'WINTER_ADVISORY_OR_WIND',
      label: 'Active Sierra advisory or gusty ridge wind context',
      summary: `NWS reports ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'variable'} visibility and wind up to ${maxWind !== null ? `${maxWind} mph` : 'moderate'} near Donner Summit / Tahoe. Carry chains in winter.`,
    };
  }

  return {
    signal: 'CLEAR_SIERRA',
    label: 'Calm NWS Sierra readings — check QuickMap for live chain status',
    summary: `NWS stations report ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'clear'} visibility and ${maxWind !== null ? `${maxWind} mph` : 'light'} winds. Sierra chain controls can activate rapidly; check Caltrans QuickMap before departing.`,
  };
}

async function fetchDonnerPassStatus() {
  const [kbluRaw, ktvlRaw, alertsRaw, donnerRaw, echoRaw] = await Promise.allSettled([
    fetchJson('https://api.weather.gov/stations/KBLU/observations?limit=3'),
    fetchJson('https://api.weather.gov/stations/KTVL/observations?limit=3'),
    fetchJson('https://api.weather.gov/alerts/active?zone=CAZ133,CAZ136,NVZ002'),
    fetchJson('https://api.weather.gov/gridpoints/STO/87,93/forecast'),
    fetchJson('https://api.weather.gov/gridpoints/STO/94,69/forecast'),
  ]);

  const kblu = kbluRaw.status === 'fulfilled' ? normalizeStation(kbluRaw.value, 'KBLU', 'Blue Canyon / Nyack I-80 (KBLU)') : null;
  const ktvl = ktvlRaw.status === 'fulfilled' ? normalizeStation(ktvlRaw.value, 'KTVL', 'South Lake Tahoe Airport (KTVL)') : null;
  const alerts = alertsRaw.status === 'fulfilled' && Array.isArray(alertsRaw.value?.features)
    ? alertsRaw.value.features.slice(0, 6).map((f) => ({
        event: f.properties?.event || 'NWS Alert',
        headline: f.properties?.headline || '',
      }))
    : [];

  const donnerFc = donnerRaw.status === 'fulfilled' ? normalizeForecast(donnerRaw.value, 'Donner Pass I-80 (7,227 ft)') : null;
  const echoFc = echoRaw.status === 'fulfilled' ? normalizeForecast(echoRaw.value, 'Echo Summit US-50 (7,377 ft)') : null;

  const weatherSignal = classifySierraWeather({
    stations: [kblu, ktvl],
    alerts,
    forecasts: [donnerFc, echoFc],
  });

  return {
    checkedAt: new Date().toISOString(),
    operationalAuthority: {
      name: 'Caltrans / California Highway Patrol (CHP)',
      quickMapUrl: 'https://quickmap.dot.ca.gov/',
      highwayInfoPhone: '1-800-427-7623',
      chainPolicyUrl: 'https://dot.ca.gov/travel/winter-driving-tips/chain-controls',
    },
    weatherSignal,
    stations: { kblu, ktvl },
    forecasts: { donner: donnerFc, echo: echoFc },
    alerts,
  };
}

module.exports = {
  ...engine,
  classifySierraWeather,
  fetchDonnerPassStatus,
};
