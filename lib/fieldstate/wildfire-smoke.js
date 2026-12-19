'use strict';

// FieldState Wildfire Smoke, Active NIFC Fire Proximity & Cleanest Hiking Window Engine.
// Live sources: NIFC WFIGS Active Wildfires (ArcGIS) + Open-Meteo 72-Hour Air Quality (PM2.5, US AQI, Ozone, Dust).

const { fetchNwsAlerts, alertEvidence } = require('./alerts-and-age');

const PARK_HUBS = [
  { id: 'yosemite-ca', name: 'Yosemite Valley', state: 'CA', lat: 37.7459, lon: -119.5332, npsUrl: 'https://www.nps.gov/yose/planyourvisit/conditions.htm' },
  { id: 'lake-tahoe-ca', name: 'Lake Tahoe Basin', state: 'CA / NV', lat: 39.0968, lon: -120.0324, npsUrl: 'https://www.fs.usda.gov/ltbmu' },
  { id: 'yellowstone-wy', name: 'Yellowstone (Old Faithful / Canyon)', state: 'WY / MT', lat: 44.4605, lon: -110.8281, npsUrl: 'https://www.nps.gov/yell/planyourvisit/conditions.htm' },
  { id: 'glacier-mt', name: 'Glacier National Park (West Glacier)', state: 'MT', lat: 48.5025, lon: -113.9818, npsUrl: 'https://www.nps.gov/glac/planyourvisit/conditions.htm' },
  { id: 'olympic-wa', name: 'Olympic National Park (Port Angeles)', state: 'WA', lat: 48.0975, lon: -123.4258, npsUrl: 'https://www.nps.gov/olym/planyourvisit/conditions.htm' },
  { id: 'crater-lake-or', name: 'Crater Lake National Park', state: 'OR', lat: 42.9446, lon: -122.1090, npsUrl: 'https://www.nps.gov/crla/planyourvisit/conditions.htm' },
  { id: 'bend-sisters-or', name: 'Bend & Three Sisters Wilderness', state: 'OR', lat: 44.0582, lon: -121.3153, npsUrl: 'https://www.fs.usda.gov/deschutes' },
  { id: 'rocky-mountain-co', name: 'Rocky Mountain National Park (Estes Park)', state: 'CO', lat: 40.3772, lon: -105.5217, npsUrl: 'https://www.nps.gov/romo/planyourvisit/conditions.htm' },
  { id: 'zion-ut', name: 'Zion National Park (Springdale)', state: 'UT', lat: 37.2026, lon: -112.9878, npsUrl: 'https://www.nps.gov/zion/planyourvisit/conditions.htm' },
  { id: 'grand-canyon-az', name: 'Grand Canyon South Rim', state: 'AZ', lat: 36.0544, lon: -112.1401, npsUrl: 'https://www.nps.gov/grca/planyourvisit/conditions.htm' },
  { id: 'sequoia-ca', name: 'Sequoia & Kings Canyon', state: 'CA', lat: 36.5647, lon: -118.7727, npsUrl: 'https://www.nps.gov/seki/planyourvisit/conditions.htm' },
  { id: 'big-sur-ca', name: 'Big Sur & Los Padres Coast', state: 'CA', lat: 36.2704, lon: -121.8081, npsUrl: 'https://www.fs.usda.gov/lpnf' },
  { id: 'smokies-tn-nc', name: 'Great Smoky Mountains (Gatlinburg)', state: 'TN / NC', lat: 35.6870, lon: -83.5326, npsUrl: 'https://www.nps.gov/grsm/planyourvisit/conditions.htm' },
  { id: 'acadia-me', name: 'Acadia National Park', state: 'ME', lat: 44.3386, lon: -68.2733, npsUrl: 'https://www.nps.gov/acad/planyourvisit/conditions.htm' },
  { id: 'adirondacks-ny', name: 'Adirondack High Peaks (Lake Placid)', state: 'NY', lat: 44.2795, lon: -73.9799, npsUrl: 'https://dec.ny.gov/things-to-do/hiking/adirondack-backcountry' },
  { id: 'boundary-waters-mn', name: 'Boundary Waters Canoe Area (Ely)', state: 'MN', lat: 47.9032, lon: -91.8671, npsUrl: 'https://www.fs.usda.gov/superior' },
];

