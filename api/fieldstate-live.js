'use strict';

// Single multiplexed FieldState Real-Time Outdoor Intelligence API gateway.
// Powers 6 non-weather outdoor decision tools via 1 CDN-cached Vercel function (vercel-cost-guard compliant).

const { reservoir, river, coastal, wildfire } = require('../lib/fieldstate');

const ALLOWED_DOMAINS = new Set(['reservoir', 'river', 'tidepool', 'shellfish', 'beach-driving', 'wildfire']);

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800');

  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = req.query || {};
  const domain = String(q.domain || '').trim().toLowerCase();
  if (!ALLOWED_DOMAINS.has(domain)) {
    return res.status(400).json({
      error: 'Invalid or missing domain parameter',
      allowed: [...ALLOWED_DOMAINS],
    });
  }

  try {
    let payload;
    if (domain === 'reservoir') {
      const id = String(q.id || 'lake-powell');
      const draft = String(q.draft || 'bass');
      payload = await reservoir.fetchLiveReservoir(id, draft);
    } else if (domain === 'river') {
      const id = String(q.id || 'guadalupe-tx');
      const craft = String(q.craft || 'tube');
      const customMiles = q.miles ? Number(q.miles) : null;
      const launchHourLocal = q.launch ? Number(q.launch) : 11;
      payload = await river.fetchLiveRiver(id, { craft, customMiles, launchHourLocal });
    } else if (domain === 'tidepool' || domain === 'shellfish' || domain === 'beach-driving') {
      const id = String(q.id || '');
      payload = await coastal.fetchLiveCoastal(domain, id);
    } else if (domain === 'wildfire') {
      const parkId = String(q.id || 'yosemite-ca');
      const lat = q.lat !== undefined ? Number(q.lat) : null;
      const lon = q.lon !== undefined ? Number(q.lon) : null;
      const label = q.label ? String(q.label).slice(0, 80) : null;
      if ((lat !== null || lon !== null) && (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 72 || Math.abs(lon) > 180)) {
        return res.status(400).json({ error: 'Invalid lat/lon coordinates' });
      }
      payload = await wildfire.fetchLiveWildfireSmoke({ parkId, lat, lon, label });
    }
    return res.status(200).json({
      engine: 'fieldstate-v1',
      domain,
      checkedAt: new Date().toISOString(),
      ...payload,
    });
  } catch (err) {
    return res.status(502).json({
      engine: 'fieldstate-v1',
      domain,
      error: 'Upstream federal sensor temporarily unavailable',
      detail: err && err.message ? err.message : 'Unknown error',
    });
  }
};
