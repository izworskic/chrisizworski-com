/* Moon core: full moons, names, moonrise, the night's moon path, lunar eclipses, the
   NWS sky cover series and the viewing verdict. Pure functions over Astronomy Engine
   (MIT, vendored); runs in the browser and in Node tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/astronomy-engine-2.1.19.min.js'));
  else root.MoonCore = factory(root.Astronomy);
})(typeof self !== 'undefined' ? self : this, function (A) {
  'use strict';
  var HOUR = 3600000, DAY = 86400000, AU_KM = 149597870.7;
  var SUPERMOON_KM = 365000; // reproduces the published full supermoon lists for 2026 and 2027
  var MONTH_NAMES = ['Wolf', 'Snow', 'Worm', 'Pink', 'Flower', 'Strawberry', 'Buck', 'Sturgeon', 'Corn', "Hunter's", 'Beaver', 'Cold'];
  var POINTS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];

  function t(ms) { return A.MakeTime(new Date(ms)); }
  function localParts(ms, tz) {
    var p = {};
    new Intl.DateTimeFormat('en-US', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return {y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, date: p.year + '-' + p.month + '-' + p.day};
  }
  function moonKm(time) { var v = A.GeoMoon(time); return Math.hypot(v.x, v.y, v.z) * AU_KM; }
  function compass(az) { return POINTS[Math.round(((az % 360) + 360) % 360 / 22.5) % 16]; }

  // The Harvest Moon is the full moon nearest the September equinox (September or October);
  // the Hunter's Moon is the one after it. Other full moons take their local month's name.
  function harvestMs(year) {
    var eq = A.Seasons(year).sep_equinox.date.getTime();
    var a = A.SearchMoonPhase(180, t(eq - 30 * DAY), 40).date.getTime();
    var b = A.SearchMoonPhase(180, t(a + 5 * DAY), 40).date.getTime();
    return Math.abs(a - eq) <= Math.abs(b - eq) ? a : b;
  }
  function moonName(ms, localMonth) {
    var hv = harvestMs(new Date(ms).getUTCFullYear()), gap = ms - hv;
    if (Math.abs(gap) < DAY) return 'Harvest Moon';
    if (gap > 20 * DAY && gap < 40 * DAY) return "Hunter's Moon";
    return MONTH_NAMES[localMonth - 1] + ' Moon';
  }

  // Full moons from `fromMs` (including one up to 36 hours past), named by the visitor's local
  // month, with supermoon (closer than 365,000 km) and blue moon (second in a local month) flags.
  function fullMoons(fromMs, count, tz) {
    var raw = [], time = t(fromMs - 32 * DAY);
    while (raw.length < count + 2) {
      var fm = A.SearchMoonPhase(180, time, 40);
      raw.push({ms: fm.date.getTime(), km: Math.round(moonKm(fm))});
      time = fm.AddDays(5);
    }
    var prevKey = null;
    return raw.map(function (f) {
      var lp = localParts(f.ms, tz), key = lp.y + '-' + lp.m, blue = prevKey === key;
      prevKey = key;
      return {ms: f.ms, km: f.km, name: moonName(f.ms, lp.m), blue: blue, supermoon: f.km < SUPERMOON_KM, local: lp};
    }).filter(function (f) { return f.ms >= fromMs - 1.5 * DAY; }).slice(0, count);
  }

  // Lunar eclipses after fromMs, with whether the moon is up at the peak from this place.
  function lunarEclipses(fromMs, count, lat, lon) {
    var out = [], e = A.SearchLunarEclipse(t(fromMs)), obs = new A.Observer(lat, lon, 0);
    while (out.length < count) {
      var peak = e.peak.date.getTime();
      var eq = A.Equator(A.Body.Moon, e.peak, obs, true, true), hor = A.Horizon(e.peak, obs, eq.ra, eq.dec, 'normal');
      out.push({kind: e.kind, peak: peak, partialMin: Math.round(2 * e.sd_partial), totalMin: Math.round(2 * e.sd_total), visible: hor.altitude > 0});
      e = A.NextLunarEclipse(e.peak);
    }
    return out;
  }

  function position(ms, lat, lon) {
    var obs = new A.Observer(lat, lon, 0), time = t(ms);
    var eq = A.Equator(A.Body.Moon, time, obs, true, true), hor = A.Horizon(time, obs, eq.ra, eq.dec, 'normal');
    var sEq = A.Equator(A.Body.Sun, time, obs, true, true), sHor = A.Horizon(time, obs, sEq.ra, sEq.dec, 'normal');
    return {alt: hor.altitude, az: hor.azimuth, sunAlt: sHor.altitude};
  }

  function riseSet(body, dir, fromMs, lat, lon, days) {
    var r = A.SearchRiseSet(body, new A.Observer(lat, lon, 0), dir, t(fromMs), days);
    return r ? r.date.getTime() : null;
  }

  // The night that starts this evening (or the one in progress before dawn): sunset to sunrise,
  // with the moon's rise, set, direction, light and an hourly path.
  function night(nowMs, lat, lon) {
    // A northern winter night can run well past 14 hours. Search
    // backwards from the observer and keep that night until actual sunrise.
    var start = riseSet(A.Body.Sun, -1, nowMs, lat, lon, -2);
    var sunrise = start == null ? null : riseSet(A.Body.Sun, +1, start, lat, lon, 1.2);
    if (start == null || (sunrise != null && sunrise <= nowMs)) {
      start = riseSet(A.Body.Sun, -1, nowMs, lat, lon, 1.2);
      sunrise = start == null ? null : riseSet(A.Body.Sun, +1, start, lat, lon, 1.2);
    }
    if (start == null || sunrise == null) {
      // There is no ordinary dusk-to-dawn interval at some polar latitudes.
      // Never publish a synthetic set of favorable viewing hours.
      var phase = A.Illumination(A.Body.Moon,t(nowMs));
      return {noNight:true,sunset:nowMs,sunrise:nowMs,moonrise:null,moonset:null,
        lit:Math.round(phase.phase_fraction*100),waxing:A.MoonPhase(t(nowMs))<180,hours:[]};
    }
    var end = sunrise;
    var rise = riseSet(A.Body.Moon, +1, start - 12 * HOUR, lat, lon, 1.5);
    var set = riseSet(A.Body.Moon, -1, start - 12 * HOUR, lat, lon, 1.5);
    if (rise != null && set != null && set < start && set < rise) set = riseSet(A.Body.Moon, -1, rise, lat, lon, 1.2);
    var mid = (start + end) / 2;
    var ill = A.Illumination(A.Body.Moon, t(mid));
    var hours = [];
    for (var h = Math.ceil(start / HOUR) * HOUR; h <= end; h += HOUR) {
      var p = position(h, lat, lon);
      hours.push({ms: h, alt: Math.round(p.alt), az: p.az});
    }
    var riseAz = rise != null ? position(rise, lat, lon).az : null;
    return {
      sunset: start, sunrise: end, moonrise: rise, moonset: set,
      riseDirection: riseAz != null ? compass(riseAz) : null, riseAz: riseAz,
      lit: Math.round(ill.phase_fraction * 100),
      waxing: A.MoonPhase(t(mid)) < 180,
      hours: hours
    };
  }

  // NWS gridpoint series ("2026-12-15T00:00:00+00:00/PT3H") to hourly values keyed by ms.
  function parseDuration(s) {
    var m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(s || '');
    if (!m) return HOUR;
    return ((+m[1] || 0) * 24 + (+m[2] || 0)) * HOUR + (+m[3] || 0) * 60000;
  }
  function expandSeries(values) {
    var out = {};
    (values || []).forEach(function (v) {
      if (!v || v.value == null) return;
      var parts = String(v.validTime).split('/'), start = Date.parse(parts[0]), len = parseDuration(parts[1]);
      if (!isFinite(start)) return;
      for (var h = start; h < start + len; h += HOUR) out[h] = v.value;
    });
    return out;
  }

  // A fixed Michigan NWS reference point is an explicitly labeled backup
  // when the point request fails. It is independent of all geomagnetic data.
  function regionalCover(data, id, now) {
    if (!id || !data || !Array.isArray(data.ovation?.regions)) return null;
    var age = now - Date.parse(data.fetched_at);
    if (!Number.isFinite(age) || age < -60000 || age > 20 * 60000) return null;
    var region = data.ovation.regions.find(function (r) { return r && r.id === id; });
    var grid = region && region.sky_cover;
    if (!grid || !Array.isArray(grid.periods)) return null;
    var updated = Date.parse(grid.updated_at);
    if (!Number.isFinite(updated) || updated > now + 60000 || now - updated > 12 * HOUR) return null;
    var floor = Math.floor(now / HOUR) * HOUR, series = {}, until = floor;
    grid.periods.forEach(function (r) {
      if (!r || !Number.isFinite(r.percent) || r.percent < 0 || r.percent > 100) return;
      var start = Math.max(floor, Math.ceil(Date.parse(r.start_time) / HOUR) * HOUR);
      var end = Math.min(floor + 72 * HOUR, Date.parse(r.end_time));
      for (var h = start; h + HOUR <= end; h += HOUR) {
        series[h] = r.percent;
        until = Math.max(until, h + HOUR);
      }
    });
    return until > floor ? {series: series, updated: updated, until: until, region: id} : null;
  }

  // Viewing verdict for the hours the moon is up between sunset and sunrise.
  // Sky cover: 0-30 clear, 31-60 partly cloudy (seen through gaps), 61-87 mostly cloudy, 88+ overcast.
  function sky(cover) { return cover == null ? 'unknown' : cover <= 30 ? 'clear' : cover <= 60 ? 'partly' : cover <= 87 ? 'mostly-cloudy' : 'overcast'; }
  function verdict(n, cover) {
    var up = n.hours.filter(function (h) { return h.alt >= 3; });
    if (!up.length) return {state: 'not-up', hours: []};
    var rows = up.map(function (h) { var c = cover ? cover[h.ms] : null; return {ms: h.ms, alt: h.alt, cover: c, sky: sky(c)}; });
    var known = rows.filter(function (r) { return r.cover != null; });
    if (!known.length) return {state: 'no-forecast', hours: rows};
    var good = known.filter(function (r) { return r.sky === 'clear' || r.sky === 'partly'; });
    var clear = known.filter(function (r) { return r.sky === 'clear'; });
    var state = good.length === 0 ? 'blocked' : clear.length >= known.length * 0.6 ? 'clear' : good.length >= known.length * 0.5 ? 'mixed' : 'glimpses';
    // First run of good hours, for "best from X to Y".
    var best = null, run = null;
    rows.forEach(function (r) {
      if (run && run.to !== r.ms) run = null;
      var ok = r.sky === 'clear' || r.sky === 'partly';
      if (ok) { if (!run) run = {from: r.ms, to: r.ms + HOUR, n: 0}; run.to = r.ms + HOUR; run.n += 1; if (!best || run.n > best.n) best = run; }
      else run = null;
    });
    if (best) {
      if (n.from > best.from) best.from = n.from;
      if (n.sunrise < best.to) best.to = n.sunrise;
      if (n.moonset > best.from && n.moonset < best.to) best.to = n.moonset;
      if (best.to <= best.from) best = null;
    }
    return {state: state, best: best, hours: rows, goodShare: good.length / known.length};
  }

  // The rest of a night from now (the hour in progress counts).
  function remaining(n, nowMs) {
    var copy = {}; for (var k in n) copy[k] = n[k];
    copy.from = nowMs;
    copy.hours = n.hours.filter(function (h) {
      return h.ms + HOUR > nowMs && !(n.sunrise <= nowMs) &&
        !(n.moonset != null && h.ms < n.moonset && n.moonset <= nowMs);
    });
    return copy;
  }

  // The next `days` nights from this evening: light, the hours the moon is up in the dark
  // (sun below the horizon), the sky verdict where the forecast reaches, and a score that
  // favors a bright moon in clear sky. The best night is the highest score with a forecast.
  function outlook(nowMs, lat, lon, cover, days) {
    var first = night(nowMs, lat, lon), out = [];
    for (var i = 0; i < (days || 7); i++) {
      var n = i === 0 ? first : night(first.sunset + i * DAY + 2 * HOUR, lat, lon);
      var v = verdict(i === 0 ? remaining(n, nowMs) : n, cover);
      var up = v.hours || [];
      var known = up.filter(function (r) { return r.cover != null; });
      var goodHours = known.reduce(function (a, r) { return a + (r.sky === 'clear' ? 1 : r.sky === 'partly' ? 0.6 : r.sky === 'mostly-cloudy' ? 0.15 : 0); }, 0);
      var covered = up.length > 0 && known.length >= Math.min(up.length, 3) && known.length >= up.length * 0.6;
      out.push({
        night: n, verdict: v, upHours: up.length,
        upFrom: up.length ? Math.max(n.sunset, n.moonrise != null && n.moonrise > n.sunset - 12 * HOUR && n.moonrise < n.sunrise ? n.moonrise : n.sunset) : null,
        upTo: up.length ? Math.min(n.sunrise, n.moonset != null && n.moonset > n.sunset && n.moonset < n.sunrise ? n.moonset : n.sunrise) : null,
        forecast: covered, score: covered ? (n.lit / 100) * Math.min(goodHours, 4) : null
      });
    }
    var best = null;
    out.forEach(function (o) { if (o.score != null && o.score > 0.5 && (!best || o.score > best.score + 0.05)) best = o; });
    return {nights: out, best: best};
  }

  // Nearest station with odds within maxKm.
  function nearestStation(stations, lat, lon, maxKm) {
    var best = null, bestKm = Infinity, R = 6371, rad = Math.PI / 180;
    (stations || []).forEach(function (s) {
      var dLat = (s[3] - lat) * rad, dLon = (s[4] - lon) * rad;
      var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat * rad) * Math.cos(s[3] * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      var km = 2 * R * Math.asin(Math.sqrt(a));
      if (km < bestKm) { bestKm = km; best = s; }
    });
    return best && bestKm <= (maxKm || 80) ? {icao: best[0], name: best[1], state: best[2], km: Math.round(bestKm), seen: best[5], mostly: best[6], nights: best[7]} : null;
  }

  return {
    HOUR: HOUR, DAY: DAY, SUPERMOON_KM: SUPERMOON_KM,
    localParts: localParts, compass: compass, moonName: moonName, fullMoons: fullMoons, lunarEclipses: lunarEclipses,
    night: night, remaining: remaining, outlook: outlook, position: position, expandSeries: expandSeries, regionalCover: regionalCover, sky: sky, verdict: verdict, nearestStation: nearestStation
  };
});
