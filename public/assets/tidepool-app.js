(function () {
  'use strict';
  var sel = document.getElementById('tpSpot');
  if (!sel) return;
  var statusEl = document.getElementById('tpStatus');
  var result = document.getElementById('tpResult');
  var KEY = 'tidepoolFinder.lastSpot.v1';
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function fmtHr(h) { var r = Math.floor(h) % 24; return r === 0 ? '12 a.m.' : r === 12 ? '12 p.m.' : r > 12 ? (r - 12) + ' p.m.' : r + ' a.m.'; }
  function fmtDate(ds) {
    var p = String(ds || '').split('-');
    if (p.length !== 3) return ds || '';
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12));
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function row(k, v) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = k;
    var b = document.createElement('span'); b.textContent = v;
    li.appendChild(a); li.appendChild(b);
    return li;
  }

  function render(d) {
    text('tpPlaceName', d.name + ' (' + d.state + ')');
    var vEl = $('tpVerdict');
    vEl.setAttribute('data-level', d.status === 'GO' ? 'open' : d.status === 'NO-GO' ? 'closed' : 'caution');
    vEl.textContent = d.headline;

    var anom = Number(d.anomalyFt || 0);
    var anomStr = (anom >= 0 ? '+' : '') + anom.toFixed(2) + ' ft';
    text('tpNote', d.note + ' Live ocean water is running ' + anomStr + ' relative to the astronomical tide chart.');

    var facts = $('tpFacts');
    facts.innerHTML = '';
    facts.appendChild(row('Next daylight window', d.nextWindow ? d.nextWindow.start + ' to ' + d.nextWindow.turnBackBy + ' (' + fmtDate(d.nextWindow.date) + ')' : 'None in the next 48 hours'));
    if (d.nextWindow) facts.appendChild(row('Turn back before', d.nextWindow.turnBackBy + ' (lowest ' + d.nextWindow.minAdjFt.toFixed(1) + ' ft)'));
    facts.appendChild(row('Live surge vs. tide chart', anomStr + (d.observedFt != null ? ' (observed ' + d.observedFt.toFixed(2) + ' ft MLLW)' : '')));
    facts.appendChild(row('Reef opens below', (d.exposeFt >= 0 ? '+' : '') + d.exposeFt.toFixed(1) + ' ft MLLW (prime below ' + (d.primeFt >= 0 ? '+' : '') + d.primeFt.toFixed(1) + ' ft)'));
    facts.appendChild(row('Tidal cycle', d.tideClass || 'Normal'));
    facts.appendChild(row('Daylight & sea temp', (d.sunrise || '—') + ' to ' + (d.sunset || '—') + (d.waterTempF != null ? ' · ' + d.waterTempF.toFixed(1) + '°F water' : '')));

    var hrsEl = $('tpHours');
    hrsEl.innerHTML = '';
    (d.curve || []).slice(0, 24).forEach(function (pt) {
      var li = document.createElement('li');
      li.className = !pt.isDaylight ? 'dark' : pt.exposed ? 'open' : '';
      var tag = !pt.isDaylight ? 'dark' : pt.prime ? 'minus' : pt.exposed ? 'open' : 'wet';
      li.innerHTML = '<span>' + fmtHr(pt.hour) + '</span><b>' + (pt.adjFt >= 0 ? '+' : '') + pt.adjFt.toFixed(1) + ' ft</b><span>' + tag + '</span>';
      hrsEl.appendChild(li);
    });

    var tb = $('tpCal');
    tb.innerHTML = '';
    var cal = d.calendar || [];
    $('tpCalWrap').hidden = !cal.length;
    cal.slice(0, 10).forEach(function (c) {
      var tr = document.createElement('tr');
      [fmtDate(c.date), c.time, (c.predictedFt >= 0 ? '+' : '') + c.predictedFt.toFixed(2) + ' ft', c.tier === 'PRIME MINUS' ? 'Prime minus tide' : 'Exposed'].forEach(function (val, i) {
        var cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = val;
        tr.appendChild(cell);
      });
      tb.appendChild(tr);
    });

    $('tpMeta').innerHTML = 'NOAA CO-OPS station ' + d.station + ' (' + (d.observedAt || 'live') + '). Surge adjustment adds live wind/pressure setup to predicted MLLW tides. '
      + '<a href="' + (d.authorityUrl || ('https://tidesandcurrents.noaa.gov/stationhome.html?id=' + d.station)) + '" target="_blank" rel="noopener">Official NOAA / park tide page</a>.';
    result.hidden = false;
  }

  function load(id) {
    var my = ++seq;
    status('Checking live NOAA water level…');
    fetch('/api/fieldstate-live?domain=tidepool&id=' + encodeURIComponent(id), { cache: 'no-store' })
      .then(function (r) { return r.json().then(function (b) { if (!r.ok || b.error) throw new Error(b && b.error || 'Unavailable'); return b; }); })
      .then(function (d) {
        if (my !== seq) return;
        status('');
        render(d);
        try { localStorage.setItem(KEY, id); } catch (e) {}
      })
      .catch(function (err) {
        if (my !== seq) return;
        result.hidden = true;
        status('NOAA water level did not respond (' + (err && err.message ? err.message : 'unavailable') + '). Try again in a moment.');
      });
  }

  sel.addEventListener('change', function () {
    try { history.replaceState(null, '', '?spot=' + encodeURIComponent(sel.value)); } catch (e) {}
    load(sel.value);
  });

  document.querySelectorAll('[data-tp-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('data-tp-pick');
      sel.value = id;
      try { history.replaceState(null, '', '?spot=' + encodeURIComponent(id)); } catch (e) {}
      load(id);
    });
  });

  var qSpot = new URLSearchParams(location.search).get('spot');
  var saved = '';
  try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
  var initial = qSpot && Array.from(sel.options).some(function (o) { return o.value === qSpot; }) ? qSpot
    : saved && Array.from(sel.options).some(function (o) { return o.value === saved; }) ? saved
      : sel.value;
  sel.value = initial;
  load(initial);
})();
