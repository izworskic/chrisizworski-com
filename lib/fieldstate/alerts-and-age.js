'use strict';

// null means the check failed. Only a valid response can return an empty list.
// Keep every matching event so a later warning can still override an advisory.
async function fetchNwsAlerts(lat, lon, patterns = [], fetchImpl = global.fetch) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  try {
    const url = `https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`;
    const resp = await fetchImpl(url, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'chrisizworski.com/fieldstate-v2 (contact@chrisizworski.com)', Accept: 'application/geo+json' },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!Array.isArray(data?.features) || (data.type && data.type !== 'FeatureCollection')) return null;
    const rx = patterns.length ? new RegExp(patterns.join('|'), 'i') : null;
    const matches = [];
    let incomplete = Boolean(data.pagination?.next);
    for (const feature of data.features) {
      const p = feature?.properties;
      if (typeof p?.event !== 'string' || !p.event.trim()) {
        incomplete = true;
        continue;
      }
      const event = p.event.trim();
      const headline = typeof p.headline === 'string' ? p.headline : event;
      if (!rx || rx.test(event) || rx.test(headline)) {
        matches.push({ event, severity: p.severity || 'Unknown', headline, expires: p.expires || null });
      }
    }
    // A known warning still matters even if another row is damaged.
    return incomplete && !matches.length ? null : matches;
  } catch {
    return null;
  }
}

// Keep the v2 response's array for existing clients. Eligibility comes from
// alertStatus. "none" only covers the hazards selected for this tool and point.
function alertEvidence(result) {
  if (!Array.isArray(result)) return { alertStatus: 'unavailable', alerts: [] };
  return { alertStatus: result.length ? 'active' : 'none', alerts: result };
}

function observationTime(value) {
  if (typeof value !== 'string') return null;
  const stamp = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(stamp)) return null;
  const ms = Date.parse(stamp);
  if (!Number.isFinite(ms)) return null;
  // Date.parse rolls invalid dates such as February 30 into the following month.
  const date = stamp.slice(0, 10);
  return new Date(date).toISOString().slice(0, 10) === date ? ms : null;
}

function computeAgeMinutes(value, nowMs = Date.now()) {
  const ms = observationTime(value);
  if (ms === null || !Number.isFinite(nowMs) || ms > nowMs) return null;
  return Math.ceil((nowMs - ms) / 60000);
}

module.exports = { fetchNwsAlerts, alertEvidence, observationTime, computeAgeMinutes };
