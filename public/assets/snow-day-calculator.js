// Snow Day Calculator: geocode a U.S. town or ZIP with the shared national
// geocoder, then ask /api/snow-day for the next school morning. The last place
// is remembered on this device only, so a return visit opens straight to it.
(function () {
  'use strict';
  var form = document.getElementById('sdForm');
  if (!form) return;
  var input = document.getElementById('sdPlace');
  var statusEl = document.getElementById('sdStatus');
  var result = document.getElementById('sdResult');
  var KEY = 'snowDayCalculator.lastPlace.v1';
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, value) { var el = $(id); if (el) el.textContent = value; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function store(place) { try { localStorage.setItem(KEY, JSON.stringify(place)); } catch (e) { /* storage off */ } }
  function recall() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && isFinite(v.lat) && isFinite(v.lon) ? v : null; } catch (e) { return null; } }
  function track(name, params) { try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* analytics off */ } }

  function looksCanadian(q) {
    return /,\s*(on|ontario|qc|quebec|québec|bc|ab|mb|sk|ns|nb|nl|pe|canada)\s*$/i.test(q) || /\bcanada\b/i.test(q) || /^[a-z]\d[a-z]\s?\d[a-z]\d$/i.test(q.trim());
  }

  function morningLabel(date) {
    var d = new Date(date + 'T12:00:00Z');
    return d.toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC'});
  }
  function li(list, html) { var el = document.createElement('li'); el.innerHTML = html; list.appendChild(el); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }

  function render(place, d) {
    var e = d.estimate, i = d.inputs;
    text('sdPlaceName', place.name);
    text('sdPercent', e.percent + '%');
    $('sdPercent').setAttribute('data-band', e.band.key);
    text('sdVerdict', e.band.label);
    text('sdMorning', 'For school on ' + morningLabel(d.schoolMorning));
    var note = [];
    if (e.onBreak) note.push('Most districts are on winter break that day, so check your school calendar first.');
    if (e.delayMoreLikely) note.push('A two-hour delay may be more likely than a full closure.');
    if (!d.forecastCoversMorning) note.push('The forecast does not yet reach that whole morning, so the estimate is partial.');
    $('sdNote').hidden = !note.length;
    text('sdNote', note.join(' '));

    var list = $('sdFactors');
    list.innerHTML = '';
    li(list, '<strong>Snow, 6 p.m. to 8 a.m.:</strong> ' + esc(i.overnightSnowInches) + ' in' +
      (i.snowBeforeEveningInches > 0 ? ' (plus ' + esc(i.snowBeforeEveningInches) + ' in earlier that day)' : '') +
      ' against a local closing threshold of about ' + esc(e.threshold.snowInches) + ' in');
    li(list, '<strong>Ice from freezing rain overnight:</strong> ' + (i.iceInches > 0 ? esc(i.iceInches) + ' in' : 'none forecast'));
    li(list, '<strong>Coldest wind chill at bus time, 5 to 8 a.m.:</strong> ' +
      (i.coldestMorningWindChillF == null ? 'not available' : esc(i.coldestMorningWindChillF) + '°F') +
      ' (local cold line about ' + esc(e.threshold.windChillF) + '°F)');
    if (i.alerts && i.alerts.length) {
      li(list, '<strong>Active NWS alerts:</strong> ' + i.alerts.map(function (a) { return esc(a.event); }).join(', '));
    } else {
      li(list, '<strong>Active NWS winter alerts:</strong> none for this point');
    }
    if (i.normalSeasonalSnowInches != null && i.climateStation) {
      li(list, '<strong>Normal snowfall here:</strong> about ' + esc(Math.round(i.normalSeasonalSnowInches)) + ' in a season at ' +
        esc(i.climateStation.name.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); })) + ', ' + esc(i.climateStation.km) + ' km away');
    }
    var updated = d.forecastUpdated ? new Date(d.forecastUpdated) : null;
    $('sdMeta').innerHTML = 'NWS forecast issued ' + (updated && !isNaN(updated) ? esc(updated.toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'})) : 'recently') +
      '. <a href="' + esc(d.sources.forecastPage) + '" rel="noopener">See the full NWS forecast for this spot</a>.';
    result.hidden = false;
  }

  function lookup(place) {
    var my = ++seq;
    status('Checking tonight’s forecast for ' + place.name + '…');
    var q = new URLSearchParams({lat: (Math.round(place.lat * 100) / 100).toFixed(2), lon: (Math.round(place.lon * 100) / 100).toFixed(2)});
    return fetch('/api/snow-day?' + q.toString()).then(function (r) {
      return r.json().then(function (body) { if (!r.ok) throw new Error(body && body.error || 'Forecast unavailable'); return body; });
    }).then(function (d) {
      if (my !== seq) return;
      status('');
      render(place, d);
      store(place);
      track('snow_day_result', {band: d.estimate.band.key});
    }).catch(function (err) {
      if (my !== seq) return;
      result.hidden = true;
      status((err && err.message ? err.message : 'The forecast is not available right now') + '. Try again in a few minutes.');
    });
  }

  function geocode(q) {
    if (looksCanadian(q)) {
      result.hidden = true;
      status('Canadian towns are not covered yet. This calculator uses the U.S. National Weather Service forecast.');
      return Promise.resolve();
    }
    status('Finding ' + q + '…');
    return fetch('/api/national-geocode?q=' + encodeURIComponent(q)).then(function (r) {
      return r.json().then(function (b) { if (!r.ok || !isFinite(b.latitude) || !isFinite(b.longitude)) throw new Error('not found'); return b; });
    }).then(function (b) {
      var name = b.place ? b.place + (b.stateCode ? ', ' + b.stateCode : '') : (b.postcode ? b.postcode + (b.stateCode ? ', ' + b.stateCode : '') : b.displayName);
      return lookup({name: name, lat: b.latitude, lon: b.longitude});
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

  var locate = document.getElementById('sdLocate');
  if (locate && navigator.geolocation) {
    locate.addEventListener('click', function () {
      status('Finding your location…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        lookup({name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude});
      }, function () { status('Location was not shared. Type a town or ZIP instead.'); }, {timeout: 10000, maximumAge: 600000});
    });
  } else if (locate) {
    locate.hidden = true;
  }

  var params = new URLSearchParams(location.search);
  var q0 = (params.get('q') || '').trim().slice(0, 100);
  if (q0) { input.value = q0; geocode(q0); }
  else {
    var last = recall();
    if (last) { input.value = last.name === 'Your location' ? '' : last.name; lookup(last); }
  }
})();
