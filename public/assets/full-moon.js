/* Full Moon Tonight: will you see it? Moon math runs in the browser (moon-core.js);
   the browser asks the National Weather Service for hourly sky cover, and reads the
   static clear-sky history file. The Michigan fallback uses a public regional
   feed without sending the selected location. */
(function () {
  'use strict';
  var M = window.MoonCore;
  var HOUR = 3600000, DAY = 86400000;
  var KEY = 'fullMoon.lastPlace.v1';
  var PLACES = {
    'detroit': ['Detroit, MI', 42.3314, -83.0458, 'America/Detroit'],
    'keweenaw': ['Keweenaw Peninsula, MI',47.47,-87.89,'America/Detroit'],
    'munising': ['Munising, MI',46.41,-86.65,'America/Detroit'],
    'sault-ste-marie': ['Sault Ste. Marie, MI',46.5,-84.35,'America/Detroit'],
    'mackinaw-city': ['Mackinaw City, MI',45.78,-84.73,'America/Detroit'],
    'grand-rapids': ['Grand Rapids, MI', 42.9634, -85.6681, 'America/Detroit'],
    'bay-city': ['Bay City, MI', 43.5945, -83.8889, 'America/Detroit'],
    'traverse-city': ['Traverse City, MI', 44.7631, -85.6206, 'America/Detroit'],
    'marquette': ['Marquette, MI', 46.5436, -87.3954, 'America/Detroit'],
    'chicago': ['Chicago, IL', 41.8781, -87.6298, 'America/Chicago'],
    'minneapolis': ['Minneapolis, MN', 44.9778, -93.265, 'America/Chicago'],
    'new-york': ['New York, NY', 40.7128, -74.006, 'America/New_York'],
    'boston': ['Boston, MA', 42.3601, -71.0589, 'America/New_York'],
    'atlanta': ['Atlanta, GA', 33.749, -84.388, 'America/New_York'],
    'miami': ['Miami, FL', 25.7617, -80.1918, 'America/New_York'],
    'dallas': ['Dallas, TX', 32.7767, -96.797, 'America/Chicago'],
    'denver': ['Denver, CO', 39.7392, -104.9903, 'America/Denver'],
    'phoenix': ['Phoenix, AZ', 33.4484, -112.074, 'America/Phoenix'],
    'los-angeles': ['Los Angeles, CA', 34.0522, -118.2437, 'America/Los_Angeles'],
    'seattle': ['Seattle, WA', 47.6062, -122.3321, 'America/Los_Angeles']
  };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var $ = function (id) { return document.getElementById(id); };
  var statusEl = $('fmStatus'), form = $('fmForm'), input = $('fmPlaceInput');
  var oddsDoc = null, oddsPromise = null, current = 0, tracked = false;

  function store(place) { try { localStorage.setItem(KEY, JSON.stringify(place)); } catch (e) { /* storage off */ } }
  function recall() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) && v.tz ? v : null; } catch (e) { return null; } }
  function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* analytics off */ } }
  function browserTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  function validTz(tz) { try { new Intl.DateTimeFormat('en-US', {timeZone: tz}); return true; } catch (e) { return false; } }
  function fromPick(slug) { var p = PLACES[slug]; return p ? {name: p[0], lat: p[1], lon: p[2], tz: p[3], slug: slug} : null; }

  function time(ms, tz) {
    return new Date(ms).toLocaleTimeString('en-US', {timeZone: tz, hour: 'numeric', minute: '2-digit'}).replace(' AM', ' a.m.').replace(' PM', ' p.m.');
  }
  function hourLabel(ms, tz) {
    return new Date(ms).toLocaleTimeString('en-US', {timeZone: tz, hour: 'numeric'}).replace(' AM', 'a').replace(' PM', 'p');
  }
  function day(ms, tz, opts) {
    return new Date(ms).toLocaleDateString('en-US', Object.assign({timeZone: tz, weekday: 'long', month: 'long', day: 'numeric'}, opts || {}));
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }

  // A moon disk drawn for the actual lit share and side (waxing lit on the right in the north).
  function moonArt(lit, waxing, south) {
    var f = lit / 100, r = 46, c = 50;
    var rightLit = waxing !== !!south;
    var k = Math.abs(1 - 2 * f) * r; // terminator ellipse half-width
    var sweepOuter = rightLit ? 1 : 0;
    var termSweep = f > 0.5 ? (rightLit ? 1 : 0) : (rightLit ? 0 : 1);
    var path = f >= 0.995 ? '<circle cx="50" cy="50" r="46" fill="url(#fmLit)"/>' :
      f <= 0.005 ? '' :
      '<path d="M50 4 A46 46 0 0 ' + sweepOuter + ' 50 96 A' + k.toFixed(1) + ' 46 0 0 ' + termSweep + ' 50 4Z" fill="url(#fmLit)"/>';
    return '<svg viewBox="0 0 100 100" width="96" height="96"><defs><radialGradient id="fmLit" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#fffbe9"/><stop offset="1" stop-color="#e9dcb0"/></radialGradient></defs>' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="#29304f"/>' + path + '</svg>';
  }

  // Small phase icon for lists (no gradient ids, so many can share a page).
  function moonIcon(lit, waxing, south, size) {
    var f = lit / 100, rightLit = waxing !== !!south, k = Math.abs(1 - 2 * f) * 46;
    var outer = rightLit ? 1 : 0, term = f > 0.5 ? (rightLit ? 1 : 0) : (rightLit ? 0 : 1);
    var lit_ = f >= 0.995 ? '<circle cx="50" cy="50" r="46" fill="#f3e6b4"/>' : f <= 0.005 ? '' :
      '<path d="M50 4 A46 46 0 0 ' + outer + ' 50 96 A' + k.toFixed(1) + ' 46 0 0 ' + term + ' 50 4Z" fill="#f3e6b4"/>';
    return '<svg class="fm-icon" viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#2b3358"/>' + lit_ + '</svg>';
  }
  // A compass with an arrow toward the moon (azimuth in degrees from north).
  function compassIcon(az) {
    if (az == null) return '';
    var a = (az - 90) * Math.PI / 180, x = 20 + 13 * Math.cos(a), y = 20 + 13 * Math.sin(a);
    return '<svg class="fm-compass" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="#5a6596"/>' +
      '<text x="20" y="9" text-anchor="middle">N</text><line x1="20" y1="20" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#f3e6b4" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5" fill="#fff6d6"/></svg>';
  }
  function skyWord(state) {
    return {clear: 'Clear', mixed: 'Partly cloudy', glimpses: 'Mostly cloudy', blocked: 'Cloudy', 'not-up': 'Moon not up', 'no-forecast': 'No forecast yet'}[state] || '';
  }
  function clock(ms, tz) { var l = hourLabel(Math.round(ms / HOUR) * HOUR, tz); return l === '12a' ? 'midnight' : l === '12p' ? 'noon' : l.replace('a', ' a.m.').replace('p', ' p.m.'); }
  function hourSpan(a, b, tz) {
    if (a % HOUR || b % HOUR) return time(a,tz) + ' to ' + time(b,tz);
    var x = clock(a, tz), y = clock(b, tz), sx = x.slice(-4), sy = y.slice(-4);
    return (sx === sy && /m\.$/.test(x) ? x.slice(0, -5) : x) + ' to ' + y;
  }

  // A calendar file for one full moon evening at this place, made in the browser.
  function icsFor(f, tn, place) {
    var stamp = function (ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
    var start = tn.moonrise && tn.moonrise > f.ms - 30 * HOUR ? tn.moonrise : f.ms;
    var url = 'https://chrisizworski.com/full-moon/' + (place.slug ? '?place=' + place.slug : place.q ? '?q=' + encodeURIComponent(place.q) : '');
    var text = 'Moonrise ' + (tn.riseDirection ? 'in the ' + tn.riseDirection : '') + '. Check the cloud forecast before you go: ' + url;
    var esc_ = function (x) { return String(x).replace(/\\/g, '\\\\').replace(/[;,]/g, function (c) { return '\\' + c; }); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chris Izworski//Full Moon//EN', 'BEGIN:VEVENT',
      'UID:' + stamp(f.ms) + '-' + Math.round(place.lat * 100) + '_' + Math.round(place.lon * 100) + '@chrisizworski.com', 'DTSTAMP:' + stamp(Date.now()),
      'DTSTART:' + stamp(start), 'DTEND:' + stamp(start + HOUR), 'SUMMARY:' + esc_(f.name + ' rises (' + place.name + ')'),
      'DESCRIPTION:' + esc_(text), 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc_(f.name + ' rises in 30 minutes'), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  }

  function loadOdds() {
    if (!oddsPromise) {
      oddsPromise = fetch('/data/moon-clear-odds.json').then(function (r) { if (!r.ok) throw new Error('odds'); return r.json(); })
        .then(function (d) { oddsDoc = d; return d; }).catch(function () { return null; });
    }
    return oddsPromise;
  }

  function michiganRegion(place) {
    return ['keweenaw','marquette','munising','sault-ste-marie','mackinaw-city','traverse-city','bay-city','detroit'].find(function (id) {
      return Math.abs(PLACES[id][1]-place.lat)<0.06 && Math.abs(PLACES[id][2]-place.lon)<0.08;
    });
  }

  function loadRegionalCover(place) {
    var id = michiganRegion(place);
    if (!id) return Promise.resolve(null);
    return fetch('/api/aurora', {signal: (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(10000) : undefined})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { return M.regionalCover(data, id, Date.now()); })
      .catch(function () { return null; });
  }

  function loadCover(place) {
    if (place.lat < 17 || place.lat > 72 || place.lon > -60 || place.lon < -180) return Promise.resolve(null);
    var signal = (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(10000) : undefined;
    var pt = place.lat.toFixed(4) + ',' + place.lon.toFixed(4);
    return fetch('https://api.weather.gov/points/' + pt, {headers: {Accept: 'application/geo+json'}, signal: signal})
      .then(function (r) { if (!r.ok) throw new Error('points'); return r.json(); })
      .then(function (p) {
        var url = p && p.properties && p.properties.forecastGridData;
        if (!url) throw new Error('grid');
        return fetch(url, {headers: {Accept: 'application/geo+json'}, signal: signal});
      })
      .then(function (r) { if (!r.ok) throw new Error('grid'); return r.json(); })
      .then(function (g) {
        var sc = g && g.properties && g.properties.skyCover;
        if (!sc || !sc.values || !sc.values.length) throw new Error('sky');
        var series = M.expandSeries(sc.values), keys = Object.keys(series).map(Number);
        var updated = Date.parse(g.properties.updateTime);
        var age = Date.now() - updated;
        if (!Number.isFinite(age) || age > 18 * HOUR || age < -HOUR || !keys.some(function (t) { return t + HOUR > Date.now(); })) throw new Error('expired');
        return {series: series, until: Math.max.apply(null, keys) + HOUR, updated: updated};
      })
      .catch(function () { return loadRegionalCover(place); });
  }

  function sentence(s) { return /\.$/.test(s) ? s : s + '.'; }
  function verdictText(v, n, tz) {
    var range = v.best ? hourSpan(v.best.from, v.best.to, tz) : '';
    switch (v.state) {
      case 'clear': return sentence('Clear sky forecast while the moon is up' + (range ? ', best from ' + range : ''));
      case 'mixed': return sentence('Partly cloudy. Your best look is from ' + range);
      case 'glimpses': return sentence('Mostly cloudy, with a chance of glimpses from ' + range);
      case 'blocked': return 'Clouds may hide the moon during the hours with a forecast' + (n.moonset && n.moonset < n.sunrise ? ' (it sets at ' + time(n.moonset, tz) + ').' : '.');
      case 'not-up': return 'No remaining hours with the moon high enough for a good look. Try another night below.';
      default: return '';
    }
  }

  function strip(n, cover, tz) {
    var hrs = n.hours;
    if (!hrs.length) return '';
    var wrap = $('fmStrip'), W = Math.max(300, Math.min(720, (wrap && wrap.clientWidth) || 640)), H = 132, L = 4, top = 8, base = 92, colW = (W - 2 * L) / hrs.length;
    var maxAlt = Math.max.apply(null, hrs.map(function (h) { return h.alt; }));
    var yMax = Math.min(90, Math.max(30, Math.ceil((maxAlt + 5) / 10) * 10));
    var y = function (alt) { return base - (base - top) * Math.min(yMax, Math.max(0, alt)) / yMax; };
    var svg = '<svg class="fm-strip" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Moon height and forecast cloud by hour tonight">';
    hrs.forEach(function (h, i) {
      var x = L + i * colW, c = cover ? cover[h.ms] : null, s = M.sky(c);
      var fill = s === 'clear' ? '#2f6b4f' : s === 'partly' ? '#8a7a3a' : s === 'unknown' ? '#2a3150' : '#5d6378';
      svg += '<rect x="' + (x + 1).toFixed(1) + '" y="' + (base + 6) + '" width="' + (colW - 2).toFixed(1) + '" height="14" rx="3" fill="' + fill + '"><title>' + esc(hourLabel(h.ms, tz) + ': ' + (c == null ? 'no forecast' : c + '% cloud') + ', moon ' + (h.alt > 0 ? h.alt + ' degrees up' : 'down')) + '</title></rect>';
      if (i % Math.max(1, Math.round(hrs.length / Math.max(4, Math.floor(W / 70)))) === 0) svg += '<text x="' + (x + colW / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(hourLabel(h.ms, tz)) + '</text>';
    });
    svg += '<line x1="' + L + '" x2="' + (W - L) + '" y1="' + base + '" y2="' + base + '" stroke="#5d6378"/>';
    // The moon's path only where it is above the horizon, broken where it sets.
    var d = '', pen = false;
    hrs.forEach(function (h, i) {
      if (h.alt > 0) { d += (pen ? 'L' : 'M') + (L + (i + 0.5) * colW).toFixed(1) + ' ' + y(h.alt).toFixed(1) + ' '; pen = true; }
      else pen = false;
    });
    if (d) svg += '<path d="' + d.trim() + '" fill="none" stroke="#f3e6b4" stroke-width="2.5"/>';
    hrs.forEach(function (h, i) { if (h.alt > 0) svg += '<circle cx="' + (L + (i + 0.5) * colW).toFixed(1) + '" cy="' + y(h.alt).toFixed(1) + '" r="3.5" fill="#fff6d6"/>'; });
    return svg + '<line id="fmCursor" y1="4" y2="113" stroke="#a6f7df" stroke-width="2" stroke-dasharray="4 3"/></svg>';
  }

  function inspectNight(n, cover, tz, preferred) {
    var slider = $('fmHour'), wrap = $('fmStrip'), hrs = n.hours;
    $('fmExplore').hidden = !hrs.length;
    if (!hrs.length) return;
    slider.max = hrs.length - 1;
    var initial = hrs.findIndex(function(h){return h.ms + HOUR > preferred && h.alt >= 3;});
    if (initial < 0) initial = hrs.findIndex(function(h){return h.ms + HOUR > preferred;});
    slider.value = initial < 0 ? hrs.length - 1 : initial;
    function update() {
      var i = Number(slider.value), h = hrs[i], cloud = cover && cover[h.ms];
      var label = time(h.ms,tz) + ' · ' + (h.alt > 0 ? M.compass(h.az) + ', ' + h.alt + '° up' : 'Below the horizon') +
        ' · ' + (Number.isFinite(cloud) ? Math.round(cloud) + '% clouds' : 'Clouds unknown');
      slider.setAttribute('aria-valuetext',label);
      $('fmWhere').textContent = label;
      var line = $('fmCursor'), width = line.ownerSVGElement.viewBox.baseVal.width;
      var x = 4 + (i + 0.5) * (width - 8) / hrs.length;
      line.setAttribute('x1',x);
      line.setAttribute('x2',x);
    }
    slider.oninput = update;
    wrap.onclick = function(e){
      var box = wrap.querySelector('svg').getBoundingClientRect();
      slider.value = Math.floor((e.clientX - box.left) * hrs.length / box.width);
      update();
    };
    update();
  }

  function stripTable(n, cover, tz) {
    var rows = n.hours.map(function (h) {
      var c = cover ? cover[h.ms] : null;
      return '<tr><th scope="row">' + esc(hourLabel(h.ms, tz).replace('a', ' a.m.').replace('p', ' p.m.')) + '</th><td>' + (h.alt > 0 ? h.alt + '\u00b0 up' : 'Below horizon') + '</td><td>' + (c == null ? 'No forecast' : c + '% (' + skyWord({clear: 'clear', partly: 'mixed', 'mostly-cloudy': 'glimpses', overcast: 'blocked'}[M.sky(c)]).toLowerCase() + ')') + '</td></tr>';
    }).join('');
    return '<table class="fm-hours"><thead><tr><th scope="col">Hour</th><th scope="col">Moon</th><th scope="col">Cloud cover</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  function oddsLine(st, month) {
    if (!st || st.seen[month] == null) return '';
    var miles = Math.round(st.km * 0.621);
    return 'Seen on ' + st.seen[month] + '% of ' + MONTHS[month] + ' full moon evenings at ' + st.name + (miles >= 3 ? ' (' + miles + ' mi away)' : '') + ', 2005 to 2024.';
  }

  function render(place, cover, oddsReady) {
    var now = Date.now(), tz = place.tz;
    var n = M.night(now, place.lat, place.lon);
    if (n.noNight) {
      $('fmResult').hidden = true;
      statusEl.textContent = 'No complete sunset to sunrise interval here. Choose another town below for hourly viewing.';
      return;
    }
    var moons = M.fullMoons(now - 36 * HOUR, 14, tz);
    var st = oddsReady && oddsDoc ? M.nearestStation(oddsDoc.stations, place.lat, place.lon, 80) : null;
    var south = place.lat < 0;

    $('fmPlace').textContent = place.name + (place.auto === 'tz' ? ' (time zone example)' : place.auto === 'example' ? ' (example)' : '');
    $('fmArt').innerHTML = moonArt(n.lit, n.waxing, south);

    // Which full moon is "tonight" (its night contains the full moon or it is within a day of it).
    var tonightFull = null;
    moons.forEach(function (f) { if (!tonightFull && Math.abs(f.ms - (n.sunset + n.sunrise) / 2) < 22 * HOUR) tonightFull = f; });
    var label = function (f) { return f.name + (f.blue ? ' (a blue moon)' : '') + (f.supermoon ? ', a supermoon' : ''); };

    var answer = $('fmAnswer');
    if (tonightFull) {
      var when = tonightFull.ms < n.sunset ? 'The moon was exactly full at ' + time(tonightFull.ms, tz) + ' ' + (tonightFull.ms < n.sunset - 12 * HOUR ? 'yesterday' : 'today') :
        tonightFull.ms > n.sunrise ? 'It is exactly full at ' + time(tonightFull.ms, tz) + ' tomorrow' : 'It is exactly full at ' + time(tonightFull.ms, tz);
      answer.textContent = 'Tonight is a full moon: the ' + label(tonightFull) + '.';
      answer.setAttribute('data-full', '1');
      $('fmStripTitle').textContent = when + '. Tonight, hour by hour:';
    } else {
      answer.textContent = "Tonight's moon is " + n.lit + '% lit and ' + (n.waxing ? 'growing' : 'shrinking') + '.';
      answer.removeAttribute('data-full');
      $('fmStripTitle').textContent = 'Tonight, hour by hour';
    }

    var facts = $('fmFacts'), upAtDusk = n.moonrise != null && n.moonrise < n.sunset, look, lookAz = n.riseAz;
    if (upAtDusk) { var p0 = M.position(n.sunset, place.lat, place.lon); lookAz = p0.alt > 0 ? p0.az : n.riseAz; look = p0.alt > 0 ? 'the ' + M.compass(p0.az) + ', ' + Math.round(p0.alt) + '\u00b0 up at dusk' : 'the ' + (n.riseDirection || '?'); }
    else look = n.riseDirection ? 'the ' + n.riseDirection + ' at moonrise' : '-';
    facts.innerHTML = '';
    [[upAtDusk ? 'Moonrise (up before dark)' : 'Moonrise', n.moonrise ? time(n.moonrise, tz) + (n.moonrise > n.sunrise ? ' tomorrow' : '') : 'None'],
     ['Look toward', look],
     ['Moonset', n.moonset ? time(n.moonset, tz) : 'None'],
     ['Lit', n.lit + '%']].forEach(function (r) {
      var li = document.createElement('li'); var b = document.createElement('b'); b.textContent = r[1]; var sp = document.createElement('span'); sp.textContent = r[0];
      li.appendChild(b); li.appendChild(sp); facts.appendChild(li);
      if (r[0] === 'Look toward' && lookAz != null) { li.className = 'fm-look'; li.insertAdjacentHTML('afterbegin', compassIcon(lookAz)); }
    });

    var stripTitle = $('fmStripTitle').textContent;
    var v = M.verdict(M.remaining(n, now), cover ? cover.series : null), vEl = $('fmVerdict');
    vEl.setAttribute('data-state', v.state);
    if (v.state === 'no-forecast') {
      vEl.textContent = cover === undefined ? 'Checking the cloud forecast...' :
        'No cloud forecast is available here' + (place.lat < 17 || place.lon > -60 ? ' (the National Weather Service covers the United States).' : ' right now.') + (tonightFull && st ? ' ' + oddsLine(st, tonightFull.local.m - 1) : '');
    } else vEl.textContent = verdictText(v, n, tz);
    if (cover && cover.region && v.state !== 'no-forecast' && v.state !== 'not-up') {
      vEl.textContent += ' Regional NWS forecast near ' + PLACES[cover.region][0] + '.';
    }
    $('fmStrip').innerHTML = strip(n, cover ? cover.series : null, tz);
    inspectNight(n, cover && cover.series, tz, v.best ? v.best.from : now);
    $('fmStripTable').innerHTML = stripTable(n, cover ? cover.series : null, tz);

    // The week: the best night to look, and every night's light and sky.
    var ol = cover ? M.outlook(now, place.lat, place.lon, cover.series, 7) : null, better = $('fmBetter');
    better.hidden = true;
    if (ol && ol.best) {
      var bn = ol.best.night, isTonight = ol.best === ol.nights[0];
      var horizon = cover.region ? 'in the available forecast' : 'this week';
      better.innerHTML = isTonight ? '<b>Tonight is the best night ' + horizon + '</b> to see the moon here.' :
        '<b>Best night ' + horizon + ': ' + esc(day(bn.sunset, tz, {month: undefined, day: undefined})) + '.</b> ' + bn.lit + '% lit, ' + esc(skyWord(ol.best.verdict.state).toLowerCase()) +
        esc(sentence(ol.best.verdict.best ? ' from ' + hourSpan(ol.best.verdict.best.from, ol.best.verdict.best.to, tz) : ''));
      better.hidden = false;
    }
    var wk = $('fmWeek');
    wk.innerHTML = '';
    var nameOf = function (o, idx) { return idx === 0 ? 'Tonight' : idx === 1 ? 'Tomorrow' : day(o.night.sunset, tz, {weekday: 'short', month: undefined, day: undefined}); };
    var select = function (idx) {
      var o = ol.nights[idx], full = idx === 0 ? n : o.night;
      $('fmStrip').innerHTML = strip(full, cover.series, tz);
      inspectNight(full, cover.series, tz, o.verdict.best ? o.verdict.best.from : Math.max(now,full.sunset));
      $('fmStripTable').innerHTML = stripTable(full, cover.series, tz);
      $('fmStripTitle').textContent = idx === 0 ? stripTitle : day(o.night.sunset, tz, {weekday: 'long', month: undefined, day: undefined}) + ' night, hour by hour (' + o.night.lit + '% lit):';
      Array.prototype.forEach.call(wk.querySelectorAll('button'), function (b, k) { b.setAttribute('aria-pressed', k === idx ? 'true' : 'false'); });
      if (idx) track('moon_week_select', {offset: idx});
    };
    (ol ? ol.nights : []).forEach(function (o, idx) {
      var li = document.createElement('li'), b = document.createElement('button');
      if (ol.best === o) li.className = 'is-best';
      var state = !o.upHours ? 'not-up' : o.forecast ? o.verdict.state : 'no-forecast';
      b.type = 'button';
      b.setAttribute('aria-pressed', idx === 0 ? 'true' : 'false');
      b.innerHTML = '<span class="fm-w-day">' + esc(nameOf(o, idx)) + (ol.best === o ? ' <em>best</em>' : '') + '</span>' +
        moonIcon(o.night.lit, o.night.waxing, south, 30) +
        '<span class="fm-w-lit">' + o.night.lit + '%</span>' +
        '<span class="fm-w-up">' + (o.upHours ? (idx === 0 && o.upFrom <= now ? 'Until ' + esc(time(o.upTo, tz)) : esc(hourSpan(o.upFrom, o.upTo, tz))) : 'Not up after dark') + '</span>' +
        '<span class="fm-w-sky" data-state="' + state + '">' + esc(skyWord(state)) + '</span>';
      b.addEventListener('click', function () { select(idx); });
      li.appendChild(b);
      wk.appendChild(li);
    });
    $('fmWeekWrap').hidden = !ol;

    // Next full moon after tonight's: the forecast once its night is in range, history before that.
    var nextInstant = moons.find(function (f) { return f.ms > now; });
    if (nextInstant) $('fmNextLocal').textContent = 'The next full moon is the ' + label(nextInstant) + ' on ' +
      day(nextInstant.ms, tz, {year:'numeric'}) + ' at ' + time(nextInstant.ms, tz) + ' in ' + place.name + '.';
    var target = moons.filter(function (f) { return f !== tonightFull && f.ms > now; })[0];
    if (target) {
      var tn = M.night(target.ms, place.lat, place.lon);
      $('fmNextName').textContent = (tonightFull ? 'After tonight: the ' : 'The ') + label(target);
      var daysAway = Math.round((target.ms - now) / DAY);
      $('fmNextWhen').textContent = day(target.ms, tz) + ' at ' + time(target.ms, tz) + (daysAway >= 2 ? ', in ' + daysAway + ' days' : '') + '.' +
        (tn.moonrise ? ' It rises at ' + time(tn.moonrise, tz) + (tn.riseDirection ? ' in the ' + tn.riseDirection : '') + ' that evening.' : '');
      var oddsEl = $('fmNextOdds');
      if (cover && tn.hours.length && tn.hours[tn.hours.length - 1].ms < cover.until) {
        var tv = M.verdict(tn, cover.series);
        oddsEl.textContent = tv.state === 'no-forecast' ? 'Forecast for that night: not yet available.' : 'Forecast for that night: ' + verdictText(tv, tn, tz).replace(/^./, function (c) { return c.toLowerCase(); });
      } else if (st) {
        oddsEl.textContent = 'Too far out for a forecast. History: ' + oddsLine(st, target.local.m - 1).replace(/^S/, 's') + ' The forecast takes over about a week before.';
      } else {
        oddsEl.textContent = oddsReady ? 'No long-running weather station within 50 miles for history; the forecast appears here about a week before.' : 'Loading the odds...';
      }
      var calBtn = $('fmNextCal');
      calBtn.onclick = function () {
        try {
          var blob = new Blob([icsFor(target, tn, place)], {type: 'text/calendar'}), a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = target.name.replace(/[^A-Za-z]+/g, '-').toLowerCase() + '.ics';
          document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
          track('moon_calendar', {kind: 'next'});
        } catch (e) { statusEl.textContent = 'Your browser could not make the calendar file. The full-year file below works too.'; }
      };
      $('fmNext').hidden = false;
    }

    // The year: names, dates and history odds.
    var list = $('fmYear');
    list.innerHTML = '';
    moons.filter(function (f) { return f.ms > now - 36 * HOUR; }).slice(0, 12).forEach(function (f) {
      var li = document.createElement('li');
      var pct = st ? st.seen[f.local.m - 1] : null;
      li.innerHTML = '<span class="fm-y-date">' + esc(day(f.ms, tz, {weekday: 'short', month: 'short', year: f.local.y !== new Date(now).getFullYear() ? 'numeric' : undefined})) + '</span>' +
        '<span class="fm-y-name">' + esc(f.name) + (f.supermoon ? ' <em>supermoon</em>' : '') + (f.blue ? ' <em>blue moon</em>' : '') + '</span>' +
        (pct != null ? '<span class="fm-y-odds" title="Share of past ' + esc(MONTHS[f.local.m - 1]) + ' full moon evenings with the moon seen"><span class="fm-bar"><span style="width:' + pct + '%"></span></span>' + pct + '%</span>' : '<span class="fm-y-odds fm-y-none">-</span>');
      list.appendChild(li);
    });
    $('fmYearNote').textContent = st ? 'Bars show how often the full moon was seen on the evening it rose at ' + st.name + ', ' + st.state + ', 2005 to 2024 (about ' + Math.round(st.nights / 12) + ' evenings per month). Dates are in your time zone.' :
      (oddsReady ? 'History is available within 50 miles of about 580 long-running U.S. airport weather stations; none is that close to this place. Dates are in your time zone.' : 'Dates are in your time zone.');
    var best = $('fmBestMonths');
    if (st) {
      var order = st.seen.map(function (v, i) { return [v, i]; }).filter(function (x) { return x[0] != null; }).sort(function (a, b) { return b[0] - a[0]; });
      best.textContent = 'Clearest full moons here: ' + MONTHS[order[0][1]] + ' (' + order[0][0] + '%) and ' + MONTHS[order[1][1]] + ' (' + order[1][0] + '%). Cloudiest: ' + MONTHS[order[order.length - 1][1]] + ' (' + order[order.length - 1][0] + '%).';
      best.hidden = false;
    } else best.hidden = true;
    $('fmYearWrap').hidden = false;

    var ecl = M.lunarEclipses(now, 3, place.lat, place.lon), eul = $('fmEclipses');
    eul.innerHTML = '';
    ecl.forEach(function (e) {
      var li = document.createElement('li');
      var kind = e.kind === 'total' ? 'Total lunar eclipse (blood moon)' : e.kind === 'partial' ? 'Partial lunar eclipse' : 'Penumbral lunar eclipse (a faint shading only)';
      li.textContent = day(e.peak, tz, {year: 'numeric'}) + ', peak ' + time(e.peak, tz) + ': ' + kind + '. ' + (e.visible ? 'The moon is up here at the peak.' : 'The moon is below the horizon here at the peak.');
      eul.appendChild(li);
    });
    $('fmEclipseWrap').hidden = false;

    $('fmMeta').textContent = 'Computed for ' + place.lat.toFixed(2) + ', ' + place.lon.toFixed(2) + ' in the ' + tz.replace(/_/g, ' ') + ' time zone. Moon times are for a flat horizon. ' +
      (cover && cover.updated ? 'Cloud forecast from the National Weather Service, updated ' + time(cover.updated, tz) + '. ' : '') +
      (st ? 'History from ' + st.name + ' (' + st.icao + '), computed from NOAA Integrated Surface Database reports; clouds counted below 12,000 feet.' : '');
    var mi = michiganRegion(place);
    $('fmMichigan').hidden = !mi;
    if (mi) $('fmMichiganLink').href = '/michigan-dark-sky-field-guide/?region=' + mi + '&target=moon';
    $('fmResult').hidden = false;
    statusEl.textContent = '';
    if (!tracked && cover !== undefined) { track('moon_result', {state: v.state, full_tonight: tonightFull ? 1 : 0, odds: st ? 1 : 0}); tracked = true; }
  }

  var changePlace = $('fmChange'), originalForm = form.parentNode, originalNext = form.nextSibling;
  var originalStatus = statusEl.parentNode;
  function editPlace(open) {
    changePlace.setAttribute('aria-expanded',String(open));
    changePlace.textContent = open ? 'Cancel' : 'Change';
    if (open) {
      $('fmEdit').append(form,statusEl);
      input.focus();
      input.select();
    } else {
      originalForm.insertBefore(form,originalNext);
      originalStatus.appendChild(statusEl);
      statusEl.textContent = '';
      changePlace.focus({preventScroll:true});
    }
  }
  changePlace.addEventListener('click',function(){editPlace(form.parentNode !== $('fmEdit'));});
  form.addEventListener('keydown',function(e){if(e.key==='Escape' && form.parentNode === $('fmEdit'))editPlace(false);});

  function show(place, opts) {
    if (form.parentNode === $('fmEdit')) editPlace(false);
    if (!place || !validTz(place.tz)) { statusEl.textContent = 'That place could not be used. Try a town name or one of the places below.'; return; }
    var token = ++current;
    try { render(place, undefined, false); } catch (e) { statusEl.textContent = 'Something went wrong working out the moon. Try another place.'; return; }
    if (!(opts && opts.noStore) && !place.auto) store(place);
    if (opts && opts.url) { try { history.replaceState(null, '', opts.url); } catch (e) { /* ignore */ } }
    Promise.all([loadCover(place), loadOdds()]).then(function (res) {
      if (token !== current) return;
      try { render(place, res[0], true); } catch (e) { statusEl.textContent = 'The forecast could not be shown. The moon times above still apply.'; }
    });
  }

  function lookup(q) {
    statusEl.textContent = 'Finding ' + q + '...';
    return fetch('/api/national-geocode?q=' + encodeURIComponent(q)).then(function (r) {
      if (!r.ok) throw new Error('lookup');
      return r.json();
    }).then(function (g) {
      if (!g || !isFinite(g.latitude) || !isFinite(g.longitude)) throw new Error('lookup');
      var name = g.place && g.stateCode ? g.place + ', ' + g.stateCode : (g.displayName || q);
      show({name: name, lat: g.latitude, lon: g.longitude, tz: g.timeZone || browserTz() || 'America/New_York', q: q}, {url: '?q=' + encodeURIComponent(q)});
    }).catch(function () {
      statusEl.textContent = 'Could not find "' + q + '". Typed search covers U.S. towns and ZIP codes; elsewhere, use your location.';
    });
  }

  var shareBtn = $('fmShare');
  if (shareBtn) shareBtn.addEventListener('click', function () {
    var url = location.href, title = document.title;
    if (navigator.share) { navigator.share({title: title, url: url}).then(function () { track('moon_share', {method: 'native'}); }).catch(function () {}); return; }
    var done = function () { shareBtn.textContent = 'Link copied'; setTimeout(function () { shareBtn.textContent = 'Share this place'; }, 2000); track('moon_share', {method: 'copy'}); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { statusEl.textContent = 'Copy this link to share: ' + url; });
    else statusEl.textContent = 'Copy this link to share: ' + url;
  });

  if (!M || !window.Astronomy) { statusEl.textContent = 'The moon calculator did not load. Reload the page to try again.'; return; }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q) return;
    var slug = q.toLowerCase().replace(/,.*$/, '').trim().replace(/\s+/g, '-');
    if (Object.hasOwn(PLACES,slug)) { show(fromPick(slug), {url: '?place=' + slug}); return; }
    lookup(q);
  });

  var locate = $('fmLocate');
  if (locate && navigator.geolocation) {
    locate.addEventListener('click', function () {
      statusEl.textContent = 'Getting your location...';
      navigator.geolocation.getCurrentPosition(function (pos) {
        show({name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude, tz: browserTz() || 'UTC'}, {url: location.pathname});
      }, function () { statusEl.textContent = 'Location is off. Type a town instead, or pick a place below.'; }, {timeout: 10000, maximumAge: 600000});
    });
  } else if (locate) { locate.hidden = true; }

  document.querySelectorAll('[data-place]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); var slug = a.getAttribute('data-place'); show(fromPick(slug), {url: '?place=' + slug}); });
  });

  var params = new URLSearchParams(location.search);
  if (params.get('place') && Object.hasOwn(PLACES,params.get('place'))) show(fromPick(params.get('place')));
  else if (params.get('q')) { input.value = params.get('q'); lookup(params.get('q')); }
  else {
    var last = recall();
    if (last) show(last, {noStore: true});
    else {
      var tz = browserTz(), guess = null;
      Object.keys(PLACES).some(function (k) { if (PLACES[k][3] === tz) { guess = fromPick(k); return true; } return false; });
      if (guess) guess.auto = 'tz';
      else { guess = fromPick('detroit'); guess.auto = 'example'; }
      show(guess, {noStore: true});
    }
  }
})();
