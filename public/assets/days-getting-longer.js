/* Days Getting Longer: daylight gained since the shortest day, for any place.
   All sun math runs in the browser (daylight-core.js); the only network call is
   the shared U.S. place lookup when a visitor types a town. */
(function () {
  'use strict';
  var D = window.DaylightCore;
  var KEY = 'daysGettingLonger.lastPlace.v1';
  var PLACES = {
    'detroit': ['Detroit, MI', 42.3314, -83.0458, 'America/Detroit'],
    'grand-rapids': ['Grand Rapids, MI', 42.9634, -85.6681, 'America/Detroit'],
    'bay-city': ['Bay City, MI', 43.5945, -83.8889, 'America/Detroit'],
    'marquette': ['Marquette, MI', 46.5436, -87.3954, 'America/Detroit'],
    'chicago': ['Chicago, IL', 41.8781, -87.6298, 'America/Chicago'],
    'minneapolis': ['Minneapolis, MN', 44.9778, -93.265, 'America/Chicago'],
    'new-york': ['New York, NY', 40.7128, -74.006, 'America/New_York'],
    'boston': ['Boston, MA', 42.3601, -71.0589, 'America/New_York'],
    'miami': ['Miami, FL', 25.7617, -80.1918, 'America/New_York'],
    'denver': ['Denver, CO', 39.7392, -104.9903, 'America/Denver'],
    'phoenix': ['Phoenix, AZ', 33.4484, -112.074, 'America/Phoenix'],
    'los-angeles': ['Los Angeles, CA', 34.0522, -118.2437, 'America/Los_Angeles'],
    'seattle': ['Seattle, WA', 47.6062, -122.3321, 'America/Los_Angeles'],
    'anchorage': ['Anchorage, AK', 61.2181, -149.9003, 'America/Anchorage'],
    'fairbanks': ['Fairbanks, AK', 64.8378, -147.7164, 'America/Anchorage'],
    'toronto': ['Toronto, Ontario', 43.6532, -79.3832, 'America/Toronto'],
    'london': ['London, UK', 51.5074, -0.1278, 'Europe/London'],
    'edinburgh': ['Edinburgh, UK', 55.9533, -3.1883, 'Europe/London'],
    'dublin': ['Dublin, Ireland', 53.3498, -6.2603, 'Europe/Dublin'],
    'sydney': ['Sydney, Australia', -33.8688, 151.2093, 'Australia/Sydney'],
    'melbourne': ['Melbourne, Australia', -37.8136, 144.9631, 'Australia/Melbourne'],
    'auckland': ['Auckland, New Zealand', -36.8485, 174.7633, 'Pacific/Auckland']
  };
  var $ = function (id) { return document.getElementById(id); };
  var form = $('dlForm'), input = $('dlPlace'), statusEl = $('dlStatus'), result = $('dlResult');
  var tracked = false;

  function fromPick(slug) { var p = PLACES[slug]; return p ? {name: p[0], lat: p[1], lon: p[2], tz: p[3], slug: slug} : null; }
  function store(place) { try { localStorage.setItem(KEY, JSON.stringify(place)); } catch (e) { /* storage off */ } }
  function recall() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) && v.tz ? v : null; } catch (e) { return null; } }
  function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* analytics off */ } }
  function browserTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  function validTz(tz) { try { new Intl.DateTimeFormat('en-US', {timeZone: tz}); return true; } catch (e) { return false; } }

  function dur(ms, withSeconds) {
    var neg = ms < 0, s = Math.round(Math.abs(ms) / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    var out;
    if (h) out = h + ' hr ' + m + ' min';
    else if (m && (withSeconds || m < 10)) out = m + ' min ' + (sec ? sec + ' s' : '');
    else if (m) out = m + ' min';
    else out = sec + ' s';
    return (neg ? '-' : '') + out.trim();
  }
  function dateLabel(iso, weekday) {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {timeZone: 'UTC', weekday: weekday ? 'long' : undefined, month: 'long', day: 'numeric', year: weekday === 'year' ? 'numeric' : undefined});
  }
  function timeLabel(ms, tz) { return new Date(Math.round(ms / 60000) * 60000).toLocaleTimeString('en-US', {timeZone: tz, hour: 'numeric', minute: '2-digit'}); }
  function clockLabel(min) { var h = Math.floor(min / 60), m = min % 60; return ((h + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' a.m.' : ' p.m.'); }

  function li(label, value, past) {
    var el = document.createElement('li');
    if (past) el.className = 'past';
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    el.appendChild(a); el.appendChild(b);
    return el;
  }

  function chart(place, today) {
    var pts = D.yearCurve(place.lat, place.lon, place.tz, today, 3);
    var wrapW = ($('dlChartWrap') && $('dlChartWrap').clientWidth) || 640;
    var W = Math.max(300, Math.min(640, wrapW)), H = 180, L = 34, B = 22, max = 24 * 3600000;
    var lo = Math.min.apply(null, pts.map(function (p) { return p.length; })), hi = Math.max.apply(null, pts.map(function (p) { return p.length; }));
    var ymin = Math.max(0, Math.floor(lo / 3600000) - 1) * 3600000, ymax = Math.min(max, Math.ceil(hi / 3600000) + 1) * 3600000;
    var x = function (i) { return L + (W - L - 6) * i / (pts.length - 1); };
    var y = function (v) { return 8 + (H - B - 8) * (1 - (v - ymin) / (ymax - ymin)); };
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.length).toFixed(1); }).join(' ');
    var ti = D.daysBetween(today.slice(0, 4) + '-01-01', today) / 3;
    var todayLen = D.riseSet(today, place.lat, place.lon, place.tz).length;
    var svg = '<svg class="dl-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Hours of daylight through the year in ' + place.name.replace(/[<&"]/g, '') + ', with today marked">';
    for (var h = Math.ceil(ymin / 3600000); h * 3600000 <= ymax; h += (ymax - ymin > 12 * 3600000 ? 4 : 2)) {
      svg += '<line x1="' + L + '" x2="' + W + '" y1="' + y(h * 3600000).toFixed(1) + '" y2="' + y(h * 3600000).toFixed(1) + '" stroke="#e3d9c8"/><text x="2" y="' + (y(h * 3600000) + 4).toFixed(1) + '">' + h + 'h</text>';
    }
    ['Jan', 'Apr', 'Jul', 'Oct'].forEach(function (m, k) { svg += '<text x="' + x(k * 30.4).toFixed(1) + '" y="' + (H - 6) + '">' + m + '</text>'; });
    svg += '<path d="' + d + '" fill="none" stroke="#9a4b00" stroke-width="2.5"/>';
    if (todayLen != null) svg += '<circle cx="' + x(ti).toFixed(1) + '" cy="' + y(todayLen).toFixed(1) + '" r="6" fill="#f2a516" stroke="#1f2546" stroke-width="2"/><text x="' + Math.min(W - 40, x(ti) + 9).toFixed(1) + '" y="' + (y(todayLen) - 9).toFixed(1) + '" style="fill:#1f2546;font-weight:700">Today</text>';
    return svg + '</svg>';
  }

  function render(place) {
    var today = D.localDate(Date.now(), place.tz);
    var s = D.summary(place.lat, place.lon, place.tz, today);
    $('dlPlaceName').textContent = place.name + (place.auto === 'tz' ? ' (from your time zone)' : place.auto === 'example' ? ' (an example; pick your place below)' : '');
    var answer = $('dlAnswer'), big = $('dlBig'), sub = $('dlSub'), extra = $('dlExtra');
    var state = s.polar === 'night' ? 'polar' : s.polar === 'day' ? 'midnight-sun' : (s.lengthening ? 'lengthening' : 'shortening');
    answer.setAttribute('data-state', state);
    extra.hidden = true;
    if (state === 'polar') {
      answer.textContent = 'The sun stays below the horizon today.';
      big.textContent = s.sunReturns ? dateLabel(s.sunReturns.date) : '';
      sub.textContent = s.sunReturns ? 'The sun is due back above the horizon on ' + dateLabel(s.sunReturns.date, true) + ', for ' + dur(s.sunReturns.length) + ', and each day after that gets longer quickly.' : '';
    } else if (state === 'midnight-sun') {
      answer.textContent = 'The sun does not set here today.';
      big.textContent = '24 hours';
      sub.textContent = 'of daylight. ' + (s.nextShortest ? 'The shortest day comes ' + dateLabel(s.nextShortest.date, true) + '.' : '');
    } else if (state === 'lengthening' && s.changeTomorrow != null && s.changeTomorrow < 0) {
      answer.textContent = 'Today is the longest day of the year.';
      big.textContent = '+' + dur(s.sinceShortest, true);
      sub.textContent = 'Daylight gained since the shortest day, ' + dateLabel(s.lastShortest.date, 'year') + '. From tomorrow the days get shorter, starting with ' + dur(-s.changeTomorrow, true) + ' less.';
    } else if (state === 'shortening' && s.changeTomorrow != null && s.changeTomorrow > 0) {
      answer.textContent = 'Today is the shortest day of the year.';
      big.textContent = dur(s.length);
      sub.textContent = 'of daylight. From tomorrow the days get longer, starting with ' + dur(s.changeTomorrow, true) + ' more.';
    } else if (state === 'lengthening') {
      answer.textContent = 'Yes, the days are getting longer.';
      big.textContent = '+' + dur(s.sinceShortest, true);
      sub.textContent = 'Daylight gained since the shortest day, ' + dateLabel(s.lastShortest.date, 'year') + '. Today is ' + dur(s.changeSinceYesterday, true) + ' longer than yesterday' + (s.changeTomorrow != null ? ', and tomorrow adds ' + dur(s.changeTomorrow, true) + '.' : '.');
      if (s.nextLongest && D.daysBetween(today, s.nextLongest.date) <= 120) {
        extra.textContent = 'The days keep getting longer until the longest day, ' + dateLabel(s.nextLongest.date, true) + ', with ' + dur(s.nextLongest.length) + ' of daylight.';
        extra.hidden = false;
      }
    } else {
      answer.textContent = 'Not yet. The days are still getting shorter.';
      big.textContent = s.daysUntilShortest === 0 ? 'Today' : s.daysUntilShortest + (s.daysUntilShortest === 1 ? ' day' : ' days');
      sub.textContent = 'until the shortest day, ' + dateLabel(s.nextShortest.date, true) + ', with ' + dur(s.nextShortest.length) + ' of daylight. Today is ' + dur(-s.changeSinceYesterday, true) + ' shorter than yesterday.';
      if (s.earliestSunset && s.earliestSunset.date <= today && s.daysUntilShortest <= 45) {
        var later = D.localMinutes(s.set, place.tz) - s.earliestSunset.setMin;
        extra.textContent = 'The evenings have already turned the corner: the earliest sunset was ' + dateLabel(s.earliestSunset.date) + ' at ' + timeLabel(s.earliestSunset.set, place.tz) + (later > 0 ? ', and sunset is now ' + later + ' min later than that.' : '.') + ' Mornings keep getting darker until ' + dateLabel(s.latestSunrise.date) + '.';
        extra.hidden = false;
      }
    }

    var todayList = $('dlToday');
    todayList.innerHTML = '';
    [['Sunrise', s.rise != null ? timeLabel(s.rise, place.tz) : 'None'], ['Sunset', s.set != null ? timeLabel(s.set, place.tz) : 'None'], ['Daylight', s.length != null ? dur(s.length) : '0 hr']].forEach(function (r) {
      var el = document.createElement('li'); var b = document.createElement('b'); b.textContent = r[1]; var sp = document.createElement('span'); sp.textContent = r[0];
      el.appendChild(b); el.appendChild(sp); todayList.appendChild(el);
    });

    var miles = $('dlMiles');
    miles.innerHTML = '';
    if (s.earliestSunset) miles.appendChild(li('Earliest sunset (evenings get lighter after this)', dateLabel(s.earliestSunset.date) + ', ' + timeLabel(s.earliestSunset.set, place.tz), s.earliestSunset.date < today));
    if (s.winterSolstice) miles.appendChild(li('Shortest day (' + dur(s.winterSolstice.length) + ' of daylight)', dateLabel(s.winterSolstice.date), s.winterSolstice.date < today));
    if (s.latestSunrise) miles.appendChild(li('Latest sunrise (mornings get lighter after this)', dateLabel(s.latestSunrise.date) + ', ' + timeLabel(s.latestSunrise.rise, place.tz), s.latestSunrise.date < today));
    s.milestones.forEach(function (m) {
      var label = m.kind === 'sunset' ? 'First sunset at or after ' + clockLabel(m.minutes) : 'First day with ' + m.hours + ' hours of daylight';
      var jump = m.kind === 'sunset' && D.localMinutes(m.set, place.tz) - m.minutes >= 30 ? ' (clocks go forward)' : '';
      miles.appendChild(li(label, dateLabel(m.date) + (m.kind === 'sunset' ? ', ' + timeLabel(m.set, place.tz) + jump : ''), m.date < today));
    });
    $('dlChartWrap').innerHTML = chart(place, today);
    $('dlMeta').textContent = 'Computed for ' + place.lat.toFixed(2) + ', ' + place.lon.toFixed(2) + ' in the ' + place.tz.replace(/_/g, ' ') + ' time zone, rounded to the minute. Times are for a flat horizon; hills and buildings make your own sunrise later and sunset earlier.';
    result.hidden = false;
    statusEl.textContent = '';
    if (!tracked) { track('daylight_result', {state: state, hemisphere: s.hemisphere}); tracked = true; }
  }

  function show(place, opts) {
    if (!place || !validTz(place.tz)) { statusEl.textContent = 'That place could not be used. Try a town name or one of the places below.'; return; }
    try { render(place); } catch (e) { statusEl.textContent = 'Something went wrong working out the times. Try another place.'; return; }
    if (!(opts && opts.noStore) && !place.auto) store(place);
    if (opts && opts.url) { try { history.replaceState(null, '', opts.url); } catch (e) { /* ignore */ } }
  }

  function lookup(q) {
    statusEl.textContent = 'Finding ' + q + '...';
    return fetch('/api/national-geocode?q=' + encodeURIComponent(q)).then(function (r) {
      if (!r.ok) throw new Error('lookup');
      return r.json();
    }).then(function (g) {
      if (!g || !isFinite(g.latitude) || !isFinite(g.longitude)) throw new Error('lookup');
      var name = g.place && g.stateCode ? g.place + ', ' + g.stateCode : (g.displayName || q);
      show({name: name, lat: g.latitude, lon: g.longitude, tz: g.timeZone || browserTz() || 'America/New_York'}, {url: '?q=' + encodeURIComponent(q)});
    }).catch(function () {
      statusEl.textContent = 'Could not find "' + q + '". Typed search covers U.S. towns and ZIP codes; for other countries use your location or a place below.';
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q) return;
    var slug = q.toLowerCase().replace(/,.*$/, '').trim().replace(/\s+/g, '-');
    if (PLACES[slug]) { show(fromPick(slug), {url: '?place=' + slug}); return; }
    lookup(q);
  });

  var locate = $('dlLocate');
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

  // First answer with no typing: a shared link, the last place, or a place in the visitor's time zone.
  var params = new URLSearchParams(location.search);
  if (params.get('place') && PLACES[params.get('place')]) show(fromPick(params.get('place')));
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
