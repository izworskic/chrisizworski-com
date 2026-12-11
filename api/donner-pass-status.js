// Live I-80 Donner Pass & US-50 Echo Summit NWS weather context endpoint.
// Queries public-domain NOAA/NWS stations (KBLU, KTVL), zones (CAZ133, CAZ136, NVZ002), and STO forecasts.
// Weather context never declares Caltrans R1/R2/R3 chain control or highway closures.
const { fetchDonnerPassStatus } = require('../lib/donner-pass.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const payload = await fetchDonnerPassStatus();
    if (payload.weatherSignal?.signal === 'UNAVAILABLE') {
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(502).json({
        ...payload,
        error: 'Sierra Nevada NWS feeds are temporarily unavailable. Verify live I-80 chain controls on Caltrans QuickMap.',
      });
    }
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=1200');
    return res.status(200).json(payload);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'Sierra Nevada NWS feeds are temporarily unavailable. Verify live I-80 chain controls on Caltrans QuickMap.',
    });
  }
};
