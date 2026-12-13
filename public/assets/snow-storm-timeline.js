// Snow Storm Timeline: geocode a U.S. town or ZIP with the shared national
// geocoder, then ask /api/snow-timeline when the next snow starts and stops.
// The last place is remembered on this device only.
(function () {
  'use strict';
  var form = document.getElementById('stForm');
  if (!form) return;
  var input = document.getElementById('stPlace');
  var statusEl = document.getElementById('stStatus');
  var result = document.getElementById('stResult');
  var KEY = 'snowStormTimeline.lastPlace.v1';
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, value) { var el = $(id); if (el) el.textContent = value; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function store(place) { try { localStorage.setItem(KEY, JSON.stringify(place)); } catch (e) { /* storage off */ } }
  function recall() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) ? v : null; } catch (e) { return null; } }
  function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* analytics off */ } }
  function ampm(s) { return s.replace(' AM', ' a.m.').replace(' PM', ' p.m.'); }
  function when(iso, tz) { return ampm(new Date(iso).toLocaleString('en-US', {timeZone: tz, weekday: 'short', hour: 'numeric'})); }
  function hour(iso, tz) { return ampm(new Date(iso).toLocaleTimeString('en-US', {timeZone: tz, hour: 'numeric'})); }
  function inches(v) { return v < 0.1 ? 'a trace' : v < 1 ? (Math.round(v * 10) / 10) + ' in' : Math.round(v) + ' in'; }
  function odds(v) { return v === null || v === undefined ? 'n/a' : v >= 70 ? '70%+' : v >= 40 ? '40%+' : v >= 10 ? '10%+' : 'Under 10%'; }

  function row(label, value) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = value;
    li.appendChild(a); li.appendChild(b);
    return li;
  }

  function bars(d) {
    var tz = d.location.timeZone, wrap = $('stBars');
    wrap.innerHTML = '';
    var max = Math.max(0.5, Math.max.apply(null, d.hours.map(function (h) { return h.snowIn || 0; })));
    d.hours.forEach(function (h, i) {
      var col = document.createElement('div');
      col.className = 'st-bar' + (h.mix ? ' mix' : '');
      var fill = document.createElement('span');
      fill.style.height = Math.round(((h.snowIn || 0) / max) * 100) + '%';
      col.appendChild(fill);
      col.title = when(h.t, tz) + ': ' + (h.snowIn ? inches(h.snowIn) : 'no snow') + (h.mix ? ', ' + h.mix : '');
      var hr = Number(new Date(h.t).toLocaleString('en-US', {timeZone: tz, hour: 'numeric', hourCycle: 'h23'})) % 24;
      if (hr === 0 || hr === 12) { var lab = document.createElement('em'); lab.textContent = hr === 0 ? new Date(h.t).toLocaleDateString('en-US', {timeZone: tz, weekday: 'short'}) : 'noon'; if (hr === 12) lab.className = 'minor'; col.appendChild(lab); }
      wrap.appendChild(col);
    });
  }

  function render(place, d) {
    var tz = d.location.timeZone, s = d.storm;
    text('stPlaceName', place.name);
    text('stHeadline', d.headline);
    var state = s ? (Date.parse(s.start) <= Date.now() + 1800000 ? 'now' : 'coming') : 'none';
    $('stHeadline').setAttribute('data-state', state);
    text('stNow', d.observed ? 'Now at ' + d.observed.station + ': ' + (d.observed.text || 'no report').toLowerCase() + (d.observed.tempF !== null ? ', ' + d.observed.tempF + '°F' : '') + '.' : '');

    var facts = $('stFacts');
    facts.innerHTML = '';
    $('stStorm').hidden = !s;
    if (s) {
      facts.appendChild(row('Starts', when(s.start, tz)));
      facts.appendChild(row('Heaviest', when(s.heaviest.from, tz) + ' to ' + hour(s.heaviest.to, tz) + (s.heaviest.inches >= 0.1 ? ', ' + inches(s.heaviest.inches) : '')));
      var past = !!s.continuesPastForecast;
      facts.appendChild(row('Ends', past ? 'Still snowing at ' + when(s.end, tz) + ', the end of the detailed forecast' : when(s.end, tz)));
      facts.appendChild(row(past ? 'Total by ' + when(s.end, tz) : 'Total', inches(s.totalIn) + (s.heavy ? ', with bursts of 1 inch an hour or more' : '')));
      if (s.by7am && s.by7am.at !== s.end) facts.appendChild(row('On the ground by ' + when(s.by7am.at, tz), inches(s.by7am.inches)));
      s.commutes.forEach(function (c) { facts.appendChild(row(new Date(c.from).toLocaleDateString('en-US', {timeZone: tz, weekday: 'long'}) + ' ' + c.name + ' commute', 'Snowing' + (c.inches >= 0.1 ? ', about ' + inches(c.inches) + ' during it' : ''))); });
      if (s.mix.length) facts.appendChild(row('Mixed in', s.mix.join(', ')));
      if (s.blowing) facts.appendChild(row('Wind', 'Gusts to ' + s.maxGustMph + ' mph, blowing and drifting snow'));
    }
    text('stShovel', d.shovel || '');
    $('stShovel').hidden = !d.shovel;

    var tb = $('stOdds');
    tb.innerHTML = '';
    $('stOddsWrap').hidden = !d.wpcOdds;
    (d.wpcOdds || []).forEach(function (day) {
      var tr = document.createElement('tr');
      var label = day.valid ? when(day.valid.from, tz) + ' to ' + when(day.valid.to, tz) : 'Day ' + day.day;
      [label, odds(day.snow4), odds(day.snow8), odds(day.snow12), odds(day.ice25)].forEach(function (v, i) {
        var c = document.createElement(i ? 'td' : 'th'); c.textContent = v; if (!i) c.scope = 'row'; tr.appendChild(c);
      });
      tb.appendChild(tr);
    });

    bars(d);
    var al = $('stAlerts');
    al.innerHTML = '';
    d.alerts.forEach(function (a) { var li = document.createElement('li'); li.textContent = a.event + (a.ends ? ' until ' + when(a.ends, tz) : ''); al.appendChild(li); });
    $('stAlertsWrap').hidden = !d.alerts.length;

    var more = (d.storms || []).slice(1).map(function (x) { return 'Then ' + when(x.start, tz) + (x.continuesPastForecast ? ', still going at ' + when(x.end, tz) + ', ' + inches(x.totalIn) + ' by then.' : ' to ' + when(x.end, tz) + ', ' + inches(x.totalIn) + '.'); });
    text('stLater', more.join(' '));

    var updated = d.forecastUpdated ? new Date(d.forecastUpdated) : null;
    $('stMeta').innerHTML = 'NWS forecast issued ' + (updated && !isNaN(updated) ? ampm(updated.toLocaleString('en-US', {timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit'})) : 'recently').replace(/\.$/, '') +
      '. Hourly timing is spread from the forecast’s 6-hour snow amounts using the hourly chance of snow. <a href="' + d.sources.forecastPage + '" rel="noopener">Full NWS forecast for this spot</a> · <a href="' + d.sources.wpc + '" rel="noopener">WPC winter outlook</a>.';
    result.hidden = false;
    track('snow_timeline_result', {state: state});
  }

  // Each search takes a ticket when it starts; an answer whose ticket is not
  // the newest is ignored, so an older search can never replace a newer one.
  function lookup(place, ticket) {
    var my = ticket || ++seq;
    if (my !== seq) return;
    status('Checking the snow forecast for ' + place.name + '…');
    var qs = 'lat=' + (Math.round(place.lat * 100) / 100).toFixed(2) + '&lon=' + (Math.round(place.lon * 100) / 100).toFixed(2);
    return fetch('/api/snow-timeline?' + qs).then(function (r) {
      return r.json().then(function (body) { if (!r.ok) throw new Error(body && body.error || 'Forecast unavailable'); return body; });
    }).then(function (d) {
      if (my !== seq) return;
      status('');
      render(place, d);
      store(place);
    }).catch(function (err) {
      if (my !== seq) return;
      result.hidden = true;
      status((err && err.message ? err.message : 'The forecast is not available right now') + '. Try again in a few minutes.');
    });
  }

  function geocode(q) {
    var my = ++seq;
    status('Finding ' + q + '…');
    return fetch('/api/national-geocode?q=' + encodeURIComponent(q)).then(function (r) {
      return r.json().then(function (b) { if (!r.ok || !isFinite(b.latitude) || !isFinite(b.longitude)) throw new Error('not found'); return b; });
    }).then(function (b) {
      if (my !== seq) return;
      var name = b.place ? b.place + (b.stateCode ? ', ' + b.stateCode : '') : (b.postcode ? b.postcode + (b.stateCode ? ', ' + b.stateCode : '') : b.displayName);
      return lookup({name: name, lat: b.latitude, lon: b.longitude}, my);
    }, function () {
      if (my !== seq) return;
      result.hidden = true;
      status('We could not find "' + q + '". Try a U.S. town with its state, like "Erie, PA", or a ZIP code.');
    });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = (input.value || '').trim();
    if (!q) return;
    try { history.replaceState(null, '', '?q=' + encodeURIComponent(q)); } catch (e) { /* ignore */ }
    geocode(q);
  });

  var locate = $('stLocate');
  if (locate && navigator.geolocation) {
    locate.addEventListener('click', function () {
      var my = ++seq;
      status('Finding your location…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        lookup({name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude}, my);
      }, function () { if (my === seq) status('Location was not shared. Type a town or ZIP instead.'); }, {timeout: 10000, maximumAge: 600000});
    });
  } else if (locate) {
    locate.hidden = true;
  }

  var q0 = (new URLSearchParams(location.search).get('q') || '').trim().slice(0, 100);
  if (q0) { input.value = q0; geocode(q0); }
  else {
    var last = recall();
    if (last) { input.value = last.name === 'Your location' ? '' : last.name; lookup(last); }
  }
})();
