(function () {
  'use strict';
  var sel = document.getElementById('brSpot');
  if (!sel) return;
  var statusEl = document.getElementById('brStatus');
  var result = document.getElementById('brResult');
  var KEY = 'boatRamp.lastLake.v1';
  var draft = 'bass';
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function row(k, v) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = k;
    var b = document.createElement('span'); b.textContent = v;
    li.appendChild(a); li.appendChild(b);
    return li;
  }

  function render(d) {
    var ramps = (d.ramps || []).slice().sort(function (a, b) { return b.waterOverEndFt - a.waterOverEndFt; });
    var age = Date.now() - Date.parse(d.observedAt);
    var unverified = d.isStale || !Number.isFinite(age) || age < 0 || age > 4 * 3600000;
    var open = ramps.filter(function (r) { return r.verdict === 'OPEN'; });
    var best = ramps[0];

    text('brPlaceName', d.name + ' (' + d.state + ')');
    var vEl = $('brVerdict');
    var lvl = unverified || d.status === 'CAUTION' ? 'caution' : open.length ? 'open' : 'closed';
    vEl.setAttribute('data-level', lvl);
    vEl.textContent = unverified ? 'Check current ramp conditions before towing'
      : d.status === 'CAUTION' ? d.headline
      : open.length ? open.length + ' of ' + ramps.length + ' tracked ramps meet the depth estimate'
      : 'None of the tracked concrete ramps have enough water for this boat';

    text('brNote', unverified
      ? 'The gauge reading is older than four hours or its time cannot be verified. The table shows the last reported level.'
      : best && best.waterOverEndFt > 0
        ? 'Deepest estimated launch is ' + best.name + ' with ' + best.waterOverEndFt.toFixed(1) + ' ft over the concrete slab end.'
        : 'Water sits below the paved concrete ends on all tracked ramps.');

    var diffPool = d.elevationFt - d.fullPoolFt;
    var facts = $('brFacts');
    facts.innerHTML = '';
    facts.appendChild(row(unverified ? 'Last reported lake elevation' : 'Lake elevation right now', d.elevationFt.toFixed(2) + ' ft (full pool ' + d.fullPoolFt + ' ft)'));
    facts.appendChild(row('Compared to full pool', (diffPool >= 0 ? '+' : '') + diffPool.toFixed(1) + ' ft'));
    facts.appendChild(row('7-day / 30-day change', (d.trend7dFt >= 0 ? '+' : '') + Number(d.trend7dFt || 0).toFixed(2) + ' ft in 7d' + (d.trend30dFt != null ? ', ' + (d.trend30dFt >= 0 ? '+' : '') + d.trend30dFt.toFixed(2) + ' ft in 30d' : '')));
    facts.appendChild(row('Minimum water needed', d.requiredClearanceFt + ' ft over the concrete end'));

    var tb = $('brRamps');
    tb.innerHTML = '';
    ramps.forEach(function (r) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = r.name;
      if (r.note && !unverified) {
        var sm = document.createElement('small');
        sm.textContent = r.note;
        th.appendChild(sm);
      }
      var tdWater = document.createElement('td');
      tdWater.textContent = r.waterOverEndFt > 0 ? '+' + r.waterOverEndFt.toFixed(1) + ' ft' : Math.abs(r.waterOverEndFt).toFixed(1) + ' ft dry';
      var tdSlab = document.createElement('td');
      tdSlab.textContent = r.submergedConcreteFt > 0 ? '~' + r.submergedConcreteFt + ' ft slab' : 'Out of water';
      var tdSt = document.createElement('td');
      tdSt.className = unverified ? 'br-st-caution' : r.verdict === 'OPEN' ? 'br-st-open' : r.verdict === 'CAUTION' ? 'br-st-caution' : 'br-st-closed';
      tdSt.textContent = unverified ? 'Check level' : r.verdict === 'OPEN' ? 'Meets depth' : r.verdict === 'CAUTION' ? r.badge || 'Check' : 'Dry / shallow';
      tr.appendChild(th); tr.appendChild(tdWater); tr.appendChild(tdSlab); tr.appendChild(tdSt);
      tb.appendChild(tr);
    });

    $('brMeta').innerHTML = 'USGS gauge #' + d.usgsSite + ' (observed ' + String(d.observedAt || 'time unknown').slice(0, 16).replace('T', ' ') + '). Water depth does not reflect gate closures or courtesy-dock removals. '
      + '<a href="' + (d.authorityUrl || 'https://waterdata.usgs.gov/') + '" target="_blank" rel="noopener">Official agency ramp status</a>.';
    result.hidden = false;
  }

  function load(id) {
    var my = ++seq;
    result.hidden = true;
    status('Checking live USGS reservoir elevation…');
    fetch('/api/fieldstate-live?domain=reservoir&id=' + encodeURIComponent(id) + '&draft=' + encodeURIComponent(draft) + '&v=2.1', { cache: 'no-store' })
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
        status('USGS lake elevation did not respond (' + (err && err.message ? err.message : 'unavailable') + '). Try again in a moment.');
      });
  }

  sel.addEventListener('change', function () {
    try { history.replaceState(null, '', '?lake=' + encodeURIComponent(sel.value)); } catch (e) {}
    load(sel.value);
  });

  document.querySelectorAll('[data-br-draft]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      draft = btn.getAttribute('data-br-draft');
      document.querySelectorAll('[data-br-draft]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      load(sel.value);
    });
  });

  document.querySelectorAll('[data-br-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('data-br-pick');
      sel.value = id;
      try { history.replaceState(null, '', '?lake=' + encodeURIComponent(id)); } catch (e) {}
      load(id);
    });
  });

  var qLake = new URLSearchParams(location.search).get('lake');
  var saved = '';
  try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
  var initial = qLake && Array.from(sel.options).some(function (o) { return o.value === qLake; }) ? qLake
    : saved && Array.from(sel.options).some(function (o) { return o.value === saved; }) ? saved
      : sel.value;
  sel.value = initial;
  load(initial);
})();
