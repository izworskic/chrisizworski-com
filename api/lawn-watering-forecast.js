// Live 7-day NWS quantitative precipitation & high-temperature forecast for U.S. lawn watering timing.
// Queries free public-domain NOAA/NWS gridpoint forecastGridData.
const { fetchLawnWateringForecast } = require('../lib/lawn-watering.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const lat = Number(req.query?.lat);
  const lon = Number(req.query?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 18 || lat > 72 || lon < -180 || lon > -65) {
    return res.status(400).json({ error: 'Valid U.S. latitude and longitude coordinates are required.' });
  }

  try {
    const data = await fetchLawnWateringForecast(lat, lon);
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600');
    return res.status(200).json(data);
  } catch {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    return res.status(502).json({
      error: 'NWS 7-day rainfall forecast is temporarily unavailable for this coordinate.',
    });
  }
};
