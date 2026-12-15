// Shared logic for Michigan Snow Totals. The same file runs in the browser
// (window.SnowCore) and in the API and tests (require). Nothing here fetches
// or models anything: it ranks, filters, locates and words official reports.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SnowCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOUR = 3600e3;
  var WINDOWS = ['24h', '48h', '72h', '168h'];
  var WINDOW_HOURS = { '24h': 24, '48h': 48, '72h': 72, '168h': 168 };
  var WINDOW_LABEL = { yesterday: 'yesterday’s reports', '24h': 'the last 24 hours', '48h': 'since midnight yesterday', '72h': 'the last 72 hours', '168h': 'the last 7 days' };

  // Nine regions covering all 83 counties, named the way Michigan people talk
  // about the state. The snow-belt regions share their county lists with the
  // snowmobile tool (lib/snowmobile/regions.mjs) so a region hand-off lands on
  // the same ground; tests keep the two from drifting.
  var REGIONS = [
    { id: 'keweenaw', label: 'Keweenaw & Copper Country', counties: ['Houghton', 'Keweenaw', 'Ontonagon', 'Baraga'],
      trails: [{ href: '/snowmobile/regions/keweenaw-copper-country.html', label: 'Keweenaw snowmobile conditions' }] },
    { id: 'central-western-up', label: 'Central & Western U.P.', counties: ['Marquette', 'Dickinson', 'Iron', 'Delta', 'Menominee', 'Gogebic'],
      trails: [{ href: '/snowmobile/regions/central-western-up.html', label: 'Central and Western U.P. snowmobile conditions' }] },
    { id: 'eastern-up', label: 'Eastern U.P.', counties: ['Chippewa', 'Mackinac', 'Luce', 'Schoolcraft', 'Alger'],
      trails: [{ href: '/snowmobile/regions/eastern-up.html', label: 'Eastern U.P. snowmobile conditions' }] },
    { id: 'northwest-lower', label: 'Northwest Lower Michigan', counties: ['Emmet', 'Charlevoix', 'Antrim', 'Leelanau', 'Benzie', 'Grand Traverse', 'Kalkaska', 'Manistee', 'Wexford', 'Missaukee'],
      trails: [{ href: '/snowmobile/regions/northwest-michigan.html', label: 'Northwest Michigan snowmobile conditions' }, { href: '/snowmobile/regions/west-michigan.html', label: 'Cadillac and Manistee area snowmobile conditions' }] },
    { id: 'northeast-lower', label: 'Northeast Lower & Gaylord', counties: ['Cheboygan', 'Presque Isle', 'Montmorency', 'Otsego', 'Crawford', 'Oscoda', 'Alpena', 'Alcona', 'Roscommon', 'Ogemaw', 'Iosco'],
      trails: [{ href: '/snowmobile/regions/grayling-gaylord.html', label: 'Grayling and Gaylord snowmobile conditions' }, { href: '/snowmobile/regions/northeast-sunrise.html', label: 'Sunrise Side snowmobile conditions' }] },
    { id: 'west-michigan', label: 'West Michigan', counties: ['Mason', 'Lake', 'Oceana', 'Newaygo', 'Osceola', 'Muskegon', 'Mecosta', 'Ottawa', 'Kent', 'Montcalm', 'Ionia', 'Allegan', 'Barry'],
      trails: [{ href: '/snowmobile/regions/west-michigan.html', label: 'Lake, Newaygo and Oceana snowmobile conditions' }] },
    { id: 'southwest', label: 'Southwest Michigan', counties: ['Van Buren', 'Kalamazoo', 'Calhoun', 'Berrien', 'Cass', 'St. Joseph', 'Branch'], trails: [] },
    { id: 'mid-thumb', label: 'Mid-Michigan & the Thumb', counties: ['Clare', 'Gladwin', 'Arenac', 'Isabella', 'Midland', 'Bay', 'Gratiot', 'Saginaw', 'Tuscola', 'Huron', 'Sanilac', 'Clinton', 'Shiawassee', 'Genesee', 'Lapeer', 'Eaton', 'Ingham'], trails: [] },
    { id: 'southeast', label: 'Southeast Michigan', counties: ['Livingston', 'Oakland', 'Macomb', 'St. Clair', 'Washtenaw', 'Wayne', 'Jackson', 'Hillsdale', 'Lenawee', 'Monroe'], trails: [] }
  ];

  function normCounty(c) { return String(c || '').toLowerCase().replace(/\bsaint\b/g, 'st').replace(/[^a-z]/g, ''); }
  var COUNTY_REGION = {};
  REGIONS.forEach(function (r) { r.counties.forEach(function (c) { COUNTY_REGION[normCounty(c)] = r.id; }); });
  function regionOf(county) { return COUNTY_REGION[normCounty(county)] || null; }
  function regionById(id) {
    if (id === 'upper-peninsula') return {id:id, label:'the Upper Peninsula', trails:[]};
    for (var i = 0; i < REGIONS.length; i++) if (REGIONS[i].id === id) return REGIONS[i]; return null; }

  // IEM passes the NWS source field through with inconsistent casing.
  var SOURCES = {
    cocorahs: 'CoCoRaHS observer', coopobserver: 'Co-op observer', trainedspotter: 'Trained spotter', public: 'Public report',
    officialnwsobs: 'NWS observation', nwsemployee: 'NWS employee', broadcastmedia: 'Broadcast media', emergencymngr: 'Emergency manager',
    amateurradio: 'Amateur radio', lawenforcement: 'Law enforcement', socialmedia: 'Social media', countyofficial: 'County official',
    departmentofhighways: 'Road department', firedeptrescue: 'Fire department', mesonet: 'Mesonet station', asos: 'Airport weather station'
  };
  function sourceLabel(s) {
    var k = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
    if (SOURCES[k]) return SOURCES[k];
    var t = String(s || '').trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : 'Unknown source';
  }
  function countyLabel(c) {
    var t = String(c || '').trim();
    if (/^[A-Z]{3}\d{3}$/.test(t)) return 'on the Great Lakes';
    return t ? t + ' County' : '';
  }

  // Place keys: spotters update the same place through a storm, so each place ranks once.
  function placeKey(r) { return (r.place + '|' + r.county).toLowerCase(); }
  function largestPerPlace(reports) {
    var best = new Map();
    reports.forEach(function (r) {
      var k = placeKey(r), prior = best.get(k);
      if (!prior || r.inches > prior.inches || (r.inches === prior.inches && r.reportedAt > prior.reportedAt)) best.set(k, r);
    });
    return Array.from(best.values()).sort(function (a, b) { return b.inches - a.inches || b.reportedAt.localeCompare(a.reportedAt); });
  }
  // Calendar dates and midnights in Michigan (Eastern) time, DST-safe.
  function detroitDate(ms) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  }
  function detroitMidnight(dateStr) {
    var guess = Date.parse(dateStr + 'T05:00:00Z');
    var hour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', hour: '2-digit', hourCycle: 'h23' }).format(new Date(guess));
    return guess - (+hour) * HOUR;
  }
  // "Since yesterday" starts at midnight yesterday, Eastern time, not 48 hours back:
  // at 10 a.m. Tuesday it covers Monday and Tuesday morning, never Sunday.
  function windowStart(win, nowMs) {
    if (win === '48h' || win === 'yesterday') return detroitMidnight(detroitDate(detroitMidnight(detroitDate(nowMs)) - HOUR));
    return nowMs - (WINDOW_HOURS[win] || 24) * HOUR;
  }
  function inWindow(reports, win, nowMs) {
    var start = typeof win === 'number' ? nowMs - win * HOUR : windowStart(win, nowMs);
    if (win === 'yesterday') {
      var end = detroitMidnight(detroitDate(nowMs));
      return reports.filter(function (r) { var t = Date.parse(r.reportedAt); return t >= start && t < end; });
    }
    return reports.filter(function (r) { var t = Date.parse(r.reportedAt); return t >= start && t <= nowMs + HOUR; });
  }
  function rowsFor(reports, win, nowMs) { return largestPerPlace(inWindow(reports, win, nowMs)); }

  function byRegion(rows) {
    return REGIONS.map(function (r) {
      var mine = rows.filter(function (x) { return x.region === r.id; });
      return { id: r.id, label: r.label, places: mine.length, largest: mine[0] || null };
    });
  }

  // ---- Finding a town ----
  var DIR = '(?:n|nne|ne|ene|e|ese|se|sse|s|ssw|sw|wsw|w|wnw|nw|nnw)';
  var OFFSET = new RegExp('^\\d+(?:\\.\\d+)?\\s+' + DIR + '\\s+');
  function normName(s) {
    return String(s || '').toLowerCase().replace(/\bsaint\b/g, 'st').replace(/\bmount\b/g, 'mt').replace(/\bsault ste\b/g, 'sault st')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // "4 NE Negaunee" is a report near Negaunee.
  function baseTown(place) { return normName(place).replace(OFFSET, ''); }
  // "4 WSW Bates" is NWS shorthand for 4 miles west-southwest of Bates.
  function prettyPlace(place) {
    var m = /^(\d+(?:\.\d+)?)\s+([NSEW]{1,3})\s+(.+)$/i.exec(String(place || '').trim());
    return m ? m[1] + ' mi ' + m[2].toUpperCase() + ' of ' + m[3] : String(place || '');
  }
  function cleanQuery(q) { return normName(q).replace(/\s+(mi|michigan)(\s+\d{5})?$/, '').trim(); }

  function milesBetween(lat1, lon1, lat2, lon2) {
    var R = 3958.8, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function compass(lat1, lon1, lat2, lon2) {
    var rad = Math.PI / 180, y = Math.sin((lon2 - lon1) * rad) * Math.cos(lat2 * rad);
    var x = Math.cos(lat1 * rad) * Math.sin(lat2 * rad) - Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos((lon2 - lon1) * rad);
    var deg = (Math.atan2(y, x) / rad + 360) % 360;
    return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
  }
  function nearest(lat, lon, rows, n, maxMiles) {
    return rows.map(function (r) { return { row: r, miles: milesBetween(lat, lon, r.lat, r.lon), dir: compass(lat, lon, r.lat, r.lon) }; })
      .filter(function (x) { return !maxMiles || x.miles <= maxMiles; })
      .sort(function (a, b) { return a.miles - b.miles; })
      .slice(0, n || 3);
  }
  // places: [[name, lat, lon, kind]] from the Census gazetteer (kind 'p' place, 'c' county).
  function placeLabel(p) { return p[3] === 't' ? p[0] + ' Township' + (p[4] ? ', ' + p[4] + ' County' : '') : p[3] === 'c' ? p[0] + ' County' : p[0]; }
  function lookupPlace(q, places) {
    if (!places || !q) return null;
    var exact = null, prefixes = [];
    for (var i = 0; i < places.length; i++) {
      var p = places[i], n = normName(p[0]);
      if (n === q) { if (!exact || p[3] === 'p') exact = p; }
      else if (q.length >= 3 && n.indexOf(q) === 0 && p[3] !== 'c') prefixes.push(p);
    }
    var hit = exact || (prefixes.length === 1 ? prefixes[0] : null);
    if (!hit) return prefixes.length ? { choices: prefixes.slice(0, 8).map(placeLabel) } : null;
    return { name: placeLabel(hit), lat: hit[1], lon: hit[2], kind: hit[3] };
  }

  // Answers "how much snow did <town> get?" from the rows of one window.
  function findTown(query, rows, places, opts) {
    var q = cleanQuery(query);
    var radius = (opts && opts.radius) || 25;
    if (!q) return { kind: 'empty' };
    var countyQ = q.replace(/\s+(county|co)$/, '');
    var isCountyAsk = /\s(county|co)$/.test(q);
    var place = isCountyAsk ? lookupPlace(countyQ, (places || []).filter(function (p) { return p[3] === 'c'; })) : lookupPlace(q, places);
    if (place && place.choices) {
      var named = rows.filter(function (r) { return baseTown(r.place) === q; });
      if (!named.length) return { kind: 'choose', label: query, choices: place.choices };
      place = null;
    }
    // Two towns can share a name (Bear Lake, Sand Lake): a report counts as the
    // town's own only when it is within 15 miles of the town the gazetteer found.
    var own = isCountyAsk ? [] : rows.filter(function (r) {
      return baseTown(r.place) === q && (!place || place.kind === 'c' || milesBetween(place.lat, place.lon, r.lat, r.lon) <= 15);
    });
    if (own.length) {
      return { kind: 'town', label: titleCase(q), rows: own, place: place,
        nearby: place ? nearest(place.lat, place.lon, rows.filter(function (r) { return own.indexOf(r) < 0; }), 3, radius) : [] };
    }
    var inCounty = rows.filter(function (r) { return normCounty(r.county) === countyQ.replace(/ /g, ''); });
    if (isCountyAsk || (inCounty.length && (!place || place.kind === 'c'))) {
      return { kind: 'county', label: titleCase(countyQ) + ' County', rows: inCounty, place: place && place.kind === 'c' ? place : null };
    }
    if (place) return { kind: 'nearby', label: place.name, place: place, nearby: nearest(place.lat, place.lon, rows, 3, radius), radius: radius };
    var partial = rows.filter(function (r) { return baseTown(r.place).indexOf(q) === 0; });
    var towns = {}; partial.forEach(function (r) { towns[baseTown(r.place)] = true; });
    if (Object.keys(towns).length === 1) return { kind: 'town', label: titleCase(Object.keys(towns)[0]), rows: partial, nearby: [] };
    if (partial.length) return { kind: 'choose', label: query, choices: Object.keys(towns).slice(0, 8).map(titleCase) };
    return { kind: 'unknown', label: query };
  }
  function titleCase(s) { return String(s).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }

  // ---- Wording ----
  function inches(n) { return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + ' in.'; }
  function relTime(iso, nowMs) {
    var mins = Math.round((nowMs - Date.parse(iso)) / 60000);
    if (mins < 60) return mins <= 1 ? 'just now' : mins + ' min ago';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + ' hr ago';
    var days = Math.round(hrs / 24);
    return days === 1 ? '1 day ago' : days + ' days ago';
  }
  function when(iso) {
    return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Detroit', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  // The U.P. combines the three existing, non-overlapping county groups.
  function matchesRegion(region, id) {
    if (region === 'upper-peninsula') return ['keweenaw','central-western-up','eastern-up'].indexOf(id) >= 0;
    return !region || region === id;
  }

  // Public reference points from /api/lake-effect?list=1. Link to a named
  // regional comparison only. Proximity cannot place a town inside a band.
  var SNOWBELTS = [
    ['mi-keweenaw','Keweenaw Peninsula',47.12,-88.57],
    ['mi-marquette','Marquette snowbelt',46.54,-87.4],
    ['mi-paradise','Eastern U.P.',46.63,-85.04],
    ['mi-gaylord','Gaylord / Boyne country',45.03,-84.67],
    ['mi-traverse','Traverse City / Kalkaska',44.77,-85.62],
    ['mi-grand-rapids','West Michigan snowbelt',42.96,-85.67],
    ['mi-benton-harbor','Southwest Michigan',42.12,-86.45]
  ];
  function forecastTown(result, places) {
    var p = result && result.place;
    if (!p || !/^(town|nearby)$/.test(result.kind) || p.kind !== 'p' || !p.name ||
        !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || p.lat < 41 || p.lat > 49 || p.lon < -91 || p.lon > -82) return null;
    // The older report lookup can return the last of two exact matches.
    // Never choose a point forecast silently for a shared municipal name.
    if (!Array.isArray(places) || places.filter(function (r) {
      return r[3] === 'p' && normName(r[0]) === normName(p.name);
    }).length !== 1) return null;
    var nearest = null, limit = 35;
    SNOWBELTS.forEach(function (belt) {
      var miles = milesBetween(p.lat, p.lon, belt[2], belt[3]);
      if (miles <= limit) { nearest = { id: belt[0], name: belt[1] }; limit = miles; }
    });
    return { name: p.name, lat: p.lat.toFixed(2), lon: p.lon.toFixed(2), belt: nearest };
  }

  // ACIS daily snow depth cannot be inferred from a storm report or forecast.
  // Only today's dated depth can fill the local summary. Yesterday is on the map.
  function stationDepth(packet, place, now) {
    var date = detroitDate(now), checked = Date.parse(packet && packet.checked);
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon) ||
        !Number.isFinite(checked) || checked > now + 300000 || now - checked >= 3 * HOUR ||
        !Array.isArray(packet.dates) || packet.dates[1] !== date || !Array.isArray(packet.rows)) return null;
    var valid = packet.rows.filter(function (r) {
      if (!r || typeof r.name !== 'string' || !r.name.trim() ||
          !Number.isFinite(r.lat) || !Number.isFinite(r.lon) || !Array.isArray(r.days) || !Array.isArray(r.days[1])) return false;
      var depth = r.days[1][0];
      return depth === 'T' || (Number.isFinite(depth) && depth >= 0 && depth <= 300);
    });
    var found = nearest(place.lat, place.lon, valid, 1, 25)[0];
    if (!found) return {date: date, reading: null};
    return {date: date, reading: found.row.days[1][0], name: found.row.name, miles: found.miles};
  }

  // This is a view of the same NWS timeline, never a new snowfall model.
  function forecastSummary(d, town, now) {
    var updated = Date.parse(d && d.forecastUpdated), loc = d && d.location;
    if (!town || !loc || !Number.isFinite(updated) || updated > now || now - updated >= 12 * HOUR ||
        !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude) ||
        Math.abs(loc.latitude - town.lat) > .015 || Math.abs(loc.longitude - town.lon) > .015 ||
        !Array.isArray(d.hours) || !d.hours.length || typeof d.headline !== 'string' || !d.headline.trim()) return null;
    var first = Date.parse(d.hours[0] && d.hours[0].t);
    if (!Number.isFinite(first) || first > now + HOUR || first + 2 * HOUR <= now) return null;
    var end = Math.min(updated + 12 * HOUR, first + 2 * HOUR);
    var storm = d.storm, peak = null;
    if (storm) {
      var from = Date.parse(storm.start), to = Date.parse(storm.end);
      if (!(from < to && to > now) || !Number.isFinite(storm.totalIn) || storm.totalIn < 0) return null;
      end = Math.min(end, to);
      var h = storm.heaviest;
      if (h && Date.parse(h.from) >= from && Date.parse(h.from) < Date.parse(h.to) &&
          Date.parse(h.to) <= to && Date.parse(h.to) > now && h.inches > 0) {
        var sameDay = detroitDate(Date.parse(h.from)) === detroitDate(Date.parse(h.to));
        var until = sameDay ? new Date(h.to).toLocaleTimeString('en-US', {timeZone:'America/Detroit', hour:'numeric', minute:'2-digit'}) : when(h.to);
        peak = when(h.from) + ' – ' + until + ' ET';
        end = Math.min(end, Date.parse(h.to));
      }
    } else if (storm !== null) return null;
    return { headline: d.headline, peak: peak, updated: when(d.forecastUpdated) + ' ET', expires: end,
      status: storm ? 'storm' : 'no_window', partial: d.degraded === true };
  }

  function shareUrl(base, state) {
    var u = new URL(base);
    u.search = '';
    if (state.town) u.searchParams.set('town', state.town);
    if (state.window && state.window !== '24h') u.searchParams.set('window', state.window);
    if (state.region) u.searchParams.set('region', state.region);
    return u.toString();
  }
  function shareText(row) {
    return prettyPlace(row.place) + ', Michigan: ' + inches(row.inches) + ' of snow reported (' + (row.measured ? 'measured' : 'estimated') + ', ' +
      sourceLabel(row.source) + ') at ' + when(row.reportedAt) + ' ET. Official National Weather Service reports:';
  }
  function parseParams(search) {
    var p = new URLSearchParams(search || '');
    var win = p.get('window');
    var region = p.get('region');
    return {
      town: (p.get('town') || '').slice(0, 60),
      window: win === 'yesterday' || WINDOWS.indexOf(win) >= 0 ? win : null,
      region: regionById(region) ? region : null
    };
  }

  // ---- Season so far from NOAA ACIS daily snowfall ----
  function seasonStart(date) {
    var y = date.getUTCFullYear(), m = date.getUTCMonth() + 1;
    return (m >= 7 ? y : y - 1) + '-07-01';
  }
  function seasonLabel(start) { var y = +start.slice(0, 4); return y + '-' + String(y + 1).slice(2); }
  function acisValue(v) {
    if (v === 'M' || v == null) return null;
    if (v === 'T') return 0;
    var n = parseFloat(String(v).replace(/[A-Z]$/i, ''));
    return Number.isFinite(n) ? n : null;
  }
  // rows: [[date, snow, normal], ...]
  function seasonStation(rows) {
    var total = 0, normal = 0, missing = 0, snowDays = 0, first = null, biggest = null, normalKnown = true;
    rows.forEach(function (row) {
      var v = acisValue(row[1]), nv = acisValue(row[2]);
      // A missing July day cannot hide snow; only days in the snow season count against completeness.
      if (v == null) { if (nv == null || nv > 0) missing += 1; }
      else {
        total += v;
        if (v >= 0.1) { snowDays += 1; if (!first) first = { date: row[0], inches: v }; }
        if (!biggest || v > biggest.inches) biggest = { date: row[0], inches: v };
      }
      if (nv == null) normalKnown = false; else normal += nv;
    });
    total = Math.round(total * 10) / 10;
    normal = normalKnown ? Math.round(normal * 10) / 10 : null;
    // Under 2 in. of normal (early season) a percentage swings wildly on a single dusting.
    var complete = missing <= 5;
    return {
      total: total, normal: normal, missing: missing, days: rows.length, complete: complete, snowDays: snowDays,
      first: first, biggest: biggest && biggest.inches > 0 ? biggest : null,
      pctOfNormal: complete && normal != null && normal >= 2 ? Math.round((total / normal) * 100) : null,
      pctNote: !complete ? 'incomplete' : normal == null ? 'no normal' : normal < 2 ? 'too early' : missing ? missing + ' day' + (missing === 1 ? '' : 's') + ' missing' : ''
    };
  }

  // What the nearest climate station says about a place: this season, the usual
  // first snow and last winter. This is the whole answer before the first storm.
  function stationContext(lat, lon, seasonPayload, maxMiles) {
    if (!seasonPayload || lat == null) return null;
    var cur = seasonPayload.season, last = (seasonPayload.lastSeason && seasonPayload.lastSeason.stations) || [];
    var pool = cur && cur.stations && cur.stations.length ? cur.stations : last;
    var best = null;
    pool.forEach(function (st) { var mi = milesBetween(lat, lon, st.lat, st.lon); if (!best || mi < best.miles) best = { st: st, miles: mi }; });
    if (!best || best.miles > (maxMiles || 60)) return null;
    var id = best.st.id, lastRow = null;
    last.forEach(function (st) { if (st.id === id) lastRow = st; });
    var withFirst = (cur && cur.stations || []).filter(function (st) { return st.firstSnowNormal; })
      .map(function (st) { return { st: st, miles: milesBetween(lat, lon, st.lat, st.lon) }; }).sort(function (a, b) { return a.miles - b.miles; })[0];
    var localTotal = Number.isFinite(best.st.total) && best.st.total >= 0 ? best.st.total : null;
    var localAnySnow = localTotal != null && localTotal >= 0.1 ? true
      : localTotal === 0 && best.st.complete === true && best.st.missing === 0 ? false : null;
    return {
      station: best.st.name, miles: best.miles, dir: compass(lat, lon, best.st.lat, best.st.lon),
      season: cur && cur.stations && cur.stations.length ? { label: cur.label, anySnow: localAnySnow, total: localTotal, complete: best.st.complete === true, missing: best.st.missing, pctOfNormal: best.st.complete === true ? best.st.pctOfNormal : null, first: localAnySnow === true ? best.st.first || null : null } : null,
      firstSnowNormal: withFirst && withFirst.miles <= (maxMiles || 60) ? { station: withFirst.st.name, median: withFirst.st.firstSnowNormal } : null,
      lastSeason: lastRow ? { label: seasonPayload.lastSeason.label, total: lastRow.total, pctOfNormal: lastRow.pctOfNormal } : null
    };
  }

  // ---- My towns: saved on the visitor's device only ----
  // Up to five towns, most recently checked first. Each keeps the time of the
  // archive the visitor last saw, so a return visit can say what is new.
  var TOWNS_MAX = 5;
  var SINCE_MIN_MS = 30 * 60e3;
  var SINCE_MAX_MS = 168 * HOUR; // the API keeps 7 days of reports
  function townKey(t) { return cleanQuery(t); }
  function isoOrNull(v) { return typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null; }
  function parseTowns(raw) {
    var list;
    try { list = JSON.parse(raw || '[]'); } catch (_) { return []; }
    if (!Array.isArray(list)) return [];
    var seen = {}, out = [];
    list.forEach(function (x) {
      var town = x && typeof x.town === 'string' ? x.town.trim().slice(0, 60) : '';
      var k = townKey(town);
      if (!k || seen[k] || out.length >= TOWNS_MAX) return;
      seen[k] = true;
      out.push({ town: town, lastCheckedAt: isoOrNull(x.lastCheckedAt) });
    });
    return out;
  }
  function townEntry(list, town) {
    var k = townKey(town);
    for (var i = 0; i < (list || []).length; i++) if (townKey(list[i].town) === k) return list[i];
    return null;
  }
  function addTown(list, town) {
    town = String(town || '').trim().slice(0, 60);
    var k = townKey(town);
    if (!k) return (list || []).slice();
    var prev = townEntry(list, town);
    var rest = (list || []).filter(function (x) { return townKey(x.town) !== k; });
    return [{ town: town, lastCheckedAt: prev ? prev.lastCheckedAt : null }].concat(rest).slice(0, TOWNS_MAX);
  }
  function removeTown(list, town) { var k = townKey(town); return (list || []).filter(function (x) { return townKey(x.town) !== k; }); }
  function markChecked(list, town, iso) {
    var k = townKey(town);
    return (list || []).map(function (x) { return townKey(x.town) === k ? { town: x.town, lastCheckedAt: isoOrNull(iso) } : x; });
  }

  // What changed for one town since the visitor last checked. Reports are
  // dated observations, so this only counts new reports; it never forecasts.
  function changeSince(town, reports, places, sinceIso, nowMs) {
    var since = Date.parse(sinceIso);
    if (!townKey(town) || !Number.isFinite(since) || !Number.isFinite(nowMs)) return null;
    var age = nowMs - since;
    if (age < SINCE_MIN_MS) return null;
    if (age > SINCE_MAX_MS) return { status: 'beyond', sinceIso: sinceIso };
    var fresh = (reports || []).filter(function (r) { var t = Date.parse(r.reportedAt); return t > since && t <= nowMs + HOUR; });
    var label = titleCase(cleanQuery(town));
    var askKind = /\s(county|co)$/.test(cleanQuery(town)) ? 'county' : 'town';
    if (!fresh.length) return { status: 'none', kind: askKind, label: label, sinceIso: sinceIso };
    var res = findTown(town, largestPerPlace(fresh), places);
    var rows = res.kind === 'town' || res.kind === 'county' ? res.rows
      : res.kind === 'nearby' ? res.nearby.map(function (n) { return n.row; }) : null;
    if (!rows) return res.kind === 'unknown' && places ? { status: 'none', kind: askKind, label: label, sinceIso: sinceIso } : null;
    rows = rows.slice().sort(function (a, b) { return b.inches - a.inches; });
    return { status: rows.length ? 'new' : 'none', kind: res.kind, label: res.label || label, count: rows.length, top: rows[0] || null, sinceIso: sinceIso };
  }
  function sinceText(ch) {
    if (!ch) return '';
    if (ch.status === 'beyond') return 'Your last check here was more than 7 days ago, longer than this report archive keeps. These are the latest reports.';
    var where = (ch.kind === 'county' ? 'in ' : 'near ') + ch.label;
    var w = when(ch.sinceIso) + ' ET';
    if (ch.status === 'none') return 'No new snow reports ' + where + ' since you last checked ' + w + '.';
    var at = prettyPlace(ch.top.place);
    if (ch.count === 1) return 'New since you last checked ' + w + ': ' + inches(ch.top.inches) + ' reported at ' + at +
      (at.toLowerCase().indexOf(ch.label.toLowerCase()) === 0 ? '' : ', ' + where) + '.';
    return 'New since you last checked ' + w + ': snow reported at ' + ch.count + ' places ' + where +
      ', the largest ' + inches(ch.top.inches) + ' at ' + at + '.';
  }

  return {
    matchesRegion: matchesRegion, forecastSummary: forecastSummary, forecastTown: forecastTown, stationDepth: stationDepth,
    stationContext: stationContext,
    HOUR: HOUR, WINDOWS: WINDOWS, WINDOW_HOURS: WINDOW_HOURS, WINDOW_LABEL: WINDOW_LABEL, REGIONS: REGIONS,
    regionOf: regionOf, regionById: regionById, normCounty: normCounty, sourceLabel: sourceLabel, countyLabel: countyLabel,
    largestPerPlace: largestPerPlace, inWindow: inWindow, rowsFor: rowsFor, byRegion: byRegion, windowStart: windowStart, detroitDate: detroitDate, detroitMidnight: detroitMidnight,
    normName: normName, baseTown: baseTown, prettyPlace: prettyPlace, cleanQuery: cleanQuery, milesBetween: milesBetween, compass: compass,
    nearest: nearest, lookupPlace: lookupPlace, findTown: findTown,
    inches: inches, relTime: relTime, when: when, shareUrl: shareUrl, shareText: shareText, parseParams: parseParams,
    seasonStart: seasonStart, seasonLabel: seasonLabel, acisValue: acisValue, seasonStation: seasonStation,
    TOWNS_MAX: TOWNS_MAX, parseTowns: parseTowns, townEntry: townEntry, addTown: addTown, removeTown: removeTown, markChecked: markChecked,
    changeSince: changeSince, sinceText: sinceText
  };
});
