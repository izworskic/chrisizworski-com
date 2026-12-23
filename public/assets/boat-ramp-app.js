(function () {
  'use strict';
  // Pure projection for the selected class. Re-evaluate both clocks on resume.
  function powellDecision(d, vessel, now) {
    var a = d.operator || {};
    var from = Date.parse(a.pageDate + 'T00:00:00-07:00');
    var until = Date.parse(a.validUntil);
    var dated = d.reservoirId === 'lake-powell' && a.authority === 'nps-glca'
      && a.sourceUrl === 'https://www.nps.gov/glca/learn/changing-lake-levels.htm'
      && (a.state === 'reported' || a.state === 'partial')
      && from <= now && now < until && until === from + 72 * 3600000;
    var age = now - Date.parse(d.observedAt);
    var current = d.reservoirId === 'lake-powell' && d.usgsSite === '09379900' && !d.isStale && Number.isFinite(d.elevationFt)
      && age >= 0 && age <= 4 * 3600000;
    var rows = (d.ramps || []).map(function (r) {
      var code = dated && vessel && a.facilities && a.facilities[r.facility] && a.facilities[r.facility][vessel];
      var access = ['closed','conditional','available'].indexOf(code) >= 0 ? code : 'unknown';
      var minimum = dated && a.minimumFt && a.minimumFt[r.facility];
      var belowMinimum = current && Number.isFinite(minimum) && d.elevationFt < minimum;
      var matches = Number.isFinite(minimum) && !belowMinimum && current && r.verdict === 'OPEN' && Number.isFinite(r.waterOverEndFt)
        && r.waterOverEndFt >= d.requiredClearanceFt && access === 'available';
      return { ramp: r, access: access, matches: matches, belowMinimum: belowMinimum };
    });
    function rank(r) { return r.matches ? 0 : r.access === 'closed' ? 2 : 1; }
    rows.sort(function (a,b) { return rank(a) - rank(b) || (b.ramp.waterOverEndFt || 0) - (a.ramp.waterOverEndFt || 0); });
    var closed = rows.filter(function (r) { return r.access === 'closed'; }).length;
    var allClosed = rows.length > 0 && closed === rows.length;
    var first = rows[0];
    var headline = !vessel ? 'Choose your vessel to check ramp access'
      : allClosed ? 'NPS lists every tracked ramp as closed for this vessel'
      : !dated ? 'Access unverified. Check the NPS ramp table.'
      : !current ? 'Check the lake level before towing'
      : first && first.matches ? first.ramp.name + ' meets the depth estimate and NPS lists it as available'
      : 'No confirmed match for this vessel and depth';
    var note = dated ? 'NPS page updated ' + a.pageDate + '. ' : 'No current NPS table could be verified. ';
    if (current && d.depthStatus === 'CAUTION' && /^Low water|^High water/.test(d.depthHeadline)) {
      note += d.depthHeadline.startsWith('Low') ? 'Low water. ' : 'High water. ';
    }
    if (closed) note += 'NPS lists ' + closed + ' of ' + rows.length + ' ramps as closed for this vessel. ';
    if (!current) note += 'Current depth is unverified. ';
    note += 'Check posted restrictions and launch instructions before you leave.';
    return { rows: rows, headline: headline, note: note, dated: dated, current: current, allClosed: allClosed };
  }

  if (typeof document === 'undefined') { module.exports = { powellDecision: powellDecision }; return; }
  var sel = document.getElementById('brSpot');
  if (!sel) return;
  var statusEl = document.getElementById('brStatus');
  var result = document.getElementById('brResult');
  var KEY = 'boatRamp.lastLake.v1';
  var draft = 'bass';
  var seq = 0;
  var retry = $('brRetry');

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

  var vessel = $('brVessel');
  var last = null;
  var expiry;
  function setupPowell(on) {
    if (!vessel) return;
    $('brPowell').hidden = !on;
    $('brSlab').hidden = on;
    $('brRamps').closest('table').toggleAttribute('data-powell', on);
    text('brCall', on ? 'NPS access' : 'Call');
    text('brTableTitle', on ? 'Access and estimated depth by ramp' : 'Public concrete ramps, deepest first');
    document.querySelectorAll('[data-br-draft]').forEach(function (b) {
      if (!b.dataset.original) b.dataset.original = b.textContent;
      b.textContent = on ? {kayak:'1 ft',bass:'2.5 ft',cruiser:'4 ft'}[b.dataset.brDraft] : b.dataset.original;
    });
  }

  function renderPowell(d) {
    var now = Date.now();
    var decision = powellDecision(d, vessel.value, now);
    text('brPlaceName', 'Lake Powell (UT / AZ)');
    text('brVerdict', decision.headline);
    $('brVerdict').setAttribute('data-level', decision.allClosed ? 'closed' : 'caution');
    text('brNote', decision.note);
    var facts = $('brFacts');
    facts.replaceChildren();
    if (Number.isFinite(d.elevationFt)) {
      facts.appendChild(row(decision.current ? 'Lake elevation' : 'Last reported elevation', d.elevationFt.toFixed(2) + ' ft'));
      facts.appendChild(row('Compared to full pool', (d.diffFromFullFt > 0 ? '+' : '') + d.diffFromFullFt.toFixed(1) + ' ft'));
      if (Number.isFinite(d.trend7dFt) && d.history && d.history.length &&
          Date.parse(d.observedAt) - Date.parse(d.history[0].t) >= 167 * 3600000) {
        facts.appendChild(row('Change over the past week', (d.trend7dFt > 0 ? '+' : '') + d.trend7dFt.toFixed(2) + ' ft'));
      }
      if (Number.isFinite(d.trend30dFt)) {
        facts.appendChild(row('Change since first daily reading in 30-day history',
          (d.trend30dFt > 0 ? '+' : '') + d.trend30dFt.toFixed(2) + ' ft'));
      }
      facts.appendChild(row('Water needed', d.requiredClearanceFt + ' ft over the concrete end'));
    }
    var tb = $('brRamps');
    tb.replaceChildren();
    decision.rows.forEach(function (item) {
      var r = item.ramp;
      var tr = document.createElement('tr');
      var name = document.createElement('th');
      name.scope = 'row';
      name.textContent = r.name;
      var water = document.createElement('td');
      water.textContent = !decision.current ? 'Unknown' : r.waterOverEndFt > 0 ? r.waterOverEndFt.toFixed(1) + ' ft' : 'Dry';
      var depth = document.createElement('small');
      depth.textContent = !decision.current ? 'Check level' : r.verdict === 'CLOSED' ? 'Too shallow'
        : r.verdict === 'CAUTION' ? r.badge : 'Depth met';
      water.appendChild(depth);
      if (decision.current && r.submergedConcreteFt > 0) {
        var slab = document.createElement('small');
        slab.textContent = '~' + r.submergedConcreteFt + ' ft of slab underwater';
        name.appendChild(slab);
      }
      var access = document.createElement('td');
      access.className = item.access === 'closed' ? 'br-st-closed' : item.matches ? 'br-st-open' : 'br-st-caution';
      access.textContent = !vessel.value ? 'Pick vessel' : {
        closed: 'Closed', conditional: 'Launch at your own risk', unknown: 'Unverified', available: 'Listed available'
      }[item.access];
      if (item.access === 'available' && item.belowMinimum) {
        var warning = document.createElement('small');
        warning.className = 'br-st-closed';
        warning.textContent = 'Below NPS minimum. Verify with the park.';
        access.appendChild(warning);
      }
      tr.append(name, water, access);
      tb.appendChild(tr);
    });
    text('brMeta', Number.isFinite(Date.parse(d.observedAt)) ? 'USGS gauge 09379900 observed ' +
      new Date(d.observedAt).toLocaleString() + ' in your local time. Depth is modeled at the concrete end.' :
      'Lake level unavailable. The NPS table covers access only.');
    result.hidden = false;
    retry.hidden = decision.current && decision.dated && d.operator.state === 'reported';
    retry.textContent = 'Check lake level and access again';
    clearTimeout(expiry);
    var next = [Date.parse(d.observedAt) + 4 * 3600000 + 1, Date.parse(d.operator && d.operator.validUntil)]
      .filter(function (t) { return t > now && t - now < 4 * 86400000; });
    if (next.length) expiry = setTimeout(refreshPowell, Math.min.apply(null,next) - now);
  }

  function refreshPowell() {
    if (last && sel.value === 'lake-powell') renderPowell(last);
  }
  if (vessel) vessel.addEventListener('change', refreshPowell);
  window.addEventListener('pageshow', refreshPowell);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshPowell(); });

  function render(d) {
    var ramps = (d.ramps || []).slice().sort(function (a, b) { return b.waterOverEndFt - a.waterOverEndFt; });
    var age = Date.now() - Date.parse(d.observedAt);
    var unverified = d.isStale || !Number.isFinite(age) || age < 0 || age > 4 * 3600000;
    var best = ramps[0];

    text('brPlaceName', d.name + ' (' + d.state + ')');
    var vEl = $('brVerdict');
    var lvl = unverified || d.status === 'CAUTION' ? 'caution' : d.status === 'GO' ? 'open' : 'closed';
    vEl.setAttribute('data-level', lvl);
    vEl.textContent = unverified ? 'Check current ramp conditions before towing' : d.headline;

    text('brNote', unverified
      ? 'The gauge reading is older than four hours or its time cannot be verified. The table shows the last reported level.'
      : (best && best.waterOverEndFt > 0
        ? 'Deepest estimate at ' + best.name + ' — ' + best.waterOverEndFt.toFixed(1) + ' ft over the concrete end. '
        : 'Water is at or below all tracked concrete ends. ')
        + 'Confirm access with the ramp operator before you tow.');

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
    last = null;
    clearTimeout(expiry);
    var powell = id === 'lake-powell' && !!vessel;
    setupPowell(powell);
    text('brRetry', 'Check lake level again');
    if (retry) retry.hidden = true;
    result.hidden = true;
    status('Checking live USGS reservoir elevation…');
    fetch('/api/fieldstate-live?domain=reservoir&id=' + encodeURIComponent(id) + '&draft=' + encodeURIComponent(draft) + '&v=2.2' + (powell ? '&access=v1' : ''), { cache: 'no-store' })
      .then(function (r) { return r.json().then(function (b) {
        if (b.reservoirId !== id) throw new Error('Wrong lake');
        if (powell && b.operator && r.status === 502) return b;
        if (!r.ok || b.error) throw new Error('Unavailable');
        return b;
      }); })
      .then(function (d) {
        if (my !== seq) return;
        status('');
        if (powell) { last = d; renderPowell(d); }
        else render(d);
        try { localStorage.setItem(KEY, id); } catch (e) {}
      })
      .catch(function () {
        if (my !== seq) return;
        result.hidden = true;
        status('Lake level unavailable. Check with the ramp operator before you tow.');
        if (retry) retry.hidden = false;
      });
  }

  if (retry) retry.addEventListener('click', function () { load(sel.value); });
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
