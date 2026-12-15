// National Soil Temperature & Crabgrass Pre-Emergent Timing API.
// Uses NOAA ACIS (NRCC daily air history) + NWS gridpoint forecasts via lib/gov-weather.cjs.
// Public-domain U.S. government data only; edge-cached 30 minutes.
const { soilTempTiming } = require('../lib/soil-temp-timing.cjs');

function coord(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const lat = coord(req.query && req.query.lat, 17, 72);
  const lon = coord(req.query && req.query.lon, -180, -64);
  if (lat === null || lon === null) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(400).json({ error: 'A valid U.S. latitude and longitude are required' });
  }

  try {
    const body = await soilTempTiming(lat, lon);
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json(body);
  } catch (err) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'NOAA/NWS temperature data for this location is temporarily unavailable.',
      code: String((err && err.message) || 'UPSTREAM').slice(0, 40),
    });
  }
};
