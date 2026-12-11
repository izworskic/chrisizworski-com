'use strict';

const engine = require('../public/assets/snoqualmie-pass-engine.js');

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

function classifyCascadeWeather({ stations = [], alerts = [], forecasts = [] } = {}) {
  const validStations = (Array.isArray(stations) ? stations : []).filter(Boolean);
  const validAlerts = Array.isArray(alerts) ? alerts : [];
  const validForecasts = (Array.isArray(forecasts) ? forecasts : []).filter(Boolean);

  if (!validStations.length && !validAlerts.length && !validForecasts.length) {
    return {
      signal: 'UNAVAILABLE',
      label: 'NWS Cascade weather unavailable — check WSDOT',
      summary: 'NWS stations did not return fresh readings. Check wsdot.com/travel/real-time/mountainpasses for live Snoqualmie & Stevens Pass conditions.',
    };
  }

  const visList = validStations.map((s) => s.visibilityMiles).filter((v) => typeof v === 'number');
  const windList = validStations.flatMap((s) => [s.windGustMph, s.windMph]).filter((v) => typeof v === 'number');
  const minVis = visList.length ? Math.min(...visList) : null;
  const maxWind = windList.length ? Math.max(...windList) : null;

  const hasSevere = validAlerts.some((a) => /winter storm warning|blizzard|high wind warning|avalanche warning/i.test(a.event || ''));
  const hasAdvisory = validAlerts.some((a) => /advisory|watch|winter|snow|wind|fog/i.test(a.event || ''));

  if (hasSevere || (minVis !== null && minVis <= 0.5) || (maxWind !== null && maxWind >= 45)) {
    return {
      signal: 'SEVERE_CASCADE_WEATHER',
      label: 'Severe Cascade winter/visibility warning — check WSDOT',
      summary: `NWS reports ${validAlerts.length ? validAlerts[0].event : 'low visibility / high wind'} (${minVis !== null ? `${minVis.toFixed(1)} mi vis` : 'vis N/A'}). Verify active WSDOT closures and chain requirements before departing.`,
    };
  }

  if (hasAdvisory || (minVis !== null && minVis <= 2.5) || (maxWind !== null && maxWind >= 25)) {
    return {
      signal: 'WINTER_ADVISORY_OR_WIND',
      label: 'Cascade pass fog/snow advisory context — verify WSDOT',
      summary: `NWS shows ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'reduced'} visibility near the passes. Keep tire chains in the car and confirm WSDOT status.`,
    };
  }

  return {
    signal: 'CLEAR_PASSES',
    label: 'Calm NWS Cascade readings — verify WSDOT before crossing',
    summary: `NWS stations report ${minVis !== null ? `${minVis.toFixed(1)} mi` : 'clear'} visibility and ${maxWind !== null ? `${maxWind} mph` : 'light'} winds. Check WSDOT real-time pass report for active avalanche control or chain signs.`,
  };
}

async function fetchSnoqualmiePassStatus() {
  const [ksmpRaw, kelnRaw, alertsRaw, snoqRaw, stevRaw] = await Promise.allSettled([
    fetchJson('https://api.weather.gov/stations/KSMP/observations?limit=3'),
    fetchJson('https://api.weather.gov/stations/KELN/observations?limit=3'),
    fetchJson('https://api.weather.gov/alerts/active?zone=WAZ303,WAZ302'),
    fetchJson('https://api.weather.gov/gridpoints/SEW/152,54/forecast'),
    fetchJson('https://api.weather.gov/gridpoints/SEW/165,67/forecast'),
  ]);

  const ksmp = ksmpRaw.status === 'fulfilled' ? normalizeStation(ksmpRaw.value, 'KSMP', 'Stampede Pass / I-90 (KSMP)') : null;
  const keln = kelnRaw.status === 'fulfilled' ? normalizeStation(kelnRaw.value, 'KELN', 'Ellensburg / East I-90 (KELN)') : null;
  const alerts = alertsRaw.status === 'fulfilled' && Array.isArray(alertsRaw.value?.features)
    ? alertsRaw.value.features.slice(0, 6).map((f) => ({
        event: f.properties?.event || 'NWS Alert',
        headline: f.properties?.headline || '',
      }))
    : [];

  const snoqualmieFc = snoqRaw.status === 'fulfilled' ? normalizeForecast(snoqRaw.value, 'Snoqualmie Pass I-90 (3,022 ft)') : null;
  const stevensFc = stevRaw.status === 'fulfilled' ? normalizeForecast(stevRaw.value, 'Stevens Pass US-2 (4,061 ft)') : null;

  const weatherSignal = classifyCascadeWeather({
    stations: [ksmp, keln],
    alerts,
    forecasts: [snoqualmieFc, stevensFc],
  });

  return {
    checkedAt: new Date().toISOString(),
    operationalAuthority: {
      name: 'Washington State Department of Transportation (WSDOT)',
      snoqualmieUrl: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
      stevensUrl: 'https://wsdot.com/travel/real-time/mountainpasses/stevens',
    },
    weatherSignal,
    stations: { ksmp, keln },
    forecasts: { snoqualmie: snoqualmieFc, stevens: stevensFc },
    alerts,
  };
}

module.exports = {
  ...engine,
  classifyCascadeWeather,
  fetchSnoqualmiePassStatus,
};
