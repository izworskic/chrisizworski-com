// Live Snoqualmie Pass (I-90) & Stevens Pass (US-2) NWS Cascade weather endpoint.
// Queries free public-domain NOAA/NWS stations (KSMP, KELN), zones (WAZ303, WAZ302), and SEW forecasts.
// Weather context never declares WSDOT pass closures or chain-control activations.
const { fetchSnoqualmiePassStatus } = require('../lib/snoqualmie-pass.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const payload = await fetchSnoqualmiePassStatus();
    if (payload.weatherSignal?.signal === 'UNAVAILABLE') {
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(502).json({
        ...payload,
        error: 'Cascade NWS feeds are temporarily unavailable. Verify live status on WSDOT Mountain Passes.',
      });
    }
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=180, stale-while-revalidate=600');
    return res.status(200).json(payload);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'Cascade NWS feeds are temporarily unavailable. Verify live status on WSDOT Mountain Passes.',
    });
  }
};
