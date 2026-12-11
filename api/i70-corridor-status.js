// Live I-70 Mountain Corridor (Eisenhower Tunnel & Vail Pass) NWS weather context endpoint.
// Queries free public-domain NOAA/NWS stations (KCCU, KLXV), high-country zones (COZ034/35/39/40), and BOU forecasts.
// Weather context never declares official CDOT road closures or Traction/Chain Law activations.
const { fetchI70CorridorStatus } = require('../lib/i70-corridor.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const payload = await fetchI70CorridorStatus();
    if (payload.weatherSignal?.signal === 'UNAVAILABLE') {
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(502).json({
        ...payload,
        error: 'Colorado NWS mountain corridor feeds are temporarily unavailable. Verify live CDOT status at COtrip.org.',
      });
    }
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=1200');
    return res.status(200).json(payload);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'Colorado NWS mountain corridor feeds are temporarily unavailable. Verify live CDOT status at COtrip.org.',
    });
  }
};
