// Michigan Snow Day Map: one cached statewide request fills every town row,
// re-sorts each region from most to least likely and names the top towns.
(function () {
  'use strict';
  var headline = document.getElementById('sdmHeadline');
  if (!headline || !window.fetch) return;
  var top = document.getElementById('sdmTop');
  var morning = document.getElementById('sdmMorning');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function why(t) {
    if (t.unavailable) return 'Forecast unavailable right now';
    var bits = [];
    if (t.alerts && t.alerts.length) bits.push(t.alerts[0]);
    if (t.overnightSnowInches > 0) bits.push(t.overnightSnowInches + ' in overnight (closes near ' + t.thresholdInches + ')');
    if (t.iceInches > 0) bits.push(t.iceInches + ' in ice');
    if (t.coldestMorningWindChillF != null && t.drivers && t.drivers.indexOf('cold') >= 0) bits.push('wind chill ' + t.coldestMorningWindChillF + '°F');
    if (!bits.length) bits.push('No snow, ice or bitter cold in tonight’s forecast');
    if (t.delayMoreLikely) bits.push('delay more likely than closing');
    return bits.join(' · ');
  }
  function morningLabel(date) {
    var d = new Date(date + 'T12:00:00Z');
    return d.toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC'});
  }
  fetch('/api/snow-day-michigan').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) {
    var towns = (d.towns || []).filter(function (t) { return !t.unavailable; });
    var byName = {};
    (d.towns || []).forEach(function (t) { byName[t.name] = t; });
    Array.prototype.forEach.call(document.querySelectorAll('.sdm-town'), function (li) {
      var t = byName[li.getAttribute('data-town')];
      if (!t) return;
      var pct = li.querySelector('[data-pct]');
      pct.textContent = t.unavailable ? '--' : t.percent + '%';
      if (!t.unavailable) li.setAttribute('data-band', t.band.key);
      li.setAttribute('data-percent', t.unavailable ? -1 : t.percent);
      li.querySelector('[data-why]').textContent = why(t);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.sdm-list'), function (ul) {
      var items = Array.prototype.slice.call(ul.children);
      items.sort(function (a, b) { return (+b.getAttribute('data-percent')) - (+a.getAttribute('data-percent')); });
      items.forEach(function (li) { ul.appendChild(li); });
    });
    if (!towns.length) throw new Error('none');
    towns.sort(function (a, b) { return b.percent - a.percent; });
    var lead = towns[0];
    var likely = towns.filter(function (t) { return t.percent >= 55; }).length;
    var possible = towns.filter(function (t) { return t.percent >= 30; }).length;
    if (lead.percent < 12) {
      headline.textContent = 'School is very likely on across Michigan. No town on the map reaches even a 12% chance of a snow day.';
    } else {
      headline.textContent = 'Most likely: ' + lead.name + ', ' + lead.percent + '%. ' +
        (likely ? likely + ' of ' + towns.length + ' towns are likely to close. ' : '') +
        (possible ? possible + ' of ' + towns.length + ' are at 30% or higher.' : 'Every other town is under 30%.');
    }
    if (lead.schoolMorning) morning.textContent = 'For school on ' + morningLabel(lead.schoolMorning) + (lead.onBreak ? '. Most districts are on winter break that day.' : '.');
    top.innerHTML = towns.slice(0, 5).filter(function (t) { return t.percent >= 12; }).map(function (t) {
      return '<li><a href="/snow-day-calculator/?q=' + encodeURIComponent(t.name + ', MI') + '"><strong>' + esc(t.name) + '</strong> ' + esc(t.percent) + '%</a> <span>' + esc(why(t)) + '</span></li>';
    }).join('');
    try { if (typeof window.gtag === 'function') window.gtag('event', 'snow_day_map_view', {lead_band: lead.band.key}); } catch (e) { /* analytics off */ }
  }).catch(function () {
    headline.textContent = 'The forecasts are not available right now. Try again in a few minutes, or check one town with the Snow Day Calculator.';
  });
})();
