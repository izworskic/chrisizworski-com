// Black Ice Tonight: geocode a U.S. town or ZIP with the shared national geocoder,
// then ask /api/black-ice for the overnight road ice risk. The last place and the
// visitor's snow-on-the-ground answer are remembered on this device only.
(function () {
  'use strict';
  var form = document.getElementById('biForm');
  if (!form) return;
  var input = document.getElementById('biPlace');
  var statusEl = document.getElementById('biStatus');
  var result = document.getElementById('biResult');
  var KEY = 'blackIceTonight.lastPlace.v1';
  var SNOW_KEY = 'blackIceTonight.snowOnGround.v1';
  var seq = 0, current = null;

  function $(id) { return document.getElementById(id); }
  function text(id, value) { var el = $(id); if (el) el.textContent = value; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function store(place) { try { localStorage.setItem(KEY, JSON.stringify(place)); } catch (e) { /* storage off */ } }
  function recall() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) ? v : null; } catch (e) { return null; } }
  function snowAnswer() { try { var v = JSON.parse(localStorage.getItem(SNOW_KEY) || 'null'); return v && Date.now() - v.at < 36 * 3600000 ? v.value : null; } catch (e) { return null; } }
  function setSnowAnswer(value) { try { localStorage.setItem(SNOW_KEY, JSON.stringify({value: value, at: Date.now()})); } catch (e) { /* storage off */ } }
  function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* analytics off */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }

  function hourLabel(iso, tz) {
    return new Date(iso).toLocaleTimeString('en-US', {timeZone: tz, hour: 'numeric'}).replace(' AM', ' a.m.').replace(' PM', ' p.m.');
  }
  function end(s) { return /\.$/.test(s) ? s : s + '.'; }
  function when(d) {
    var tz = d.location.timeZone;
    var hour = Number(new Date().toLocaleString('en-US', {timeZone: tz, hour: 'numeric', hourCycle: 'h23'}));
    return hour < 10 ? 'this morning' : 'tonight';
  }

  function render(place, d) {
    var tz = d.location.timeZone, r = d.risk, t = d.timing;
    text('biPlaceName', place.name);
    var verdict = $('biVerdict');
    var morning = when(d) === 'this morning';
    verdict.textContent = r.label + ' ' + when(d);
    verdict.setAttribute('data-level', r.level);
    text('biWindow', morning ? 'From now through 10 a.m. today.' : 'From now through 10 a.m. tomorrow.');

    var timing = [];
    if (t.freezeStarts) {
      var freezeNow = new Date(t.freezeStarts).getTime() <= Date.now();
      timing.push(freezeNow ? 'Bridges are at or below freezing now.' : end('Bridges drop below freezing about ' + hourLabel(t.freezeStarts, tz)));
      timing.push('Coldest about ' + hourLabel(t.coldest.at, tz) + ': air ' + t.coldest.airF + '°F, bridges near ' + t.coldest.bridgeF + '°F.');
      if (t.thawsBy) timing.push(end('Back above freezing by about ' + hourLabel(t.thawsBy, tz)));
    } else {
      timing.push('Coldest about ' + hourLabel(t.coldest.at, tz) + ': air ' + t.coldest.airF + '°F, bridges near ' + t.coldest.bridgeF + '°F.');
    }
    text('biTiming', timing.join(' '));

    var list = $('biWays');
    list.innerHTML = '';
    r.ways.forEach(function (w) {
      var li = document.createElement('li');
      li.setAttribute('data-level', w.level);
      li.textContent = w.text;
      list.appendChild(li);
    });

    var ask = $('biAsk');
    if (d.snowOnGroundHint) { text('biAskText', d.snowOnGroundHint); ask.hidden = false; }
    else ask.hidden = true;

    var strip = $('biHours');
    strip.innerHTML = '';
    d.hours.forEach(function (h) {
      var li = document.createElement('li');
      var frozen = h.bridgeF <= 32;
      li.className = frozen ? 'frozen' : '';
      li.innerHTML = '<span class="bi-h">' + esc(hourLabel(h.t, tz)) + '</span><b>' + esc(h.airF) + '°</b><span class="bi-b">bridge ' + esc(h.bridgeF) + '°</span>' +
        (h.precip ? '<span class="bi-p">' + esc(h.precip === 'freezing' ? 'freezing rain' : h.precip) + '</span>' : '');
      strip.appendChild(li);
    });

    var facts = [];
    if (d.observed) facts.push('Last report at ' + d.observed.station + ' (' + Math.round(d.observed.km) + ' km away): ' + d.observed.latestF + '°F, ' + (d.observed.latestText || 'no weather noted').toLowerCase() + (d.observed.rainLast12hIn > 0 ? '; ' + d.observed.rainLast12hIn + ' in of rain in the last 12 hours' : '') + '.');
    facts.push(d.alerts.length ? 'Active NWS alerts: ' + d.alerts.map(function (a) { return a.event; }).join(', ') + '.' : 'No winter alerts from the National Weather Service for this spot right now.');
    text('biFacts', facts.join(' '));

    var updated = d.forecastUpdated ? new Date(d.forecastUpdated) : null;
    var roads = place.state === 'MI' ? '<a href="https://mdotjboss.state.mi.us/MiDrive/map" rel="noopener">MDOT Mi Drive road conditions</a>' : '<a href="' + esc(d.sources.roads) + '" rel="noopener">your state’s road conditions</a>';
    $('biMeta').innerHTML = 'NWS forecast issued ' + (updated && !isNaN(updated) ? esc(updated.toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'})) : 'recently') +
      '. This is an estimate from forecasts, not a road sensor. Check ' + roads + ' and the <a href="' + esc(d.sources.forecastPage) + '" rel="noopener">full NWS forecast for this spot</a>.';
    result.hidden = false;
  }

  function lookup(place) {
    var my = ++seq;
    current = place;
    status('Checking the overnight forecast for ' + place.name + '…');
    var params = {lat: (Math.round(place.lat * 100) / 100).toFixed(2), lon: (Math.round(place.lon * 100) / 100).toFixed(2)};
    var snow = snowAnswer();
    if (snow === true) params.snow = '1';
    if (snow === false) params.snow = '0';
    return fetch('/api/black-ice?' + new URLSearchParams(params).toString()).then(function (r) {
      return r.json().then(function (body) { if (!r.ok) throw new Error(body && body.error || 'Forecast unavailable'); return body; });
    }).then(function (d) {
      if (my !== seq) return;
      status('');
      render(place, d);
      store(place);
      track('black_ice_result', {level: d.risk.level});
    }).catch(function (err) {
      if (my !== seq) return;
      result.hidden = true;
      status((err && err.message ? err.message : 'The forecast is not available right now') + '. Try again in a few minutes.');
    });
  }

  function geocode(q) {
    status('Finding ' + q + '…');
    return fetch('/api/national-geocode?q=' + encodeURIComponent(q)).then(function (r) {
      return r.json().then(function (b) { if (!r.ok || !isFinite(b.latitude) || !isFinite(b.longitude)) throw new Error('not found'); return b; });
    }).then(function (b) {
      var name = b.place ? b.place + (b.stateCode ? ', ' + b.stateCode : '') : (b.postcode ? b.postcode + (b.stateCode ? ', ' + b.stateCode : '') : b.displayName);
      return lookup({name: name, lat: b.latitude, lon: b.longitude, state: b.stateCode || null});
    }).catch(function () {
      result.hidden = true;
      status('We could not find "' + q + '". Try a U.S. town with its state, like "Flint, MI", or a ZIP code.');
    });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = (input.value || '').trim();
    if (!q) return;
    try { history.replaceState(null, '', '?q=' + encodeURIComponent(q)); } catch (e) { /* ignore */ }
    geocode(q);
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-snow]'), function (b) {
    b.addEventListener('click', function () {
      setSnowAnswer(b.getAttribute('data-snow') === '1');
      if (current) lookup(current);
    });
  });

  var locate = $('biLocate');
  if (locate && navigator.geolocation) {
    locate.addEventListener('click', function () {
      status('Finding your location…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        lookup({name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude, state: null});
      }, function () { status('Location was not shared. Type a town or ZIP instead.'); }, {timeout: 10000, maximumAge: 600000});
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
