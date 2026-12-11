'use strict';

const engine = require('../public/assets/oregon-passes-engine.js');
const { fetchNwsJson } = require('./nws-point-hourly.cjs');

function cToF(c) {
  return typeof c === 'number' && Number.isFinite(c) ? Math.round((c * 9) / 5 + 32) : null;
}
function kmhToMph(kmh) {
  return typeof kmh === 'number' && Number.isFinite(kmh) ? Math.round(kmh * 0.621371) : null;
}
function metersToMiles(m) {
  return typeof m === 'number' && Number.isFinite(m) ? Math.round((m / 1609.344) * 10) / 10 : null;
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
    visibilityMiles: metersToMiles(p.visibility?.value),
    textDescription: p.textDescription || '',
  };
}

function classifyOregonWeather({ stations = [], alerts = [], forecasts = [] } = {}) {
  if (!stations.length && !alerts.length && !forecasts.length) {
    return {
      signal: 'UNAVAILABLE',
      label: 'NWS Oregon pass weather unavailable — check TripCheck',
      summary: 'NOAA stations did not return fresh readings. Verify live closures on tripcheck.com and roads.dot.ca.gov.',
    };
  }
  const hasSevere = alerts.some((a) => /winter storm warning|blizzard|high wind warning|ice storm/i.test(a.event || ''));
  const hasAdv = alerts.some((a) => /winter|snow|advisory|wind|freeze/i.test(a.event || ''));
  const minVis = stations.map((s) => s.visibilityMiles).filter((v) => typeof v === 'number');
  if (hasSevere || (minVis.length && Math.min(...minVis) <= 0.5)) {
    return {
      signal: 'SEVERE_PASS_WEATHER',
      label: 'Severe Siskiyou / Cascade winter or visibility alert',
      summary: `${alerts[0]?.event || 'Low visibility / mountain storm'}. Verify ODOT TripCheck and Caltrans Siskiyou gates before departing.`,
    };
  }
  if (hasAdv) {
    return {
      signal: 'WINTER_ADVISORY',
      label: 'Active NWS Winter / Mountain Advisory',
      summary: `${alerts[0]?.event || 'Cascade snow/wind advisory'}. Carry chains on I-5 Siskiyou Summit and US-26 Mt. Hood.`,
    };
  }
  return {
    signal: 'NORMAL_WEATHER',
    label: 'Quiet NWS conditions near passes — verify TripCheck',
    summary: 'No severe NWS storm alerts near Siskiyou or Mt. Hood; winter snow-zone carry-chain signs remain enforced Nov–March.',
  };
}

async function fetchOregonPassesStatus() {
  const stationDefs = [
    ['KMFR', 'Medford / Rogue Valley Approach (I-5)'],
    ['KMHS', 'Mt. Shasta / Siskiyou South (I-5)'],
    ['KRDM', 'Redmond / East Cascade Approach (US-20/97)'],
  ];
  const pointDefs = [
    [42.06, -122.61, 'Siskiyou Summit (I-5, 4,310 ft)'],
    [45.30, -121.75, 'Mt. Hood / Gov Camp (US-26, 3,900 ft)'],
    [44.40, -121.85, 'Santiam Pass (US-20, 4,817 ft)'],
  ];

  const [stRes, fcRes, alertRes] = await Promise.all([
    Promise.allSettled(stationDefs.map(([id]) => fetchNwsJson(`https://api.weather.gov/stations/${id}/observations/latest`))),
    Promise.allSettled(pointDefs.map(async ([lat, lon, label]) => {
      const pt = await fetchNwsJson(`https://api.weather.gov/points/${lat},${lon}`);
      const fc = await fetchNwsJson(pt.properties.forecast);
      const cur = fc?.properties?.periods?.[0];
      return cur ? { label, name: cur.name, tempF: cur.temperature, windSpeed: cur.windSpeed, shortForecast: cur.shortForecast } : null;
    })),
    Promise.allSettled([
      fetchNwsJson('https://api.weather.gov/alerts/active?point=42.06,-122.61'),
      fetchNwsJson('https://api.weather.gov/alerts/active?point=45.30,-121.75'),
    ]),
  ]);

  const stations = stRes
    .map((r, i) => (r.status === 'fulfilled' ? normalizeStation(r.value, stationDefs[i][0], stationDefs[i][1]) : null))
    .filter(Boolean);
  const forecasts = fcRes.map((r) => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean);

  const seenAlerts = new Map();
  for (const r of alertRes) {
    if (r.status === 'fulfilled') {
      for (const f of r.value?.features || []) {
        const id = f.id || f.properties?.id;
        if (id && !seenAlerts.has(id)) {
          seenAlerts.set(id, { event: f.properties?.event || 'NWS Alert', severity: f.properties?.severity || '' });
        }
      }
    }
  }
  const alerts = [...seenAlerts.values()];
  const weatherSignal = classifyOregonWeather({ stations, alerts, forecasts });

  return {
    checkedAt: new Date().toISOString(),
    operationalAuthority: 'Oregon DOT TripCheck (tripcheck.com) & Caltrans District 2',
    weatherSignal,
    stations,
    forecasts,
    alerts,
  };
}

module.exports = {
  ...engine,
  classifyOregonWeather,
  fetchOregonPassesStatus,
};
