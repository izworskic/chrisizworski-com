'use strict';

// Live NWS Active Hazard Alert helper + Source-Age Staleness Guard (Python Intelligence OS / Experience OS Gate 1).
// Never lets stale sensor data or active NWS Flood / Coastal Flood / High Surf / Red Flag warnings silently read "GO".

async function fetchNwsAlerts(lat, lon, patterns = [], fetchImpl = global.fetch) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
  try {
    const url = `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`;
    const resp = await fetchImpl(url, {
      headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2 (contact@chrisizworski.com)', Accept: 'application/geo+json' },
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    const feats = Array.isArray(data.features) ? data.features : [];
    const rx = patterns.length ? new RegExp(patterns.join('|'), 'i') : null;
    return feats
      .map((f) => ({
        event: f.properties?.event || 'Weather Alert',
        severity: f.properties?.severity || 'Unknown',
        headline: f.properties?.headline || f.properties?.event || '',
        expires: f.properties?.expires || null,
      }))
      .filter((a) => !rx || rx.test(a.event) || rx.test(a.headline))
      .slice(0, 4);
  } catch {
    return [];
  }
}

function computeAgeMinutes(isoOrLocalTs, nowMs = Date.now()) {
  if (!isoOrLocalTs) return null;
  const s = String(isoOrLocalTs).trim();
  // NOAA local timestamp "YYYY-MM-DD HH:MM" lacks timezone; treat ISO with offset/Z cleanly
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(s)) {
    const ms = Date.parse(s);
    if (Number.isFinite(ms)) return Math.max(0, Math.round((nowMs - ms) / 60000));
  }
  return null;
}

module.exports = { fetchNwsAlerts, computeAgeMinutes };
