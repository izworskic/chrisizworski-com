'use strict';
// Michigan Rockhounding conditions: keyless government reads per refresh, cached at
// the edge. Wind for each beach: the past three days observed at the nearest NWS
// station, the next three from the NWS gridpoint forecast (both public domain; the
// Open-Meteo free API used before is for non-commercial sites only). Plus NDBC
// latest observations and NWS active alerts for Michigan land and lake zones.
const doc = require('../data/rockhounding/michigan-hunt-sites.json');
const {assessAll, parseLatestObs, RANK} = require('../lib/rockhounding/hunt-conditions.cjs');
const gov = require('../lib/gov-weather.cjs');

const UA = 'ChrisIzworskiRockhounding/1.0 (+https://chrisizworski.com/michigan-rockhounding/)';
const NDBC = 'https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt';
const NWS = 'https://api.weather.gov/alerts/active?area=MI,LS,LM,LH';

const SITE_CONCURRENCY = 15; // every site at once, so the 20 s function budget is not spent waiting in line
const SITE_DEADLINE_MS = 15000;
function sitePoint(site) { return site.shore ? [site.shore.lat, site.shore.lon] : site.pin; }

// One continuous hourly series per site, in the shape the engine reads:
// observed hours up to now, forecast hours after. A site without enough observed
// hours gets no series at all, so a storm load is never computed from a partial past.
async function siteWeather(site, {fetchFn, now}) {
  // The beach's shore point first, then its map pin: a point right at the water
  // can fall outside the NWS land grid or have no station with enough hours.
  const points = [sitePoint(site), site.pin].filter((p, i, a) => p && a.findIndex(q => q && q[0] === p[0] && q[1] === p[1]) === i);
  for (const [lat, lon] of points) {
    const result = await siteWeatherAt(lat, lon, {fetchFn, now}).catch(() => null);
    if (result) return result;
  }
  return null;
}

async function siteWeatherAt(lat, lon, {fetchFn, now}) {
  const [obs, fc] = await Promise.allSettled([
    gov.observedHourly(lat, lon, {hours: 72, minHours: 54, tries: 3, requireVector: true, fetchFn, now}),
    gov.grid(lat, lon, {fetchFn, now})
  ]);
  if (obs.status !== 'fulfilled' || !obs.value) return null;
  const past = obs.value.rows;
  const lastPast = past.length ? past[past.length - 1].t : now;
  const future = fc.status === 'fulfilled'
    ? gov.hourlyFromGrid(fc.value.props, lastPast + gov.HOUR, now + 72 * gov.HOUR).filter(h => h.t > lastPast)
    : [];
  const rows = past.concat(future);
  const calmDir = r => (r.windMph === 0 && r.dirDeg === null ? 0 : r.dirDeg);
  const today = gov.localDate(now);
  const days = [0, 1, 2, 3].map(i => gov.sunTimes(gov.addDays(today, i), lat, lon));
  return {
    station: {id: obs.value.station.id, name: obs.value.station.name, km: obs.value.station.km},
    forecast: fc.status === 'fulfilled',
    hourly: {
      time: rows.map(r => Math.round(r.t / 1000)),
      wind_speed_10m: rows.map(r => r.windMph),
      wind_direction_10m: rows.map(calmDir),
      wind_gusts_10m: rows.map(r => r.gustMph),
      precipitation: rows.map(r => r.precipIn),
      temperature_2m: rows.map(r => r.tempF)
    },
    daily: {
      sunrise: days.map(d => d.sunrise == null ? null : Math.round(d.sunrise / 1000)),
      sunset: days.map(d => d.sunset == null ? null : Math.round(d.sunset / 1000))
    }
  };
}

async function weatherAll(fetchFn, now) {
  const rows = await gov.mapLimit(doc.sites, SITE_CONCURRENCY, site => gov.withDeadline(siteWeather(site, {fetchFn, now}), SITE_DEADLINE_MS));
  return rows.map(r => (r.status === 'fulfilled' ? r.value : null));
}

async function getJSON(fetchFn, url, accept, ms) {
  const res = await fetchFn(url, {headers: {'User-Agent': UA, Accept: accept}, signal: AbortSignal.timeout(ms)});
  if (!res?.ok) throw new Error('upstream ' + (res?.status || 'error'));
  return res.json();
}
async function getText(fetchFn, url, ms) {
  const res = await fetchFn(url, {headers: {'User-Agent': UA}, signal: AbortSignal.timeout(ms)});
  if (!res?.ok) throw new Error('upstream ' + (res?.status || 'error'));
  const body = await res.text();
  if (body.length > 3_000_000) throw new Error('oversized');
  return body;
}

async function report({fetchFn = fetch, now = Date.now()} = {}) {
  const nowS = Math.floor(now / 1000);
  const [w, b, a] = await Promise.allSettled([
    weatherAll(fetchFn, now),
    getText(fetchFn, NDBC, 8000),
    getJSON(fetchFn, NWS, 'application/geo+json', 8000)
  ]);
  const perSite = w.status === 'fulfilled' ? w.value : doc.sites.map(() => null);
  const shoreSites = doc.sites.filter(s => !s.inland).length;
  const covered = doc.sites.filter((s, i) => !s.inland && perSite[i]).length;
  // Wind counts as live when most shoreline sites have observed hours behind them.
  const weather = covered >= Math.ceil(shoreSites / 2) ? perSite : null;
  const buoys = b.status === 'fulfilled' ? parseLatestObs(b.value) : {};
  const alerts = a.status === 'fulfilled' ? a.value : null;
  const sites = assessAll(doc, {weather: perSite, alerts, buoys, nowS}).map((site, i) => (perSite[i]
    ? {...site, windSource: {station: perSite[i].station.id, stationName: perSite[i].station.name, stationKm: perSite[i].station.km, forecast: perSite[i].forecast}}
    : site));
  const ranked = sites.map(s => s.id).sort((x, y) => {
    const sx = sites.find(s => s.id === x), sy = sites.find(s => s.id === y);
    return (RANK[sx.verdict.code] - RANK[sy.verdict.code]) || ((sy.storm?.load72 || 0) - (sx.storm?.load72 || 0));
  });
  return {
    generatedAt: new Date(now).toISOString(),
    sources: {
      wind: {status: weather ? 'live' : 'unavailable', label: 'NWS station wind (past 3 days) and NWS forecast (next 3)', url: 'https://www.weather.gov/documentation/services-web-api', sitesWithWind: covered, shoreSites},
      buoys: {status: b.status === 'fulfilled' ? 'live' : 'unavailable', label: 'NOAA NDBC latest observations', url: 'https://www.ndbc.noaa.gov/'},
      alerts: {status: alerts ? 'live' : 'unavailable', label: 'NWS active alerts for Michigan land and lake zones', url: 'https://www.weather.gov/'}
    },
    ranked,
    sites
  };
}

async function handler(req, res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({error: 'GET or HEAD only'});
  }
  try {
    const body = await report();
    const live = body.sources.wind.status === 'live';
    res.setHeader('Cache-Control', live ? 'public, s-maxage=1800, stale-while-revalidate=3600' : 'public, s-maxage=120');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).json(body);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({error: 'Conditions temporarily unavailable'});
  }
}
module.exports = handler;
module.exports._test = {report, siteWeather};
