(function () {
  'use strict';
  var form = document.getElementById('wfForm');
  if (!form) return;
  var input = document.getElementById('wfPlace');
  var statusEl = document.getElementById('wfStatus');
  var result = document.getElementById('wfResult');
  var KEY = 'wildfireSmoke.lastPlace.v1';
  var seq = 0;

  var PARKS = {
    'yosemite-ca': { name: 'Yosemite Valley, CA', id: 'yosemite-ca' },
    'lake-tahoe-ca': { name: 'Lake Tahoe Basin, CA / NV', id: 'lake-tahoe-ca' },
    'yellowstone-wy': { name: 'Yellowstone National Park, WY', id: 'yellowstone-wy' },
    'glacier-mt': { name: 'Glacier National Park, MT', id: 'glacier-mt' },
    'bend-sisters-or': { name: 'Bend & Three Sisters, OR', id: 'bend-sisters-or' },
    'zion-ut': { name: 'Zion National Park, UT', id: 'zion-ut' },
    'rocky-mountain-co': { name: 'Rocky Mountain National Park, CO', id: 'rocky-mountain-co' },
    'olympic-wa': { name: 'Olympic National Park, WA', id: 'olympic-wa' },
    'crater-lake-or': { name: 'Crater Lake National Park, OR', id: 'crater-lake-or' },
    'grand-canyon-az': { name: 'Grand Canyon South Rim, AZ', id: 'grand-canyon-az' },
    'sequoia-ca': { name: 'Sequoia & Kings Canyon, CA', id: 'sequoia-ca' },
    'big-sur-ca': { name: 'Big Sur Coast, CA', id: 'big-sur-ca' },
    'smokies-tn-nc': { name: 'Great Smoky Mountains, TN / NC', id: 'smokies-tn-nc' },
    'acadia-me': { name: 'Acadia National Park, ME', id: 'acadia-me' },
    'adirondacks-ny': { name: 'Adirondack High Peaks, NY', id: 'adirondacks-ny' },
    'boundary-waters-mn': { name: 'Boundary Waters (Ely), MN', id: 'boundary-waters-mn' },
  };

  function $(id) { return document.getElementById(id); }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function store(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }
  function recall() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

  function fmtHour(iso) {
    var m = String(iso || '').match(/T(\d{2})/);
    if (!m) return '';
    var h = Number(m[1]);
    if (h === 0) return '12 a.m.';
    if (h === 12) return '12 p.m.';
    return h > 12 ? (h - 12) + ' p.m.' : h + ' a.m.';
  }

  function row(k, v) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = k;
    var b = document.createElement('span'); b.textContent = v;
    li.appendChild(a); li.appendChild(b);
    return li;
  }

  function band(aqi) {
    if (aqi <= 50) return '';
    if (aqi <= 100) return 'mod';
    if (aqi <= 150) return 'usg';
    return 'bad';
  }

  function categoryWord(aqi) {
    if (aqi <= 50) return 'Good';
    if (aqi <= 100) return 'Moderate';
    if (aqi <= 150) return 'Unhealthy for sensitive groups';
    if (aqi <= 200) return 'Unhealthy';
    return 'Very unhealthy';
  }

  function render(d) {
    var alertEl = $('wfAlert');
    var hasAlerts = Array.isArray(d.alerts) && d.alerts.length > 0;
    var none = d.alertStatus === 'none' && Array.isArray(d.alerts) && !hasAlerts;
    var unknown = !hasAlerts && !none;
    alertEl.hidden = false;
    alertEl.className = none ? 'wf-meta' : 'wf-alert';
    alertEl.textContent = hasAlerts ? 'NWS alert — ' + d.alerts.map(function (a) { return a.event; }).join(', ')
      : none ? 'No matching NWS fire or air quality alerts at the last check.'
      : 'NWS fire or air quality alerts unavailable. ';
    if (unknown) {
      var link = document.createElement('a');
      link.href = 'https://www.weather.gov/';
      link.textContent = 'Check weather.gov';
      alertEl.appendChild(link);
    }
    text('wfPlaceName', d.label);
    var lvl = d.status === 'NO-GO' ? 'bad' : d.status === 'CAUTION' ? 'caution' : 'good';
    var vEl = $('wfVerdict');
    vEl.setAttribute('data-level', lvl);
    vEl.textContent = d.headline;
    if (unknown && d.status === 'GO') {
      vEl.setAttribute('data-level', 'caution');
      vEl.textContent = 'Check current alerts before deciding.';
    }

    var clean = d.cleanWindow
      ? fmtHour(d.cleanWindow.start) + ' to ' + fmtHour(d.cleanWindow.end) + ' (avg AQI ' + d.cleanWindow.avgAqi + ')'
      : 'Now';
    text('wfSummary', 'Fine smoke (PM2.5) is ' + d.currentPm25 + ' µg/m³ right now. Forecast peaks at US AQI ' + d.maxAqi48 + ' over the next two days.');

    var facts = $('wfFacts');
    facts.innerHTML = '';
    facts.appendChild(row('US AQI right now', d.currentAqi + ' (' + categoryWord(d.currentAqi) + ')'));
    facts.appendChild(row('Fine smoke (PM2.5)', d.currentPm25 + ' µg/m³'));
    facts.appendChild(row('Cleanest 3-hour window', clean));
    facts.appendChild(row('Strenuous hike / run', d.exertionCalls && d.exertionCalls.strenuous === 'NO-GO' ? 'Skip' : unknown ? 'Check alerts' : d.exertionCalls && d.exertionCalls.strenuous === 'CAUTION' ? 'Shorten climbs' : 'No AQI restriction'));
    facts.appendChild(row('Kids and sensitive lungs', d.exertionCalls && d.exertionCalls.sensitive === 'NO-GO' ? 'Stay indoors' : unknown ? 'Check alerts' : d.exertionCalls && d.exertionCalls.sensitive === 'CAUTION' ? 'Take it easy' : 'No AQI restriction'));
    facts.appendChild(row('Active fires within 150 miles', d.nearbyFireCount === 0 ? 'None mapped (10+ acres)' : d.nearbyFireCount + ' active — nearest ' + d.nearbyFires[0].distMi + ' mi ' + d.nearbyFires[0].bearing));

    var bars = $('wfBars');
    bars.innerHTML = '';
    var hrs = (d.hourly || []).slice(0, 36);
    var maxAqi = Math.max(100, Math.max.apply(null, hrs.map(function (h) { return h.usAqi || 0; })));
    var cStart = d.cleanWindow ? d.cleanWindow.start : '';
    var cEnd = d.cleanWindow ? d.cleanWindow.end : '';
    hrs.forEach(function (h) {
      var col = document.createElement('div');
      var inClean = cStart && cEnd && h.t >= cStart && h.t <= cEnd;
      col.className = 'wf-bar ' + band(h.usAqi) + (inClean ? ' clean' : '');
      var bar = document.createElement('span');
      bar.style.height = Math.max(8, Math.round((h.usAqi / maxAqi) * 100)) + '%';
      col.appendChild(bar);
      col.title = fmtHour(h.t) + ': AQI ' + h.usAqi + ', PM2.5 ' + h.pm25 + ' µg/m³';
      var m = String(h.t).match(/T(\d{2})/);
      var hr = m ? Number(m[1]) : -1;
      if (hr === 0 || hr === 12) {
        var lab = document.createElement('em');
        lab.textContent = hr === 0 ? '12a' : 'noon';
        if (hr === 12) lab.className = 'minor';
        col.appendChild(lab);
      }
      bars.appendChild(col);
    });

    var firesWrap = $('wfFiresWrap');
    var tb = $('wfFires');
    tb.innerHTML = '';
    if (d.nearbyFires && d.nearbyFires.length) {
      firesWrap.hidden = false;
      d.nearbyFires.forEach(function (f) {
        var tr = document.createElement('tr');
        [f.name + (f.state ? ' (' + f.state + ')' : ''), f.distMi + ' mi ' + f.bearing, Number(f.acres || 0).toLocaleString() + ' ac', f.containedPct != null ? f.containedPct + '%' : '—'].forEach(function (val, idx) {
          var cell = document.createElement(idx ? 'td' : 'th');
          if (!idx) cell.scope = 'row';
          cell.textContent = val;
          tr.appendChild(cell);
        });
        tb.appendChild(tr);
      });
    } else {
      firesWrap.hidden = true;
    }

    var meta = $('wfMeta');
    meta.innerHTML = 'Sources: NIFC WFIGS active wildfire incidents, Open-Meteo EPA air quality, and NWS alerts. '
      + '<a href="' + (d.npsUrl || 'https://fire.airnow.gov/') + '" target="_blank" rel="noopener">Official park / AirNow alerts</a> · '
      + '<a href="https://fire.airnow.gov/" target="_blank" rel="noopener">AirNow Smoke Map</a>.';
    result.hidden = false;
  }

  function fetchSmoke(qs, label, ticket, saveObj) {
    var my = ticket || ++seq;
    if (my !== seq) return;
    result.hidden = true;
    status('Checking smoke and active fires for ' + label + '…');
    fetch('/api/fieldstate-live?domain=wildfire&v=2.1&' + qs, { cache: 'no-store' })
      .then(function (r) { return r.json().then(function (b) { if (!r.ok || b.error) throw new Error(b && b.error || 'Unavailable'); return b; }); })
      .then(function (d) {
        if (my !== seq) return;
        status('');
        render(d);
        if (saveObj) store(saveObj);
      })
      .catch(function (err) {
        if (my !== seq) return;
        result.hidden = true;
        status((err && err.message ? err.message : 'Live smoke data unavailable') + '. Try again in a moment.');
      });
  }

  function lookupQuery(q) {
    var my = ++seq;
    var trimmed = String(q || '').trim();
    if (!trimmed) return;
    result.hidden = true;
    // Match known park ID or park name directly
    var lc = trimmed.toLowerCase();
    for (var id in PARKS) {
      if (id === lc || PARKS[id].name.toLowerCase().indexOf(lc) === 0) {
        fetchSmoke('id=' + encodeURIComponent(id), PARKS[id].name, my, { parkId: id, name: PARKS[id].name });
        return;
      }
    }
    // ZIP and town searches both need a resolved point before checking alerts.
    status('Finding ' + trimmed + '…');
    fetch('/api/national-geocode?q=' + encodeURIComponent(trimmed))
      .then(function (r) { return r.json().then(function (b) { if (!r.ok || !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) throw new Error('not found'); return b; }); })
      .then(function (b) {
        if (my !== seq) return;
        var name = b.place ? b.place + (b.stateCode ? ', ' + b.stateCode : '') : b.displayName;
        var qs = 'lat=' + b.latitude.toFixed(3) + '&lon=' + b.longitude.toFixed(3) + '&label=' + encodeURIComponent(name);
        fetchSmoke(qs, name, my, { lat: b.latitude, lon: b.longitude, name: name });
      })
      .catch(function () {
        if (my !== seq) return;
        result.hidden = true;
        status('We could not find "' + trimmed + '". Try a U.S. town with its state, like "Bend, OR", a ZIP code, or one of the parks below.');
      });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = (input.value || '').trim();
    if (!q) return;
    try { history.replaceState(null, '', '?q=' + encodeURIComponent(q)); } catch (e) {}
    lookupQuery(q);
  });

  document.querySelectorAll('[data-wf-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var p = a.getAttribute('data-wf-pick');
      var label = a.textContent.trim();
      input.value = label;
      if (PARKS[p]) {
        try { history.replaceState(null, '', '?park=' + encodeURIComponent(p)); } catch (e) {}
        fetchSmoke('id=' + encodeURIComponent(p), PARKS[p].name, ++seq, { parkId: p, name: PARKS[p].name });
      } else {
        try { history.replaceState(null, '', '?q=' + encodeURIComponent(p)); } catch (e) {}
        lookupQuery(p);
      }
    });
  });

  var locate = $('wfLocate');
  if (locate && navigator.geolocation) {
    locate.addEventListener('click', function () {
      var my = ++seq;
      result.hidden = true;
      status('Finding your location…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        var qs = 'lat=' + pos.coords.latitude.toFixed(3) + '&lon=' + pos.coords.longitude.toFixed(3) + '&label=' + encodeURIComponent('Your location');
        fetchSmoke(qs, 'Your location', my, null);
      }, function () {
        if (my === seq) status('Location was not shared. Type a town, park, or ZIP instead.');
      }, { timeout: 10000, maximumAge: 600000 });
    });
  } else if (locate) {
    locate.hidden = true;
  }

  var params = new URLSearchParams(location.search);
  var q0 = (params.get('q') || '').trim();
  var p0 = (params.get('park') || '').trim();
  var z0 = (params.get('zip') || '').trim();
  if (p0 && PARKS[p0]) {
    input.value = PARKS[p0].name;
    fetchSmoke('id=' + encodeURIComponent(p0), PARKS[p0].name, ++seq, { parkId: p0, name: PARKS[p0].name });
  } else if (z0 && /^\d{5}$/.test(z0)) {
    input.value = z0;
    lookupQuery(z0);
  } else if (q0) {
    input.value = q0;
    lookupQuery(q0);
  } else {
    var last = recall();
    if (last && last.parkId && PARKS[last.parkId]) {
      input.value = PARKS[last.parkId].name;
      fetchSmoke('id=' + encodeURIComponent(last.parkId), PARKS[last.parkId].name, ++seq, null);
    } else if (last && typeof last.zip === 'string' && /^\d{5}$/.test(last.zip)) {
      input.value = last.zip;
      lookupQuery(last.zip);
    } else if (last && Number.isFinite(last.lat) && Number.isFinite(last.lon)) {
      input.value = last.name || '';
      fetchSmoke('lat=' + last.lat.toFixed(3) + '&lon=' + last.lon.toFixed(3) + '&label=' + encodeURIComponent(last.name || 'Saved place'), last.name || 'Saved place', ++seq, null);
    } else {
      fetchSmoke('id=yosemite-ca', PARKS['yosemite-ca'].name, ++seq, null);
    }
  }
})();
