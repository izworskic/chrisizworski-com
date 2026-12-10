// Live Golden Gate / San Francisco Bay NWS weather context endpoint.
// Queries free NOAA/NWS stations (KSFO San Francisco, KOAK Oakland) and PZZ530 Bay marine alerts.
// Weather context is never represented as official GGBHTD lane or bridge closure status.
const { metersToMiles, kmhToMph, classifyBayWeather } = require('../lib/golden-gate-tolls.cjs');

const NWS_HEADERS = {
  'User-Agent': '(chrisizworski.com, chris@chrisizworski.com)',
  Accept: 'application/geo+json',
};

async function fetchJson(url, timeoutMs = 6000) {
  const res = await fetch(url, {
    headers: NWS_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function normalizeStation(raw, id, label) {
  const p = raw?.properties;
  if (!p) return null;
  const tempC = typeof p.temperature?.value === 'number' ? p.temperature.value : null;
  return {
    stationId: id,
    label,
    observedAt: p.timestamp || null,
    visibilityMiles: metersToMiles(p.visibility?.value),
    windMph: kmhToMph(p.windSpeed?.value),
    windGustMph: kmhToMph(p.windGust?.value),
    tempF: tempC !== null ? Math.round((tempC * 9) / 5 + 32) : null,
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
    const [sfRaw, oakRaw, alertsRaw] = await Promise.allSettled([
      fetchJson('https://api.weather.gov/stations/KSFO/observations/latest'),
      fetchJson('https://api.weather.gov/stations/KOAK/observations/latest'),
      fetchJson('https://api.weather.gov/alerts/active?zone=PZZ530'),
    ]);

    const sfObs = sfRaw.status === 'fulfilled' ? normalizeStation(sfRaw.value, 'KSFO', 'San Francisco Intl (KSFO)') : null;
    const oakObs = oakRaw.status === 'fulfilled' ? normalizeStation(oakRaw.value, 'KOAK', 'Oakland / East Bay (KOAK)') : null;
    const alerts = alertsRaw.status === 'fulfilled' && Array.isArray(alertsRaw.value?.features)
      ? alertsRaw.value.features.slice(0, 6).map((f) => ({
          event: f.properties?.event || 'NWS Alert',
          headline: f.properties?.headline || '',
        }))
      : [];

    if (!sfObs && !oakObs && alertsRaw.status === 'rejected') {
      throw new Error('ALL_BAY_NWS_UNAVAILABLE');
    }

    const baySignal = classifyBayWeather({ sfObs, oakObs, alerts });
    res.setHeader('Cache-Control', 'public, s-maxage=180, stale-while-revalidate=120');
    return res.status(200).json({
      checkedAt: new Date().toISOString(),
      operationalAuthority: {
        name: 'Golden Gate Bridge Highway & Transportation District',
        bridgeUrl: 'https://www.goldengate.org/bridge/tolls-payment/',
        trafficUrl: 'https://511.org/',
        fastrakUrl: 'https://www.bayareafastrak.org/',
      },
      baySignal,
      stations: { sf: sfObs, oak: oakObs },
      alerts,
    });
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'Bay Area NWS stations are temporarily unavailable. Verify live traffic at 511.org.',
    });
  }
};
