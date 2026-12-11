// Daylight core: sunrise, sunset and day length from the NOAA solar equations
// (Meeus), accurate to about a minute between the polar circles, with local
// dates and times in any IANA time zone. No network, no dependencies. Works in
// the browser (window.DaylightCore) and in Node (require) for tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DaylightCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RAD = Math.PI / 180, DAY = 86400000;

  function sunAt(ms) {
    var T = (ms / DAY + 2440587.5 - 2451545) / 36525;
    var L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
    var M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    var e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    var C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
    var omega = 125.04 - 1934.136 * T;
    var lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
    var eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    var eps = eps0 + 0.00256 * Math.cos(omega * RAD);
    var decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));
    var y = Math.pow(Math.tan(eps * RAD / 2), 2);
    var eot = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) -
      0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
    return {decl: decl, eot: eot};
  }

  // Hour angle in degrees for the standard -0.833 degree sunrise, or null at polar night/day.
  function hourAngle(lat, decl) {
    var c = (Math.cos(90.833 * RAD) - Math.sin(lat * RAD) * Math.sin(decl)) / (Math.cos(lat * RAD) * Math.cos(decl));
    if (c >= 1) return {polar: 'night'};
    if (c <= -1) return {polar: 'day'};
    return {ha: Math.acos(c) / RAD};
  }

  // Sunrise and sunset (UTC ms) for the civil date whose local noon is nearest
  // utcNoonMs (pass Date.UTC(y, m, d, 12) - offset for the place). Two passes.
  function riseSet(date, lat, lon, tz) {
    var noonGuess = localNoonUtc(date, lon);
    var out = {};
    ['rise', 'set'].forEach(function (k) {
      var t = noonGuess;
      for (var i = 0; i < 2; i++) {
        var s = sunAt(t);
        var h = hourAngle(lat, s.decl);
        if (h.polar) { out.polar = h.polar; return; }
        var noonMin = 720 - 4 * lon - s.eot;
        var mins = k === 'rise' ? noonMin - 4 * h.ha : noonMin + 4 * h.ha;
        t = Date.parse(date + 'T00:00:00Z') + mins * 60000;
      }
      out[k] = t;
    });
    if (out.rise != null && out.set != null) out.length = out.set - out.rise;
    return out;
  }
  function localNoonUtc(date, lon) { return Date.parse(date + 'T12:00:00Z') - lon / 15 * 3600000; }

  function addDays(date, n) { return new Date(Date.parse(date + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  var fmtCache = {};
  function fmt(tz, kind) {
    var k = tz + kind;
    if (!fmtCache[k]) fmtCache[k] = kind === 'd'
      ? new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'})
      : new Intl.DateTimeFormat('en-US', {timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
    return fmtCache[k];
  }
  function part(parts, t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ''; }
  function localDate(ms, tz) {
    var p = fmt(tz, 'd').formatToParts(new Date(ms));
    return part(p, 'year') + '-' + part(p, 'month') + '-' + part(p, 'day');
  }
  // Seconds after local midnight, and the clock minute as shown (rounded to the nearest minute).
  function localSeconds(ms, tz) {
    var p = fmt(tz, 't').formatToParts(new Date(Math.floor(ms / 1000) * 1000));
    return (+part(p, 'hour') % 24) * 3600 + (+part(p, 'minute')) * 60 + (+part(p, 'second'));
  }
  function localMinutes(ms, tz) { return Math.round(localSeconds(ms, tz) / 60) % 1440; }

  function day(date, lat, lon, tz) {
    var r = riseSet(date, lat, lon, tz);
    var o = {date: date, rise: r.rise == null ? null : r.rise, set: r.set == null ? null : r.set, length: r.length == null ? null : r.length, polar: r.polar || null};
    if (o.length != null) {
      o.setSec = localSeconds(o.set, tz); o.riseSec = localSeconds(o.rise, tz);
      o.setMin = Math.round(o.setSec / 60) % 1440; o.riseMin = Math.round(o.riseSec / 60) % 1440;
    }
    return o;
  }
  function pick(list, better) {
    var best = null;
    for (var i = 0; i < list.length; i++) if (list[i].length != null && (!best || better(list[i], best))) best = list[i];
    return best;
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY); }

  // Everything the page shows, for one place on one local date (YYYY-MM-DD).
  function summary(lat, lon, tz, today) {
    var past = [], future = [];
    // Windows shorter than a year, so the same solstice a year apart can never compete.
    for (var i = -240; i <= 290; i++) {
      var d = day(addDays(today, i), lat, lon, tz);
      if (i <= 0) past.push(d);
      if (i >= 0) future.push(d);
    }
    var d0 = past[past.length - 1], d1 = past[past.length - 2], d2 = future[1];
    var shorter = function (a, b) { return a.length < b.length; }, longer = function (a, b) { return a.length > b.length; };
    var lastMin = pick(past, shorter), nextMin = pick(future, shorter);
    var lastMax = pick(past, longer), nextMax = pick(future, longer);
    var change = d0.length != null && d1.length != null ? d0.length - d1.length : null;
    var lengthening = change != null ? change > 0 : (d0.polar === 'night' ? true : false);
    // The winter solstice the visitor cares about: the one just passed while days lengthen, else the next.
    var winter = lengthening ? lastMin : nextMin;
    var all = past.concat(future.slice(1));
    var near = all.filter(function (d) { return d.length != null && winter && Math.abs(daysBetween(winter.date, d.date)) <= 45; });
    var earliestSunset = pick(near, function (a, b) { return a.setSec < b.setSec; });
    var latestSunrise = pick(near, function (a, b) { return a.riseSec > b.riseSec; });
    var after = function (fromDate, test) {
      for (var j = 0; j < all.length; j++) { var d = all[j]; if (d.date >= fromDate && d.length != null && test(d)) return d; }
      return null;
    };
    var sunReturns = null;
    if (d0.polar === 'night') { for (var k = 1; k < future.length; k++) if (future[k].length != null) { sunReturns = future[k]; break; } }
    var milestones = [];
    [17 * 60, 17 * 60 + 30, 18 * 60].forEach(function (m) {
      if (earliestSunset && earliestSunset.setMin < m) {
        var hit = after(earliestSunset.date, function (d) { return d.setMin >= m; });
        if (hit) milestones.push({kind: 'sunset', minutes: m, date: hit.date, set: hit.set});
      }
    });
    [9, 10, 11, 12].forEach(function (h) {
      if (winter && winter.length < h * 3600000) {
        var hit = after(winter.date, function (d) { return d.length >= h * 3600000; });
        if (hit) milestones.push({kind: 'length', hours: h, date: hit.date, length: hit.length});
      }
    });
    return {
      today: today, rise: d0.rise, set: d0.set, length: d0.length, polar: d0.polar,
      changeSinceYesterday: change, changeTomorrow: d2.length != null && d0.length != null ? d2.length - d0.length : null,
      lengthening: lengthening, lastShortest: lastMin, nextShortest: nextMin, lastLongest: lastMax, nextLongest: nextMax,
      winterSolstice: winter, sinceShortest: lengthening && lastMin && d0.length != null ? d0.length - lastMin.length : null,
      daysUntilShortest: !lengthening && nextMin ? daysBetween(today, nextMin.date) : null,
      earliestSunset: earliestSunset, latestSunrise: latestSunrise, milestones: milestones, sunReturns: sunReturns,
      hemisphere: lat >= 0 ? 'north' : 'south'
    };
  }

  // Day length for each day of a year, for the chart.
  function yearCurve(lat, lon, tz, today, step) {
    var out = [], s = step || 3, start = today.slice(0, 4) + '-01-01';
    for (var i = 0; i < 366; i += s) { var r = riseSet(addDays(start, i), lat, lon, tz); out.push({date: addDays(start, i), length: r.length == null ? (r.polar === 'day' ? DAY : 0) : r.length}); }
    return out;
  }

  return {sunAt: sunAt, riseSet: riseSet, summary: summary, yearCurve: yearCurve, addDays: addDays, localDate: localDate, localMinutes: localMinutes, localSeconds: localSeconds, daysBetween: daysBetween};
});
