// Black Ice Tonight API: rule-based risk of ice on roads and bridges overnight
// for a U.S. point, from the NWS hourly forecast grid, nearby station
// observations and active alerts. No key, no storage. Cached at the edge per
// rounded point (and snow answer) for 15 minutes.
const {blackIce} = require('../lib/black-ice.cjs');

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
  const q = req.query || {};
  const lat = coord(q.lat, 17, 72);
  const lon = coord(q.lon, -180, -64);
  if (lat === null || lon === null) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(400).json({error: 'A U.S. latitude and longitude are required'});
  }
  const snowOnGround = q.snow === '1' ? true : q.snow === '0' ? false : null;
  try {
    const body = await blackIce(lat, lon, {snowOnGround});
    // Without the alert lookup the answer may be missing a warning, so keep it briefly.
    res.setHeader('Cache-Control', body.alertsStatus === 'unavailable' ? 'public, s-maxage=120' : 'public, s-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json(body);
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({error: 'The National Weather Service forecast for this point is not available right now', code: String(e && e.message || 'UPSTREAM').slice(0, 40)});
  }
};
