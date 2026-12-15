// Snow Day Calculator API: chance that schools near a U.S. point close or delay
// on the next school morning. NWS forecast + alerts and a NOAA snowfall table;
// no key, no storage. Cached at the edge per rounded point for 15 minutes.
const {snowDay} = require('../lib/snow-day.cjs');

function coord(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({error: 'Method not allowed'});
  }
  const lat = coord(req.query && req.query.lat, 17, 72);
  const lon = coord(req.query && req.query.lon, -180, -64);
  if (lat === null || lon === null) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(400).json({error: 'A U.S. latitude and longitude are required'});
  }
  try {
    const body = await snowDay(lat, lon);
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json(body);
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({error: 'The National Weather Service forecast for this point is not available right now', code: String(e && e.message || 'UPSTREAM').slice(0, 40)});
  }
};
