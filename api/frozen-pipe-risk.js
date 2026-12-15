const nws = require('../lib/nws-point-hourly.cjs');
const { fetchFrozenPipeRisk } = require('../lib/frozen-pipe-risk.cjs');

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
    const body = await fetchFrozenPipeRisk(lat, lon);
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json(body);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'NWS 72-hour freeze forecast is temporarily unavailable for this coordinate.',
    });
  }
};
