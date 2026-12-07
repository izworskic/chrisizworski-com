// Michigan Snow Totals: the two-week snow OUTLOOK, kept apart from the observed
// reports in snow-totals-core.js. This is a model forecast (ECMWF ensemble),
// never a report. The same file runs in the browser (window.SnowOutlook) and in
// the API and tests (require).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SnowOutlook = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FIELDS = ['ge1', 'ge6', 'p10', 'p50', 'p90'];
  var MAX_RUN_AGE_HOURS = 42;
  var SEARCH_RINGS = 2; // nearest land grid point within 0.5 degree
  // The only windows the page shows, in this order, each ending exactly step hours after the run.
  var WINDOWS = [{ id: 'd7', step: 168 }, { id: 'd15', step: 360 }];
  // A run can't be published before it starts; allow a little clock skew and nothing more.
  var MAX_FUTURE_MS = 30 * 60e3;
  var ISO_RUN = /^\d{4}-\d{2}-\d{2}T(?:00|12):00:00Z$/;
  var ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

  // Run time and window end dates must agree with each other. Throws on anything else.
  function checkRun(p) {
    var t = typeof p.run === 'string' && ISO_RUN.test(p.run) ? Date.parse(p.run) : NaN;
    if (!Number.isFinite(t)) throw new Error('outlook run time is not a 00z or 12z UTC time');
    var w = p.windows;
    if (!Array.isArray(w) || w.length !== WINDOWS.length) throw new Error('outlook windows must be d7 and d15');
    WINDOWS.forEach(function (want, n) {
      var got = w[n] || {};
      if (got.id !== want.id || got.step_hours !== want.step) throw new Error('outlook window ' + (n + 1) + ' must be ' + want.id + ' at ' + want.step + ' h');
      var end = typeof got.ends === 'string' && ISO_TIME.test(got.ends) ? Date.parse(got.ends) : NaN;
      if (end !== t + want.step * 3600e3) throw new Error('outlook window ' + want.id + ' end date does not match the run');
    });
    if (!(Number.isInteger(p.members) && p.members > 0 && p.members <= 100)) throw new Error('outlook member count missing');
    return t;
  }

  // 'ok', 'future_run' or 'stale_run' for a run time against the clock.
  function runAge(run, nowMs) {
    var t = typeof run === 'string' && ISO_RUN.test(run) ? Date.parse(run) : NaN;
    if (!Number.isFinite(t) || !Number.isFinite(nowMs)) return 'stale_run';
    if (t - nowMs > MAX_FUTURE_MS) return 'future_run';
    return (nowMs - t) / 3600e3 <= MAX_RUN_AGE_HOURS ? 'ok' : 'stale_run';
  }

  function decodeText(text, alphabet, nullChar) {
    var map = {}, out = new Array(text.length), i;
    for (i = 0; i < alphabet.length; i++) map[alphabet[i]] = i;
    for (i = 0; i < text.length; i++) out[i] = text[i] === nullChar || !(text[i] in map) ? null : map[text[i]];
    return out;
  }

  // Published file -> grid with plain integer arrays. Throws on a malformed file.
  function decodePayload(p) {
    if (!p || p.schema !== 'mi-ecmwf-ens-snowfall/1' || p.status !== 'ok') throw new Error('unexpected outlook schema');
    checkRun(p);
    var g = p.grid, enc = p.encoding || {}, n = g && g.nlat * g.nlon;
    if (!n || typeof enc.alphabet !== 'string' || typeof enc.null !== 'string') throw new Error('outlook grid missing');
    var fields = {};
    (p.windows || []).forEach(function (w) {
      var src = p.fields && p.fields[w.id];
      if (!src) throw new Error('outlook window ' + w.id + ' missing');
      fields[w.id] = {};
      FIELDS.forEach(function (k) {
        if (typeof src[k] !== 'string' || src[k].length !== n) throw new Error('outlook field ' + w.id + '.' + k + ' has the wrong size');
        fields[w.id][k] = decodeText(src[k], enc.alphabet, enc.null);
      });
    });
    return { north: g.north, south: g.south, west: g.west, east: g.east, dlat: g.dlat, dlon: g.dlon, nlat: g.nlat, nlon: g.nlon, cap: enc.max, fields: fields };
  }

  function miles(lat1, lon1, lat2, lon2) {
    var r = Math.PI / 180, dl = (lat2 - lat1) * r, dn = (lon2 - lon1) * r;
    var x = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 3958.7613 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  // The nearest land grid point's numbers for every window, or null outside the grid.
  function at(grid, lat, lon) {
    lat = Number(lat); lon = Number(lon);
    if (!grid || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    var half = grid.dlat / 2;
    if (lat > grid.north + half || lat < grid.south - half || lon < grid.west - half || lon > grid.east + half) return null;
    var ids = Object.keys(grid.fields);
    if (!ids.length) return null;
    var probe = grid.fields[ids[0]].ge1;
    var j0 = Math.round((grid.north - lat) / grid.dlat), i0 = Math.round((lon - grid.west) / grid.dlon);
    // Compare every land point within SEARCH_RINGS. A point two cells away along a
    // short longitude step can be nearer in miles than a diagonal one cell away.
    var best = null;
    for (var j = j0 - SEARCH_RINGS; j <= j0 + SEARCH_RINGS; j++) for (var i = i0 - SEARCH_RINGS; i <= i0 + SEARCH_RINGS; i++) {
      if (j < 0 || i < 0 || j >= grid.nlat || i >= grid.nlon) continue;
      var k = j * grid.nlon + i;
      if (probe[k] == null) continue;
      var plat = grid.north - j * grid.dlat, plon = grid.west + i * grid.dlon, d = miles(lat, lon, plat, plon);
      if (!best || d < best.miles) best = { k: k, lat: plat, lon: plon, miles: d };
    }
    if (!best) return null;
    var out = { point: { lat: best.lat, lon: best.lon, miles: Math.round(best.miles * 10) / 10 } };
    ids.forEach(function (id) {
      var f = grid.fields[id], o = {};
      FIELDS.forEach(function (key) { o[key] = f[key][best.k]; });
      out[id] = o;
    });
    return out;
  }

  function isFresh(view, nowMs) {
    return Boolean(view && view.available === true && runAge(view.run, nowMs) === 'ok');
  }

  function amount(w, cap) {
    if (!w) return '';
    var hi = w.p90 >= cap ? w.p90 + '+' : String(w.p90);
    return w.p10 === w.p90 ? 'about ' + w.p50 + ' in.' : w.p10 + ' to ' + hi + ' in.';
  }

  // "31 of 50 runs bring 1 in.+ by Sat, Dec 12 (most runs 0 to 5 in.)"
  function windowText(w, members, endLabel, cap) {
    if (!w) return '';
    return w.ge1 + ' of ' + members + ' runs bring 1 in. or more by ' + endLabel + ' (most runs ' + amount(w, cap) + ')' +
      (w.ge6 ? ', ' + w.ge6 + ' bring 6 in. or more' : '');
  }

  return { FIELDS: FIELDS, WINDOWS: WINDOWS, MAX_RUN_AGE_HOURS: MAX_RUN_AGE_HOURS, MAX_FUTURE_MS: MAX_FUTURE_MS, checkRun: checkRun, runAge: runAge, decodePayload: decodePayload, at: at, isFresh: isFresh, amount: amount, windowText: windowText, miles: miles };
});
