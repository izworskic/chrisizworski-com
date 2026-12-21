'use strict';

// Single multiplexed FieldState Real-Time Outdoor Intelligence API gateway.
// Powers 6 non-weather outdoor decision tools via 1 CDN-cached Vercel function (vercel-cost-guard compliant).

const { reservoir, river, coastal, wildfire } = require('../lib/fieldstate');

const ALLOWED_DOMAINS = new Set(['reservoir', 'river', 'tidepool', 'shellfish', 'beach-driving', 'wildfire']);

module.exports = async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');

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
      const id = String(q.id ?? 'lake-powell');
      if (!reservoir.RESERVOIRS.some(r => r.id === id)) return res.status(400).json({ error: 'Unknown reservoir' });
      const draft = String(q.draft || 'bass');
      if (id === 'lake-powell' && q.access === 'v1') {
        const { fetchPowell } = require('../lib/fieldstate/powell-access');
        const [depth, operator] = await Promise.all([
          reservoir.fetchLiveReservoir(id, draft).catch(() => null), fetchPowell()
        ]);
        if (!depth || depth.status === 'UNAVAILABLE') {
          return res.status(502).json({ engine: 'fieldstate-v2', domain, reservoirId: id,
            error: 'Lake level unavailable', operator,
            ramps: reservoir.RESERVOIRS.find(r => r.id === id).ramps.map(({ facility, name }) => ({ facility, name })) });
        }
        // The legacy ramp codes and counts describe depth only. Access varies
        // by vessel and the visitor chooses that class locally.
        payload = { ...depth, depthStatus: depth.status, depthHeadline: depth.headline,
          status: depth.status === 'NO-GO' ? 'NO-GO' : 'CAUTION',
          headline: 'Check NPS access for your vessel and the estimated depth separately.', operator };
      } else {
        payload = await reservoir.fetchLiveReservoir(id, draft);
      }
    } else if (domain === 'river') {
      const id = String(q.id ?? '');
      if (!river.RIVERS.some(r => r.id === id)) return res.status(400).json({ error: 'Choose a listed river' });
      const craft = String(q.craft || 'tube');
      const customMiles = q.miles ? Number(q.miles) : null;
      const launchHourLocal = q.launch ? Number(q.launch) : 11;
      payload = await river.fetchLiveRiver(id, { craft, customMiles, launchHourLocal });
    } else if (domain === 'tidepool' || domain === 'shellfish' || domain === 'beach-driving') {
      const id = String(q.id || '');
      if (domain === 'tidepool' && !coastal.TIDEPOOL_SPOTS.some(s => s.id === id)) {
        return res.status(400).json({ error:'Choose a listed tidepool' });
      }
      if (domain === 'beach-driving' && !coastal.BEACH_DRIVING_SPOTS.some(s => s.id === id)) {
        return res.status(400).json({ error: 'Choose a listed beach' });
      }
      if (domain === 'tidepool' && process.env.TIDEPOOL_WINDOWS === 'off') {
        return res.status(503).json({ error:'Check official NOAA predictions directly' });
      }
      if (domain === 'tidepool' && q.v !== '2.3') {
        // The retired script interprets missing measurements as zero and
        // treats the final prediction as a crossing deadline.
        return res.status(409).json({ error:'Refresh the tidepool page for current predictions' });
      }
      payload = await coastal.fetchLiveCoastal(domain, id);
      if (domain === 'tidepool') {
        if (payload.status === 'UNAVAILABLE' && !payload.calendar.length && !payload.hasHourly) {
          return res.status(502).json({ error:'Hourly predictions incomplete for both days' });
        }
        // The legacy offset comparison is for regression checks only.
        if (payload.nextWindow) delete payload.nextWindow.minAdjFt;
        const ttl = Math.max(0, Math.floor((payload.expiresMs-Date.now())/1000));
        const seconds = Math.min(ttl, payload.days.some(d=>d.state==='unknown') || payload.observedFt==null ? 60 : 600);
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage='+seconds+', must-revalidate');
        return res.status(200).json({engine:'fieldstate-v2',domain,checkedAt:new Date().toISOString(),...payload});
      }
    } else if (domain === 'wildfire') {
      const parkId = String(q.id ?? 'yosemite-ca');
      if (q.zip != null || !wildfire.PARK_HUBS.some(p => p.id === parkId)) {
        return res.status(400).json({ error: 'Choose a listed park or resolve the location first' });
      }
      const lat = q.lat == null ? null : String(q.lat).trim() ? Number(q.lat) : NaN;
      const lon = q.lon == null ? null : String(q.lon).trim() ? Number(q.lon) : NaN;
      const label = q.label ? String(q.label).slice(0, 80) : null;
      if ((lat !== null || lon !== null) && (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 72 || Math.abs(lon) > 180)) {
        return res.status(400).json({ error: 'Invalid lat/lon coordinates' });
      }
      payload = await wildfire.fetchLiveWildfireSmoke({ parkId, lat, lon, label });
    }
    if (domain !== 'tidepool' && domain !== 'shellfish' && payload.status === 'UNAVAILABLE') {
      // V2.2 can show a valid zero without a trip estimate. Older clients
      // require the error path or they will try to render a missing trip.
      if (domain === 'river' && q.v === '2.2' && payload.cfs === 0) {
        return res.status(200).json({ engine: 'fieldstate-v2', domain,
          checkedAt: new Date().toISOString(), ...payload });
      }
      return res.status(502).json({ engine: 'fieldstate-v2', domain, error: payload.headline });
    }
    // A stale cache hit must not prolong an alert check or a gauge's useful life.
    if (payload.alertStatus || domain === 'reservoir') {
      let seconds = payload.alertStatus === 'unavailable' ? 60 : 600;
      if (payload.operator) {
        const ttl = Math.floor((Date.parse(payload.operator.validUntil) - Date.now()) / 1000);
        seconds = Math.min(seconds, ['reported', 'partial'].includes(payload.operator.state)
          && Number.isFinite(ttl) ? Math.max(0, ttl) : 60);
      }
      if (payload.dataAgeMinutes != null && !payload.isStale) {
        seconds = Math.min(seconds, Math.max(0, Math.floor((Date.parse(payload.observedAt) + 4 * 3600000 - Date.now()) / 1000)));
      }
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + seconds + ', must-revalidate');
    } else {
      res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800');
    }
    return res.status(200).json({
      engine: 'fieldstate-v2',
      domain,
      checkedAt: new Date().toISOString(),
      ...payload,
    });
  } catch (err) {
    return res.status(502).json({
      engine: 'fieldstate-v2',
      domain,
      error: 'Upstream federal sensor temporarily unavailable',
      detail: err && err.message ? err.message : 'Unknown error',
    });
  }
};
