(function () {
  'use strict';
  var sel = document.getElementById('bxSpot');
  if (!sel) return;
  var statusEl = document.getElementById('bxStatus');
  var result = document.getElementById('bxResult');
  var KEY = 'beachDriving.lastSpot.v1';
  var STRICT_4WD = { 'obx-corolla-4x4': 1, 'obx-cape-hatteras': 1, 'fort-fisher-freeman-nc': 1, 'assateague-osv': 1, 'cape-cod-race-point': 1, 'island-beach-nj': 1 };
  var veh = '4wd';
  var lastData = null;
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function fmtHr(h) { var r = Math.floor(h) % 24; return r === 0 ? '12 a.m.' : r === 12 ? '12 p.m.' : r > 12 ? (r - 12) + ' p.m.' : r + ' a.m.'; }
  function row(k, v) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = k;
    var b = document.createElement('span'); b.textContent = v;
    li.appendChild(a); li.appendChild(b);
    return li;
  }

  function render(d) {
    var alertEl = $('bxAlert');
    var hasAlerts = Array.isArray(d.alerts) && d.alerts.length > 0;
    var none = d.alertStatus === 'none' && Array.isArray(d.alerts) && !hasAlerts;
    var unknown = !hasAlerts && !none;
    alertEl.hidden = false;
    alertEl.className = none ? 'bx-meta' : 'bx-alert';
    alertEl.textContent = hasAlerts ? 'NWS alert — ' + d.alerts.map(function (a) { return a.event; }).join(', ')
      : none ? 'No matching NWS coastal alerts at the last check.'
      : 'NWS coastal alerts unavailable. ';
    if (unknown) {
      var link = document.createElement('a');
      link.href = 'https://www.weather.gov/';
      link.textContent = 'Check weather.gov';
      alertEl.appendChild(link);
    }
    lastData = d;
    var strict = !!STRICT_4WD[d.spotId];
    text('bxPlaceName', d.name);

    var warnEl = $('bxWarn');
    if (veh === '2wd' && strict) {
      warnEl.hidden = false;
      warnEl.textContent = 'Do not take a 2WD vehicle onto ' + d.name + ' — loose sand at the ramp cut traps two-wheel-drive cars quickly.';
    } else if (veh === 'awd' && strict) {
      warnEl.hidden = false;
      warnEl.textContent = 'Caution with an AWD crossover on ' + d.name + ': deep ramp ruts high-center low-clearance vehicles and overheat AWD clutches.';
    } else {
      warnEl.hidden = true;
    }

    var lvl = d.status === 'NO-GO' || (veh === '2wd' && strict) ? 'bad'
      : d.status === 'CAUTION' || (veh === 'awd' && strict) ? 'caution' : 'good';
    var vEl = $('bxVerdict');
    vEl.setAttribute('data-level', lvl);
    vEl.textContent = d.headline;
    if (unknown && d.status === 'GO') {
      vEl.setAttribute('data-level', 'caution');
      vEl.textContent = 'Check current alerts before deciding.';
    }

    var anom = Number(d.anomalyFt || 0);
    var anomStr = (anom >= 0 ? '+' : '') + anom.toFixed(2) + ' ft';
    text('bxNote', d.permitNote + ' Live ocean water is ' + anomStr + ' relative to the astronomical tide chart.');

    var facts = $('bxFacts');
    facts.innerHTML = '';
    facts.appendChild(row('Usable hard-pack bench', '~' + d.usableSandFt + ' ft wide right now'));
    facts.appendChild(row('Exit narrow corridors by', d.mustExitBy));
    facts.appendChild(row('Live surge vs. tide chart', anomStr + (d.observedFt != null ? ' (observed ' + d.observedFt.toFixed(2) + ' ft MLLW)' : '')));
    facts.appendChild(row('Pinch / overwash thresholds', d.safeMaxFt.toFixed(1) + ' ft / ' + d.pinchMaxFt.toFixed(1) + ' ft MLLW'));
    if (!unknown && d.status !== 'NO-GO') facts.appendChild(row('Recommended tire pressure', d.psiSpec));
    facts.appendChild(row('Daylight', (d.sunrise || '—') + ' to ' + (d.sunset || '—')));

    var hrsEl = $('bxHours');
    hrsEl.innerHTML = '';
    (d.curve || []).slice(0, 24).forEach(function (pt) {
      var li = document.createElement('li');
      li.className = pt.state === 'OVERWASH' ? 'over' : pt.state === 'PINCH' ? 'pinch' : '';
      var tag = pt.state === 'OVERWASH' ? 'overwash' : pt.state === 'PINCH' ? 'pinch' : '~' + pt.usableSandFt + ' ft';
      li.innerHTML = '<span>' + fmtHr(pt.hour) + '</span><b>' + pt.adjFt.toFixed(1) + ' ft</b><span>' + tag + '</span>';
      hrsEl.appendChild(li);
    });

    $('bxMeta').innerHTML = 'NOAA CO-OPS station ' + d.station + ' (' + (d.observedAt || 'live') + ') and NWS marine alerts. Dynamic NPS bird/turtle nesting closures are separate. '
      + '<a href="' + (d.authorityUrl || 'https://tidesandcurrents.noaa.gov/') + '" target="_blank" rel="noopener">Official ramp gates and permits</a>.';
    result.hidden = false;
  }

  function load(id) {
    var my = ++seq;
    lastData = null;
    result.hidden = true;
    status('Checking live NOAA surge and NWS alerts…');
    fetch('/api/fieldstate-live?domain=beach-driving&id=' + encodeURIComponent(id) + '&v=2.1', { cache: 'no-store' })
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
        status('NOAA beach tide data did not respond (' + (err && err.message ? err.message : 'unavailable') + '). Try again in a moment.');
      });
  }

  sel.addEventListener('change', function () {
    try { history.replaceState(null, '', '?spot=' + encodeURIComponent(sel.value)); } catch (e) {}
    load(sel.value);
  });

  document.querySelectorAll('[data-bx-veh]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      veh = btn.getAttribute('data-bx-veh');
      document.querySelectorAll('[data-bx-veh]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (lastData) render(lastData);
    });
  });

  document.querySelectorAll('[data-bx-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('data-bx-pick');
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
