(function () {
  'use strict';
  var sel = document.getElementById('sfSpot');
  if (!sel) return;
  var statusEl = document.getElementById('sfStatus');
  var result = document.getElementById('sfResult');
  var KEY = 'shellfishTide.lastBay.v1';
  var mode = 'crab';
  var lastData = null;
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }
  function status(msg) { statusEl.textContent = msg || ''; }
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
    lastData = d;
    text('sfPlaceName', d.name + ' · ' + d.target);
    var cold = d.waterTempF != null && d.waterTempF < d.warmMinF;
    var vEl = $('sfVerdict');
    vEl.setAttribute('data-level', cold ? 'caution' : 'good');
    var clamHrs = (d.curve || []).filter(function (c) { return c.clamExposed; });
    if (mode === 'clam') {
      vEl.textContent = clamHrs.length
        ? 'Daylight clam flats uncover for ' + clamHrs.length + ' hour' + (clamHrs.length === 1 ? '' : 's') + ' in the next 48 hours'
        : 'No daylight low-flat clamming window in the next 48 hours';
    } else {
      vEl.textContent = d.headline;
    }

    text('sfNote', d.tempTier + '. Slack water here is under ' + Number(d.slackThreshFtHr || 0.25).toFixed(2) + ' ft/hr of tide change.');

    var nextSlack = (d.slackWindows || [])[0];
    var rate = Number(d.currentRateFtHr || 0);
    var facts = $('sfFacts');
    facts.innerHTML = '';
    facts.appendChild(row('Current tide speed', (rate >= 0 ? '+' : '') + rate.toFixed(2) + ' ft/hr (' + (Math.abs(rate) <= (d.slackThreshFtHr || 0.25) ? 'calm slack' : 'moving') + ')'));
    facts.appendChild(row('Next slack window', nextSlack ? nextSlack.window + ' (' + (nextSlack.type === 'H' ? 'high slack' : 'low slack') + ')' : 'See table below'));
    facts.appendChild(row('Live water temperature', d.waterTempF != null ? d.waterTempF.toFixed(1) + '°F (active above ' + d.warmMinF + '°F, prime ' + d.primeMinF + '°F+)' : 'Buoy temp sensor offline'));
    facts.appendChild(row('Clam flats uncover below', (d.clamFlatFt >= 0 ? '+' : '') + d.clamFlatFt.toFixed(1) + ' ft MLLW in daylight'));

    var tb = $('sfTable');
    tb.innerHTML = '';
    var wins = (d.slackWindows || []).slice(0, 6);
    wins.forEach(function (w) {
      var tr = document.createElement('tr');
      [fmtDate(w.date), w.type === 'H' ? 'High slack (best crabbing)' : 'Low slack (clamming + crab)', w.window, (w.adjFt >= 0 ? '+' : '') + w.adjFt.toFixed(1) + ' ft'].forEach(function (val, i) {
        var cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = val;
        tr.appendChild(cell);
      });
      tb.appendChild(tr);
    });

    $('sfMeta').innerHTML = 'NOAA CO-OPS station ' + d.station + ' (' + (d.observedAt || 'live') + '). Always verify red-tide, domoic acid, and PSP harvest closures before keeping shellfish: '
      + '<a href="' + (d.biotoxinUrl || 'https://www.fda.gov/') + '" target="_blank" rel="noopener">Official state biotoxin closures</a>.';
    result.hidden = false;
  }

  function load(id) {
    var my = ++seq;
    status('Checking live NOAA estuary tide and water temp…');
    fetch('/api/fieldstate-live?domain=shellfish&id=' + encodeURIComponent(id), { cache: 'no-store' })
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
        status('NOAA estuary station did not respond (' + (err && err.message ? err.message : 'unavailable') + '). Try again in a moment.');
      });
  }

  sel.addEventListener('change', function () {
    try { history.replaceState(null, '', '?spot=' + encodeURIComponent(sel.value)); } catch (e) {}
    load(sel.value);
  });

  document.querySelectorAll('[data-sf-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      mode = btn.getAttribute('data-sf-mode');
      document.querySelectorAll('[data-sf-mode]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (lastData) render(lastData);
    });
  });

  document.querySelectorAll('[data-sf-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('data-sf-pick');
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
