const nws = require('../lib/nws-point-hourly.cjs');
const { fetchHddCdd } = require('../lib/hdd-cdd.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { lat, lon } = nws.validateUsCoord(req.query);
  if (lat === null || lon === null) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(400).json({ error: 'A valid U.S. latitude and longitude are required' });
  }

  try {
    const body = await fetchHddCdd(lat, lon);
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json(body);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'NOAA ACIS / NWS degree-day feed is temporarily unavailable for this coordinate.',
    });
  }
};
