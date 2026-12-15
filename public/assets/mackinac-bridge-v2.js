(function () {
  'use strict';
  // Background Web Push ("Watch the bridge") was removed Dec 2026: no push notifications on these tools.
  // Browsers that had a watch are cleaned up below. In-tab page alerts live in mackinac-bridge-live.js.
  var STORE = 'mackinac:watch:v2:local';
  var riskRoot = document.getElementById('bridgeRiskStrip');
  var lastForecast = null;

  function track(action, more) {
    if (typeof window.va === 'function') {
      window.va('event', {
        name: 'Bridge V2 Interaction',
        data: Object.assign({ action: action }, more || {})
      });
    }
  }
  function describeTime(date) {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Detroit', hour: 'numeric', weekday: 'short'
    }).format(date);
  }
  function riskValue(wind) {
    if (wind >= 65) return { level: 'high', label: 'High', hint: '65+ mph: full-closure reference range' };
    if (wind >= 50) return { level: 'high', label: 'High', hint: '50–64 mph: partial-closure reference range' };
    if (wind >= 35) return { level: 'high', label: 'High', hint: '35–49 mph: escort reference range' };
    if (wind >= 20) return { level: 'elevated', label: 'Elevated', hint: '20–34 mph: advisory reference range' };
    return { level: 'low', label: 'Low', hint: 'Below 20 mph wind reference' };
  }
  function blockWindEvidence(hours,from,to) {
    var spans=(Array.isArray(hours)?hours:[]).filter(h=>Number.isFinite(h.wind_mph)&&h.wind_mph>=0)
      .map(h=>({a:Math.max(from,Date.parse(h.start_time)),b:Math.min(to,Date.parse(h.end_time)),wind:h.wind_mph}))
      .filter(h=>Number.isFinite(h.a)&&Number.isFinite(h.b)&&h.b>h.a).sort((a,b)=>a.a-b.a);
    var cursor=from;
    for(var span of spans){if(span.a>cursor)return null;cursor=Math.max(cursor,span.b);}
    return cursor>=to&&spans.length?Math.max(...spans.map(h=>h.wind)):null;
  }
  function renderRisk(data) {
    if (!riskRoot) return;
    riskRoot.replaceChildren();
    var hours = data?.forecast?.hours || [];
    var generated = Date.parse(data?.forecast?.generated_at || '');
    if (!hours.length || !Number.isFinite(generated) || Date.now() - generated > 6 * 60 * 60 * 1000 || generated > Date.now() + 60 * 60 * 1000) {
      riskRoot.textContent = 'NWS planning outlook unavailable or stale. Check the official status above.';
      lastForecast = null;
      return;
    }
    lastForecast = data.forecast;
    var start = Date.now();
    var rendered = 0;
    for (var block = 0; block < 4; block++) {
      var from = start + block * 6 * 60 * 60 * 1000;
      var to = from + 6 * 60 * 60 * 1000;
      var max = blockWindEvidence(hours,from,to);
      var cell = document.createElement('div');
      cell.className = 'bridge-risk-block';
      var label = document.createElement('span');
      label.className = 'bridge-risk-time';
      label.textContent = describeTime(new Date(from)) + ' – ' + describeTime(new Date(to));
      var grade = document.createElement('strong');
      var hint = document.createElement('small');
      if (max === null) {
        cell.dataset.risk = 'unavailable';
        grade.textContent = 'Unavailable';
        hint.textContent = 'Incomplete sustained-wind coverage; check NWS';
      } else {
        var risk = riskValue(max);
        cell.dataset.risk = risk.level;
        grade.textContent = risk.label;
        hint.textContent = 'Up to ' + Math.round(max) + ' mph sustained · ' + risk.hint;
        rendered++;
      }
      cell.append(label, grade, hint);
      riskRoot.appendChild(cell);
    }
    if (rendered) track('risk-outlook-render', { usable_blocks: rendered });
  }
  // A browser that subscribed before the removal still holds a push subscription and the bridge service
  // worker. Unsubscribe it and unregister the worker once, quietly; no permission prompt is involved.
  function retireOldWatch() {
    try { localStorage.removeItem(STORE); } catch (_) { /* storage can be disabled */ }
    if (!('serviceWorker' in navigator) || typeof navigator.serviceWorker.getRegistration !== 'function') return;
    navigator.serviceWorker.getRegistration('/mackinac-bridge-live/').then(function (registration) {
      // getRegistration returns the closest matching scope, which could be another tool's root-scoped
      // worker. Only touch the retired bridge worker itself.
      if (!registration) return;
      var worker = registration.active || registration.waiting || registration.installing;
      var ownScope = registration.scope === new URL('/mackinac-bridge-live/', location.href).href;
      var ownScript = worker && /\/mackinac-bridge-sw\.js(?:$|\?)/.test(worker.scriptURL || '');
      if (!ownScope || !ownScript) return;
      var sub = registration.pushManager ? registration.pushManager.getSubscription() : Promise.resolve(null);
      return sub.then(function (subscription) { return subscription ? subscription.unsubscribe() : null; })
        .catch(function () { return null; })
        .then(function () { return registration.unregister(); })
        .then(function () { track('push-watch-retired'); });
    }).catch(function () { /* nothing to clean up */ });
  }
  function init() {
    window.addEventListener('mackinac:official-data', function (event) {
      renderRisk(event.detail);
    });
    document.querySelectorAll('[data-bridge-v2-link]').forEach(function (link) {
      link.addEventListener('click', function () {
        track('going-further-click', { destination: link.dataset.bridgeV2Link });
      });
    });
    retireOldWatch();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();