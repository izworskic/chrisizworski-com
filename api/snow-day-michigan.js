// Michigan Snow Day Map API: snow day odds for the next school morning in about
// fifty Michigan towns, computed together and cached at the edge for 15 minutes,
// so traffic does not multiply upstream calls. NWS forecast and alerts, NOAA
// snowfall normals; no key, no storage.
const {snowDayMany} = require('../lib/snow-day.cjs');
const {towns} = require('../data/snow-day/michigan-towns.json');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({error: 'Method not allowed'});
  }
  try {
    const body = await snowDayMany(towns, 'MI');
    const ok = body.towns.filter(t => !t.unavailable).length;
    if (!ok) throw new Error('NO_TOWNS');
    body.checkedAt = new Date().toISOString();
    res.setHeader('Cache-Control', ok === towns.length ? 'public, s-maxage=900, stale-while-revalidate=1800' : 'public, s-maxage=120, stale-while-revalidate=600');
    return res.status(200).json(body);
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({error: 'The National Weather Service forecasts are not available right now'});
  }
};
