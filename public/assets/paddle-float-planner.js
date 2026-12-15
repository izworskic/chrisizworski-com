/* Paddle float planner, piece three of the paddling engine (2026-12-13).
 * For a put-in: every take-out downstream on the same river, river miles, dams, weirs and
 * waterfalls in between, float time as a range, and the latest start that finishes by sunset.
 * Uses the weekly floats.json from the paddle-sites-data branch and, when given, the river read
 * from paddle-river-read.js. Runs in the browser; no Vercel function.
 * Pace: 2 to 3 mph. The National Park Service's published Ozark float times average about
 * 2.3 mph, and it notes that higher water increases speed and danger; no fixed adjustment
 * is applied for flow, the range just says which end to expect. Not a boating-safety rating. */
(function (root) {
  'use strict';
  const FLOATS_URL = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/paddle-sites-data/paddle-sites/floats.json';
  const KM_PER_MILE = 1.609344;
  const PACE = { fast: 3, slow: 2 };
  const RAD = Math.PI / 180;

  // Sunset by the standard sunrise equation (solar disc top at -0.833°). Good to a minute or two.
  function sunset(lat, lon, date = new Date()) {
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    const noonUtc = Date.parse(ymd + 'T17:00:00Z'); // about local solar noon in Michigan
    const jd = noonUtc / 86400000 + 2440587.5;
    const n = Math.floor(jd - 2451545.0 + 0.0008);
    const jStar = n - lon / 360;
    const M = ((357.5291 + 0.98560028 * jStar) % 360 + 360) % 360;
    const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
    const L = (M + C + 180 + 102.9372) % 360;
    const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD);
    const dec = Math.asin(Math.sin(L * RAD) * Math.sin(23.4397 * RAD));
    const cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec));
    if (cosW < -1 || cosW > 1) return null;
    const jSet = jTransit + Math.acos(cosW) / RAD / 360;
    return new Date((jSet - 2440587.5) * 86400000);
  }

  const HAZARD = {
    dam: 'Dam: take out above it and carry around, or end the trip there.',
    weir: 'Weir: low-head drops can trap a boat; take out above it.',
    waterfall: 'Waterfall: take out above it.',
  };

  function flowNote(read) {
    const k = read?.band?.key;
    if (k === 'very-high') return 'Unusually high for the date: expect the fast end, and more danger from downed trees and dams.';
    if (k === 'high') return 'Above the typical range: expect the faster end of the time range.';
    if (k === 'low' || k === 'very-low') return 'Below the typical range: expect the slower end, with shallow riffles.';
    if (k === 'typical') return 'Within the typical range for the date.';
    if (k === 'ice') return 'Ice is affecting the gauge; check the river before you go.';
    return 'No current flow comparison for this river.';
  }

  const round1 = (x) => Math.round(x * 10) / 10;

  // put-in: a site from sites.json; entry: floats[putIn.id]; sitesById: id -> site.
  function planFloats({ putIn, entry, sitesById = {}, read = null, now = new Date() }) {
    if (!putIn || !entry || !Array.isArray(entry.legs)) return { river: null, legs: [], sunset: null, flowNote: flowNote(read) };
    const set = sunset(putIn.lat, putIn.lon, now);
    const legs = entry.legs.map((leg) => {
      const miles = round1(leg.km / KM_PER_MILE);
      const hours = { fast: round1(miles / PACE.fast), slow: round1(miles / PACE.slow) };
      const latestStart = set ? new Date(set.getTime() - hours.slow * 3600000) : null;
      const to = sitesById[leg.to] ?? { id: leg.to };
      return {
        to: leg.to,
        name: to.name ?? null,
        kind: to.kind ?? null,
        publicAccess: to.publicAccess ?? 'unknown',
        miles,
        hours,
        latestStart,
        fitsDaylight: latestStart ? latestStart.getTime() > now.getTime() : null,
        hazards: (leg.hazards ?? []).map((h) => ({ kind: h.kind, name: h.name ?? null, miles: round1(h.km / KM_PER_MILE), advice: HAZARD[h.kind] ?? 'Hazard: take out above it.' })),
      };
    });
    return { river: entry.river ?? null, computedAt: entry.computedAt ?? null, sunset: set, legs, flowNote: flowNote(read), pace: '2 to 3 mph', disclaimer: 'River miles follow OpenStreetMap river lines; times are a 2 to 3 mph range, not a promise. Downed trees, private land and portage trails are not mapped here. Not a boating-safety rating.' };
  }

  function geometryBucket(id) { let n=0; for (const c of String(id)) n=(Math.imul(n,31)+c.charCodeAt(0))>>>0; return String(n%32).padStart(2,'0'); }
  function distanceKm(a,b) {
    const dLat=(b[0]-a[0])*RAD, dLon=(b[1]-a[1])*RAD;
    const h=Math.sin(dLat/2)**2 + Math.cos(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.sin(dLon/2)**2;
    return 12742*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  }
  // Never draw a trace with stale route identity, invalid coordinates, disconnected
  // endpoints or inconsistent distance. The caller keeps the two endpoint markers.
  function selectedGeometry(payload, putIn, takeOut, entry, leg) {
    if (payload?.schema !== 'paddle-float-geometry/v1' || payload.source !== 'OpenStreetMap' || !putIn || !takeOut || !entry?.computedAt || !leg || leg.to !== takeOut.id) return null;
    const route=payload.routes?.[putIn.id], end=route?.ends?.[takeOut.id];
    if (!route || route.computedAt !== entry.computedAt || !end || end.km !== leg.km || !Number.isFinite(leg.km) || leg.km <= 0 || !Array.isArray(route.points) || route.points.length > 20000 || !Number.isInteger(end.end) || end.end < 1 || end.end >= route.points.length) return null;
    const points=route.points.slice(0,end.end+1);
    if (!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=40&&p[0]<=49&&p[1]>=-91&&p[1]<=-81)) return null;
    if (![putIn.lat,putIn.lon,takeOut.lat,takeOut.lon].every(Number.isFinite)) return null;
    if (distanceKm(points[0],[putIn.lat,putIn.lon])>0.16 || distanceKm(points[points.length-1],[takeOut.lat,takeOut.lon])>0.16) return null;
    let total=0; for(let i=1;i<points.length;i++) total+=distanceKm(points[i-1],points[i]);
    if (Math.abs(total-leg.km)>Math.max(.15,leg.km*.025)) return null;
    return points;
  }
  const api = { FLOATS_URL, PACE, sunset, planFloats, flowNote, geometryBucket, selectedGeometry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PaddleFloatPlanner = api;
})(typeof window !== 'undefined' ? window : globalThis);
