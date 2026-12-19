(function () {
  'use strict';
  var sel = document.getElementById('rfSpot');
  var launchSel = document.getElementById('rfLaunch');
  if (!sel) return;
  var statusEl = document.getElementById('rfStatus');
  var result = document.getElementById('rfResult');
  var KEY = 'riverFloat.lastRiver.v1';
  var lastData = null;
  var seq = 0;
  var retry = $('rfRetry');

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
  function fmtClock(h) {
    var total = Math.round(h * 60);
    var hh = Math.floor(total / 60) % 24;
    var mm = total % 60;
    return (hh % 12 || 12) + ':' + String(mm).padStart(2, '0') + (hh >= 12 ? ' p.m.' : ' a.m.');
  }
  function callWord(st) { return st === 'GO' ? 'Good' : st === 'NO-GO' ? 'Skip' : 'Caution'; }

  function render(d) {
    var alertEl = $('rfAlert');
    var hasAlerts = Array.isArray(d.alerts) && d.alerts.length > 0;
    var none = d.alertStatus === 'none' && Array.isArray(d.alerts) && !hasAlerts;
    var unknown = !hasAlerts && !none;
    alertEl.hidden = false;
    alertEl.className = none ? 'rf-meta' : 'rf-alert';
    alertEl.textContent = hasAlerts ? 'NWS alert — ' + d.alerts.map(function (a) { return a.event; }).join(', ')
      : none ? 'No matching NWS flood alerts at the last check.'
      : 'NWS flood alerts unavailable. ';
    if (unknown) {
      var link = document.createElement('a');
      link.href = 'https://www.weather.gov/';
      link.textContent = 'Check weather.gov';
      alertEl.appendChild(link);
    }
    lastData = d;
    text('rfPlaceName', d.name + ' — ' + d.reachName);
    var vEl = $('rfVerdict');
    vEl.setAttribute('data-level', d.status === 'GO' ? 'good' : d.status === 'NO-GO' ? 'bad' : 'caution');
    vEl.textContent = d.headline;
    if (unknown && d.status === 'GO') {
      vEl.setAttribute('data-level', 'caution');
      vEl.textContent = 'Check current alerts before deciding.';
    }
    text('rfNote', d.note);

    var putIn = Number(launchSel ? launchSel.value : 11);
    var speed = Math.max(0.6, Number(d.tubeSpeedMph || 1.3));
    var miles = Number(d.defaultMiles || 4.5);
    var durH = miles / speed;
    var finishH = putIn + durH;
    var hrs = Math.floor(durH), mins = Math.round((durH - hrs) * 60);
    var sunsetH = Number(d.sunsetH || 19.5);
    var marginMin = Math.round((sunsetH - finishH) * 60);
    var sunsetNote = marginMin >= 45
      ? 'Off the water near ' + fmtClock(finishH) + ' (' + marginMin + ' min before sunset)'
      : marginMin >= 0
        ? 'Tight on daylight — finishes near ' + fmtClock(finishH) + ', sunset ' + d.sunset
        : 'Too late for daylight — start earlier (sunset ' + d.sunset + ')';

    var cm = d.craftMatrix || {};
    var age = Date.now() - Date.parse(d.observedAt);
    var expired = d.isStale || !Number.isFinite(age) || age < 0 || age > 4 * 3600000;
    if (expired && d.status !== 'NO-GO') {
      vEl.setAttribute('data-level', 'caution');
      vEl.textContent = 'Gauge reading out of date. Check current flow before launching.';
    }
    function craftWord(value) {
      if ((unknown || expired || !Number.isFinite(d.surgePct)) && value === 'GO') return 'Check';
      return callWord(value);
    }
    var trends = { RAPID_SURGE: 'rapid rise', RISING: 'rising', DROPPING: 'dropping', STEADY: 'steady' };
    var facts = $('rfFacts');
    facts.innerHTML = '';
    facts.appendChild(row(expired ? 'Last reported flow' : 'Flow right now', (d.cfs > 0 && d.cfs < 1 ? 'Under 1' : Math.round(d.cfs).toLocaleString()) + ' cfs' + (d.gageFt != null ? ' (' + d.gageFt + ' ft stage)' : '')));
    facts.appendChild(row('6-hour change', Number.isFinite(d.surgePct)
      ? (d.surgePct > 0 ? '+' : '') + d.surgePct + '% (' + (trends[d.surgeFlag] || 'trend unknown') + ')'
      : 'Unavailable — no comparable reading'));
    facts.appendChild(row('Tube / Kayak / Wading', craftWord(cm.tube) + ' / ' + craftWord(cm.kayak) + ' / ' + craftWord(cm.wade)));
    facts.appendChild(row('Water temperature', d.waterTempF != null ? d.waterTempF + '°F' + (d.coldShock ? ' (cold-water risk)' : '') : 'No reading available'));
    if (!expired) facts.appendChild(row('Estimated ' + miles + '-mile tube float', hrs + 'h ' + mins + 'm (~' + speed.toFixed(1) + ' mph)'));
    if (!expired) facts.appendChild(row('If you put in at ' + fmtClock(putIn), sunsetNote));

    var bars = $('rfBars');
    bars.innerHTML = '';
    var hist = d.hydrograph || d.history || [];
    if (hist.length === 0) bars.textContent = 'Gauge history unavailable.';
    var maxCfs = Math.max(10, Math.max.apply(null, hist.map(function (h) { return Number(h.cfs) || 0; })));
    hist.forEach(function (h) {
      var col = document.createElement('div');
      col.className = 'rf-bar';
      var bar = document.createElement('span');
      bar.style.height = Math.max(8, Math.round((Number(h.cfs || 0) / maxCfs) * 100)) + '%';
      col.title = String(h.t || '').slice(11, 16) + ': ' + Math.round(Number(h.cfs || 0)) + ' cfs';
      col.appendChild(bar);
      bars.appendChild(col);
    });

    $('rfMeta').innerHTML = 'USGS stream gauge #' + d.usgsSite + ' (observed ' + String(d.observedAt || 'live').slice(0, 16).replace('T', ' ') + ') and NWS flood alerts. '
      + '<a href="' + (d.authorityUrl || ('https://waterdata.usgs.gov/monitoring-location/' + d.usgsSite + '/')) + '" target="_blank" rel="noopener">USGS gauge page</a>.';
    result.hidden = false;
  }

  function load(id) {
    var my = ++seq;
    if (retry) retry.hidden = true;
    lastData = null;
    result.hidden = true;
    status('Checking live USGS river flow…');
    fetch('/api/fieldstate-live?domain=river&id=' + encodeURIComponent(id) + '&craft=tube&v=2.2', { cache: 'no-store' })
      .then(function (r) {
        return r.json().then(function (b) {
          if (!r.ok || b.error || b.riverId !== id) throw new Error('Unavailable');
          if (b.cfs === 0 && !(Date.parse(b.observedAt) <= Date.now())) throw new Error('Unverified time');
          return b;
        });
      })
      .then(function (d) {
        if (my !== seq) return;
        if (d.cfs === 0) {
          status('USGS reported zero flow at ' + new Date(d.observedAt).toLocaleString() +
            '. No float estimate. ' + (d.alertStatus === 'active' ? 'Flood alert reported. ' :
              d.alertStatus === 'none' ? 'No matching flood alerts at the last check. ' : 'Flood alerts unavailable. '));
          var link = document.createElement('a');
          link.href = 'https://www.weather.gov/';
          link.textContent = 'Check current warnings';
          statusEl.appendChild(link);
          if (retry) retry.hidden = false;
          return;
        }
        status('');
        render(d);
        try { localStorage.setItem(KEY, id); } catch (e) {}
      })
      .catch(function () {
        if (my !== seq) return;
        result.hidden = true;
        lastData = null;
        status('River flow unavailable. Flood alerts could not be verified here. ');
        var link = document.createElement('a');
        link.href = 'https://www.weather.gov/';
        link.textContent = 'Check weather.gov';
        statusEl.appendChild(link);
        if (retry) retry.hidden = false;
      });
  }

  if (retry) retry.addEventListener('click', function () { load(sel.value); });
  sel.addEventListener('change', function () {
    try { history.replaceState(null, '', '?river=' + encodeURIComponent(sel.value)); } catch (e) {}
    load(sel.value);
  });
  if (launchSel) launchSel.addEventListener('change', function () { if (lastData) render(lastData); });

  document.querySelectorAll('[data-rf-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('data-rf-pick');
      sel.value = id;
      try { history.replaceState(null, '', '?river=' + encodeURIComponent(id)); } catch (e) {}
      load(id);
    });
  });

  var qRiv = new URLSearchParams(location.search).get('river');
  var saved = '';
  try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
  if (qRiv && !Array.from(sel.options).some(function (o) { return o.value === qRiv; })) {
    sel.selectedIndex = -1;
    status('River not found. Choose a listed river to check its gauge.');
    return;
  }
  var initial = qRiv ? qRiv
    : saved && Array.from(sel.options).some(function (o) { return o.value === saved; }) ? saved
      : sel.value;
  sel.value = initial;
  load(initial);
})();
