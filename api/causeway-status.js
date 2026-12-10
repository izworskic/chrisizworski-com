// Live Lake Pontchartrain Causeway weather & alert context endpoint.
// Queries free NOAA/NWS shore stations (KASD Slidell / North Shore, KNEW Lakefront / South Shore)
// and Lake Pontchartrain marine zone alerts (GMZ531).
// Never infers operational bridge closure or convoy status from weather alone.
const { metersToMiles, kmhToMph, classifyCrossingWeather } = require('../lib/causeway-tolls.cjs');

const NWS_HEADERS = {
  'User-Agent': '(chrisizworski.com, chris@chrisizworski.com)',
  Accept: 'application/geo+json',
};

async function fetchJson(url, timeoutMs = 6000) {
  const res = await fetch(url, {
    headers: NWS_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

function normalizeStation(raw, id, label) {
  const p = raw?.properties;
  if (!p) return null;
  const tempC = typeof p.temperature?.value === 'number' ? p.temperature.value : null;
  const dewC = typeof p.dewpoint?.value === 'number' ? p.dewpoint.value : null;
  return {
    stationId: id,
    label,
    observedAt: p.timestamp || null,
    visibilityMiles: metersToMiles(p.visibility?.value),
    windMph: kmhToMph(p.windSpeed?.value),
    windGustMph: kmhToMph(p.windGust?.value),
    windDirectionDeg: typeof p.windDirection?.value === 'number' ? Math.round(p.windDirection.value) : null,
    tempF: tempC !== null ? Math.round((tempC * 9) / 5 + 32) : null,
    dewpointSpreadF: tempC !== null && dewC !== null ? Math.round(((tempC - dewC) * 9) / 5) : null,
    textDescription: p.textDescription || '',
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const [northRaw, southRaw, alertsRaw] = await Promise.allSettled([
      fetchJson('https://api.weather.gov/stations/KASD/observations/latest'),
      fetchJson('https://api.weather.gov/stations/KNEW/observations/latest'),
      fetchJson('https://api.weather.gov/alerts/active?zone=GMZ531'),
    ]);

    const northObs = northRaw.status === 'fulfilled' ? normalizeStation(northRaw.value, 'KASD', 'North Shore (Slidell)') : null;
    const southObs = southRaw.status === 'fulfilled' ? normalizeStation(southRaw.value, 'KNEW', 'South Shore (New Orleans Lakefront)') : null;
    const alerts = alertsRaw.status === 'fulfilled' && Array.isArray(alertsRaw.value?.features)
      ? alertsRaw.value.features.slice(0, 6).map((f) => ({
          event: f.properties?.event || 'NWS Alert',
          severity: f.properties?.severity || '',
          headline: f.properties?.headline || '',
          expires: f.properties?.expires || null,
        }))
      : [];

    if (!northObs && !southObs && alertsRaw.status === 'rejected') {
      throw new Error('ALL_NWS_SOURCES_UNAVAILABLE');
    }

    const crossingSignal = classifyCrossingWeather({ northObs, southObs, alerts });
    res.setHeader('Cache-Control', 'public, s-maxage=180, stale-while-revalidate=120');
    return res.status(200).json({
      checkedAt: new Date().toISOString(),
      operationalAuthority: {
        name: 'Greater New Orleans Expressway Commission (GNOEC)',
        url: 'https://thecauseway.us/traffic',
        radio: '1610 AM',
        policePhones: ['(504) 835-3116', '(985) 624-1166'],
        emergencyDial: '*27',
      },
      crossingSignal,
      stations: { north: northObs, south: southObs },
      alerts,
    });
  } catch (err) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'National Weather Service Causeway observations are temporarily unavailable. Verify live bridge status directly at thecauseway.us.',
    });
  }
};