function haversineMiles(lat1, lon1, lat2, lon2) {
  const R = 3958.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function bearingDegrees(lat1, lon1, lat2, lon2) {
  const y = Math.sin(((lon2 - lon1) * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.cos(((lon2 - lon1) * Math.PI) / 180);
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

function compassBearing(lat1, lon1, lat2, lon2) {
  const deg = bearingDegrees(lat1, lon1, lat2, lon2);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function aqiCategory(aqi) {
  if (aqi <= 50) return { tier: 'GOOD', status: 'GO', label: 'Good — clear for strenuous hikes & camping' };
  if (aqi <= 100) return { tier: 'MODERATE', status: 'GO', label: 'Moderate — fine for most hikers; monitor smoke drift' };
  if (aqi <= 150) return { tier: 'USG', status: 'CAUTION', label: 'Unhealthy for Sensitive Groups — shorten heavy uphill cardio' };
  if (aqi <= 200) return { tier: 'UNHEALTHY', status: 'NO-GO', label: 'Unhealthy Smoke — skip strenuous trail exertion' };
  return { tier: 'VERY_UNHEALTHY', status: 'NO-GO', label: 'Hazardous / Very Unhealthy Smoke — avoid outdoor activity' };
}

function evaluateWildfireSmoke({ label, lat, lon, npsUrl = 'https://www.fire.airnow.gov/', hourlyAqi = [], fires = [], alerts: result = null }) {
  if (!hourlyAqi.length) return { status: 'UNAVAILABLE', headline: 'Live AQI/PM2.5 stream unavailable' };

  const cur = hourlyAqi[0];
  const next48 = hourlyAqi.slice(0, 48);
  const maxAqi48 = Math.max(...next48.map((h) => Number(h.usAqi) || 0));
  const maxPm48 = Math.round(Math.max(...next48.map((h) => Number(h.pm25) || 0)) * 10) / 10;

  let bestStartIdx = 0;
  let bestAvgAqi = Infinity;
  for (let i = 0; i <= Math.max(0, next48.length - 3); i++) {
    const avg = ((next48[i]?.usAqi || 0) + (next48[i + 1]?.usAqi || 0) + (next48[i + 2]?.usAqi || 0)) / 3;
    if (avg < bestAvgAqi) {
      bestAvgAqi = avg;
      bestStartIdx = i;
    }
  }
  const cleanWin = {
    start: next48[bestStartIdx]?.t || cur.t,
    end: next48[Math.min(next48.length - 1, bestStartIdx + 2)]?.t || cur.t,
    avgAqi: Math.round(bestAvgAqi),
  };

  const nearbyFires = fires
    .map((f) => {
      const distMi = haversineMiles(lat, lon, f.lat, f.lon);
      return {
        name: f.name,
        state: f.state || '',
        acres: Math.round(Number(f.acres) || 0),
        containedPct: Number.isFinite(Number(f.containedPct)) && f.containedPct !== null ? Math.round(Number(f.containedPct)) : null,
        distMi,
        bearing: compassBearing(lat, lon, f.lat, f.lon),
        bearingDeg: bearingDegrees(lat, lon, f.lat, f.lon),
      };
    })
    .filter((f) => f.distMi <= 150)
    .sort((a, b) => a.distMi - b.distMi)
    .slice(0, 10);

  const closeFireAlert = nearbyFires.find((f) => f.distMi <= 25 && f.acres >= 50);
  const { alertStatus, alerts } = alertEvidence(result);
  const redFlag = alerts.find((a) => /red flag|fire weather|air quality/i.test(a.event));
  const cat = aqiCategory(cur.usAqi);
  let status = cat.status;
  let headline = `${cat.label} (US AQI ${cur.usAqi}, PM2.5 ${cur.pm25} µg/m³)`;
  if (closeFireAlert) {
    status = 'NO-GO';
    headline = `Active wildfire ${closeFireAlert.distMi} mi ${closeFireAlert.bearing} (${closeFireAlert.name}, ${closeFireAlert.acres.toLocaleString()} ac) — check road & trail closures`;
  } else if (redFlag && status === 'GO') {
    status = 'CAUTION';
    headline = `NWS ${redFlag.event} active (US AQI ${cur.usAqi}) — high fire spread / smoke risk`;
  } else if (alertStatus !== 'none' && status === 'GO') {
    status = 'CAUTION';
    headline = alertStatus === 'unavailable'
      ? 'Check fire and air quality alerts before heading out'
      : 'Review the active smoke alert before heading out';
  } else if (nearbyFires.length > 0 && status === 'GO' && maxAqi48 > 100) {
    status = 'CAUTION';
    headline = `Clear right now (AQI ${cur.usAqi}), but smoke spikes to AQI ${maxAqi48} within 48h — hike early`;
  }

  const exertionCalls = {
    strenuous: closeFireAlert || cur.usAqi > 150 ? 'NO-GO' : cur.usAqi > 100 || redFlag ? 'CAUTION' : 'GO',
    moderate: closeFireAlert || cur.usAqi > 175 ? 'NO-GO' : cur.usAqi > 125 ? 'CAUTION' : 'GO',
    sensitive: closeFireAlert || cur.usAqi > 100 ? 'NO-GO' : cur.usAqi > 65 ? 'CAUTION' : 'GO',
  };

  if (alertStatus === 'unavailable') {
    for (const key of Object.keys(exertionCalls)) {
      if (exertionCalls[key] === 'GO') exertionCalls[key] = 'CAUTION';
    }
  }

  return {
    label,
    lat,
    lon,
    npsUrl,
    alertStatus,
    alerts,
    exertionCalls,
    currentAqi: cur.usAqi,
    currentPm25: cur.pm25,
    currentOzone: cur.ozone,
    tier: cat.tier,
    maxAqi48,
    maxPm48,
    cleanWindow: cleanWin,
    nearbyFireCount: nearbyFires.length,
    nearbyFires,
    status,
    headline,
    hourly: next48,
  };
}

async function fetchLiveWildfireSmoke({ parkId = 'yosemite-ca', lat = null, lon = null, label = null } = {}, fetchImpl = global.fetch) {
  const hub = PARK_HUBS.find((p) => p.id === parkId);
  if (!hub) throw new Error('Unknown park');
  const custom = lat != null || lon != null;
  if (custom && (!Number.isFinite(lat) || !Number.isFinite(lon))) throw new Error('Incomplete coordinates');
  const useLat = custom ? lat : hub.lat;
  const useLon = custom ? lon : hub.lon;
  const useLabel = custom ? label || 'Selected location' : `${hub.name}, ${hub.state}`;

  const minLon = (useLon - 2.6).toFixed(4);
  const maxLon = (useLon + 2.6).toFixed(4);
  const minLat = (useLat - 2.3).toFixed(4);
  const maxLat = (useLat + 2.3).toFixed(4);

  const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${useLat}&longitude=${useLon}&current=us_aqi,pm2_5,ozone,dust&hourly=us_aqi,pm2_5,ozone,dust&forecast_days=3&timezone=auto`;
  const nifcUrl = `https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query?where=IncidentSize%3E%3D10&geometry=${minLon},${minLat},${maxLon},${maxLat}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=IncidentName,POOState,IncidentSize,PercentContained&returnGeometry=true&outSR=4326&resultRecordCount=30&f=json`;

  const [aqiResp, nifcResp, alerts] = await Promise.all([
    fetchImpl(aqiUrl, { headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2' } }),
    fetchImpl(nifcUrl, { headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2' } }).catch(() => ({ ok: false })),
    fetchNwsAlerts(useLat, useLon, ['red flag', 'fire weather', 'air quality', 'smoke'], fetchImpl),
  ]);
  if (!aqiResp.ok) throw new Error(`Air Quality HTTP ${aqiResp.status}`);
  const aqiData = await aqiResp.json();
  const nifcData = nifcResp.ok ? await nifcResp.json().catch(() => ({})) : {};

  const times = aqiData.hourly?.time || [];
  const curTimePrefix = aqiData.current?.time ? String(aqiData.current.time).slice(0, 13) : null;
  const startIdx = curTimePrefix ? Math.max(0, times.findIndex((t) => t.startsWith(curTimePrefix))) : 0;
  const hourlyAqi = times.slice(startIdx).map((t, offset) => {
    const i = startIdx + offset;
    return {
      t,
      usAqi: Math.round(Number(aqiData.hourly.us_aqi?.[i]) || 0),
      pm25: Math.round((Number(aqiData.hourly.pm25?.[i] ?? aqiData.hourly.pm2_5?.[i]) || 0) * 10) / 10,
      ozone: Math.round(Number(aqiData.hourly.ozone?.[i]) || 0),
      dust: Math.round(Number(aqiData.hourly.dust?.[i]) || 0),
    };
  });

  const fires = (nifcData.features || [])
    .filter((ft) => ft.geometry && Number.isFinite(ft.geometry.y) && Number.isFinite(ft.geometry.x))
    .map((ft) => ({
      name: ft.attributes?.IncidentName || 'Unnamed Incident',
      state: String(ft.attributes?.POOState || '').replace(/^US-/, ''),
      acres: ft.attributes?.IncidentSize || 0,
      containedPct: ft.attributes?.PercentContained ?? null,
      lat: ft.geometry.y,
      lon: ft.geometry.x,
    }));

  return evaluateWildfireSmoke({
    label: useLabel,
    lat: useLat,
    lon: useLon,
    npsUrl: custom ? 'https://fire.airnow.gov/' : hub.npsUrl,
    hourlyAqi,
    fires,
    alerts,
  });
}

module.exports = {
  PARK_HUBS,
  haversineMiles,
  compassBearing,
  aqiCategory,
  evaluateWildfireSmoke,
  fetchLiveWildfireSmoke,
};
