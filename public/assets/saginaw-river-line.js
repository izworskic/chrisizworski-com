(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./saginaw-ship-evidence.js'), require('./ais-movement.js'));
  else root.SaginawRiverLine = factory(root.SaginawShipEvidence, root.GreatLakesAisEvidence);
})(typeof window === 'object' ? window : this, function (evidence, ais) {
  'use strict';

  // River miles come from 33 CFR 117.647 (U.S. Coast Guard drawbridge rules), measured from the mouth.
  // The USACE channel line in corridor.json starts about 0.45 km upriver of mile 0: published coordinates
  // for Independence, Liberty and Veterans Memorial project 0.47, 0.43 and 0.44 km short of their CFR miles.
  const KM_PER_MILE = 1.609344, CHANNEL_START_KM = 0.45;
  // Types and charted closed clearances: NOAA U.S. Coast Pilot 6, chapter 10 (Nov 22, 2026).
  const BRIDGES = Object.freeze([
    {id: 'lake-state', name: 'Lake State Railway Bridge', mile: 3.10, kind: 'rail', type: 'Swing span', clearanceFt: 7},
    {id: 'independence', name: 'Independence Bridge', mile: 3.88, kind: 'road', type: 'Bascule', clearanceFt: 22, recreational: 'half-hour'},
    {id: 'cmr', name: 'Central Michigan Railroad Bridge', mile: 4.94, kind: 'rail', type: 'Swing span', clearanceFt: 8},
    {id: 'liberty', name: 'Liberty Street Bridge', mile: 4.99, kind: 'road', type: 'Bascule', clearanceFt: 25, recreational: 'quarter-hour'},
    {id: 'veterans', name: 'Veterans Memorial Bridge', mile: 5.60, kind: 'road', type: 'Bascule', clearanceFt: 15, recreational: 'half-hour'},
    {id: 'lafayette', name: 'Lafayette Street Bridge', mile: 6.78, kind: 'road', type: 'Bascule', clearanceFt: 20, recreational: 'quarter-hour'}
  ]);
  const SAGINAW_DESTINATION = /\b(SAGINAW|BAY\s*CITY|ESSEXVILLE|CARROLLTON|ZILWAUKEE)\b/i;
  const BAY_BOX = {south: 43.55, north: 44.35, west: -84.15, east: -83.25};
  const STOP_KNOTS = 0.5, DOCK_RADIUS_KM = 0.35;

  const round2 = x => Math.round(x * 100) / 100;
  const mileFromKm = km => round2((km + CHANNEL_START_KM) / KM_PER_MILE);
  const kmFromMile = mile => mile * KM_PER_MILE - CHANNEL_START_KM;
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const angle = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };

  function model(data) {
    const c = evidence.corridor(data);
    const pts = data.channel;
    // Point on the channel line at a given channel km, for drawing bridge markers from CFR miles.
    const cum = [0];
    const sep = (a, b) => Math.hypot((a[1] - b[1]) * 80.57, (a[0] - b[0]) * 111.19);
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + sep(pts[i - 1], pts[i]));
    function pointAtKm(km) {
      const k = Math.max(0, Math.min(cum.at(-1), km));
      let i = 1; while (i < cum.length - 1 && cum[i] < k) i++;
      const f = cum[i] === cum[i - 1] ? 0 : (k - cum[i - 1]) / (cum[i] - cum[i - 1]);
      return [0, 1].map(j => Math.round((pts[i - 1][j] + f * (pts[i][j] - pts[i - 1][j])) * 1e6) / 1e6);
    }

    const docks = data.docks.map(d => ({kind: 'dock', name: d.name, point: d.point, mile: mileFromKm(c.locate(d.point).km)}));
    const parks = data.viewpoints.map(v => ({kind: 'park', id: v.id, name: v.name, point: v.point, mile: mileFromKm(c.locate(v.point).km)}));
    const bridges = BRIDGES.map(b => ({...b, kind: 'bridge', point: pointAtKm(kmFromMile(b.mile))}));
    const stops = [...bridges, ...docks, ...parks].sort((a, b) => a.mile - b.mile);
    const endMile = mileFromKm(cum.at(-1));

    function onRiver(v, now) {
      if (!finite(v?.lat) || !finite(v?.lon) || !/^\d{9}$/.test(String(v?.mmsi))) return null;
      const t = ais.utcMs(v.seen), age = now - t;
      if (!Number.isFinite(t) || age < 0 || age > ais.MAX_AGE_MS) return null;
      const loc = c.locate([v.lat, v.lon]);
      if (!loc || loc.offset > 0.24) return null;
      const mile = mileFromKm(loc.km), speed = finite(v.speedKnots) && v.speedKnots >= 0 && v.speedKnots < 102.2 ? v.speedKnots : null;
      const course = finite(v.course) && v.course >= 0 && v.course < 360 ? v.course : null;
      let direction = 'unknown';
      if (age > 15 * 60000) direction = 'unknown';
      else if (speed !== null && speed <= STOP_KNOTS) direction = 'stopped';
      else if (speed !== null && course !== null) {
        const d = angle(course, loc.bearing);
        direction = d <= 60 ? 'upriver' : d >= 120 ? 'downriver' : 'unknown';
      }
      const nearDock = direction === 'stopped' ? docks.map(d => ({d, gap: Math.abs(c.locate(d.point).km - loc.km)})).filter(x => x.gap <= DOCK_RADIUS_KM).sort((a, b) => a.gap - b.gap)[0]?.d.name ?? null : null;
      const ahead = direction === 'upriver' ? bridges.filter(b => b.mile > mile) : direction === 'downriver' ? bridges.filter(b => b.mile < mile).reverse() : [];
      const parksAhead = direction === 'upriver' ? parks.filter(p => p.mile > mile) : direction === 'downriver' ? parks.filter(p => p.mile < mile).reverse() : [];
      return {mmsi: String(v.mmsi), name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 60) : 'Unnamed vessel',
        shipType: Number.isInteger(v.shipType) ? v.shipType : null, lengthMeters: finite(v.lengthMeters) ? v.lengthMeters : null,
        mile, speed, course, direction, nearDock, ageMinutes: Math.floor(age / 60000), seen: v.seen, point: [v.lat, v.lon],
        destination: typeof v.destination === 'string' ? v.destination.trim().slice(0, 40) : '',
        bridgesAhead: ahead, nextBridge: ahead[0] || null, nextBridgeMiles: ahead[0] ? round2(Math.abs(ahead[0].mile - mile)) : null,
        parksAhead, reachesDowntown: mile >= parks.find(p => p.id === 'wenonah').mile};
    }

    function inBay(v, now) {
      if (!finite(v?.lat) || !finite(v?.lon)) return false;
      const t = ais.utcMs(v.seen), age = now - t;
      if (!Number.isFinite(t) || age < 0 || age > ais.MAX_AGE_MS) return false;
      return v.lat >= BAY_BOX.south && v.lat <= BAY_BOX.north && v.lon >= BAY_BOX.west && v.lon <= BAY_BOX.east;
    }

    // Splits a feed into ships on the river, ships in Saginaw Bay that report a Saginaw River destination, and the rest of the bay.
    function classify(vessels, now) {
      const latest = ais.latestReports(Array.isArray(vessels) ? vessels : []);
      const river = [], inbound = [], bay = [];
      for (const v of latest) {
        const r = onRiver(v, now);
        if (r) { river.push(r); continue; }
        if (!inBay(v, now)) continue;
        const entry = {mmsi: String(v.mmsi), name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 60) : 'Unnamed vessel',
          destination: typeof v.destination === 'string' ? v.destination.trim().slice(0, 40) : '', speed: finite(v.speedKnots) ? v.speedKnots : null,
          ageMinutes: Math.floor((now - ais.utcMs(v.seen)) / 60000), point: [v.lat, v.lon]};
        (SAGINAW_DESTINATION.test(entry.destination) ? inbound : bay).push(entry);
      }
      river.sort((a, b) => a.mile - b.mile);
      return {river, inbound, bay};
    }

    return Object.freeze({stops, bridges, docks, parks, endMile, classify, onRiver, mileFromKm});
  }

  // Detroit local calendar date and clock for a UTC instant.
  function localParts(now) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'America/Detroit', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'})
      .formatToParts(new Date(now)).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
    return {year: +parts.year, month: +parts.month, day: +parts.day, weekday: parts.weekday, minutes: (+parts.hour % 24) * 60 + +parts.minute};
  }

  // Standing rule only. Temporary restrictions are listed independently; holiday and live status aren't inferred.
  // USCG District 9 BNM 0156-26, November 16, 2026, checked December 4.
  function lafayetteNotice(now) {
    const p = localParts(now), day = p.year * 10000 + p.month * 100 + p.day;
    if (day >= 20261201 && day <= 20261231) return 'Lafayette Street Bridge: the Coast Guard lists a 3-hour notice requirement for openings, December 1–31, 2026.';
    if (day >= 20270101 && day <= 20270327) return 'Lafayette Street Bridge: the Coast Guard lists no openings for masted navigation, January 1–March 27, 2027. Check the latest notice.';
    return null;
  }
  function bridgeRules(now) {
    const p = localParts(now), md = p.month * 100 + p.day;
    if (md >= 101 && md <= 331) return {season: 'winter-notice', headline: 'Standing winter rule: 12 hours’ advance notice',
      detail: 'The standing January 1–March 31 rule for these six bridges calls for at least 12 hours’ advance notice. Temporary Coast Guard restrictions can supersede it.'};
    const weekday = !['Sat', 'Sun'].includes(p.weekday), recSeason = md >= 415 && md <= 1101, recHours = p.minutes >= 390 && p.minutes < 1140;
    if (recSeason && weekday && recHours) return {season: 'recreational-schedule', headline: 'Standing weekday daytime rule, except federal holidays',
      detail: 'Weekdays from 6:30 a.m. to 7 p.m., April 15 to November 1 (federal holidays excepted), recreational boats get Independence and Veterans Memorial openings within three minutes of the hour and half-hour, and Liberty and Lafayette openings within three minutes of the quarter and three-quarter hour. Commercial ships are not held to that schedule.'};
    return {season: 'on-signal', headline: 'Standing rule: open on signal unless a notice says otherwise',
      detail: 'The standard opening rule is on signal outside the winter notice period and the weekday recreational timetable. Check Coast Guard notices for current exceptions.'};
  }

  return Object.freeze({KM_PER_MILE, CHANNEL_START_KM, BRIDGES, SAGINAW_DESTINATION, model, bridgeRules, lafayetteNotice, localParts});
});
