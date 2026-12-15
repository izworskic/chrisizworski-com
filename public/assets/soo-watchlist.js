(() => {
  'use strict';
  const nearby = document.getElementById('sooWatchNearby');
  const popular = document.getElementById('sooWatchQuick');
  if (!nearby || !popular || !window.FreighterWatch || !window.SooWatchlist) return;

  // Read the same structured observation as the lock planner. Never infer a
  // vessel identity from a headline, destination or estimated arrival.
  const failed = () => Boolean(window.SooAis?.last?.failed);
  function fresh() {
    const rows = window.SooAis?.last?.data?.vessels;
    if (!Array.isArray(rows) || failed()) return null;
    const now = Date.now();
    return rows.filter(v => {
      const age = now - Date.parse(v.seen);
      return age >= 0 && age <= 1800000 && v.name && /^\d{9}$/.test(String(v.mmsi))
        && Number.isFinite(v.lat) && Math.abs(v.lat) <= 90 && Number.isFinite(v.lon) && Math.abs(v.lon) <= 180;
    });
  }
  function locate(vessel) {
    if (window.L && window.SooAis?.focusShip) {
      window.SooAis.focusShip(vessel);
      return;
    }
    const list = document.getElementById('sooVesselList');
    list.tabIndex = -1;
    list.focus();
    list.scrollIntoView({block:'center'});
  }
  let watch, previous;
  function choices(host, names) {
    host.replaceChildren();
    for (const name of names) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.ship = name;
      button.textContent = name;
      button.addEventListener('click', () => watch.toggle(name));
      host.append(button);
    }
  }
  function sync(isSaved) {
    if (!watch) return;
    const rows = fresh();
    const names = [...new Set((rows || []).map(v => window.SooWatchlist.normalizeShipName(v.name)))].sort();
    const state = JSON.stringify([failed(),!!rows,names]);
    if (state !== previous) {
      previous = state;
      choices(nearby,names);
      if (!names.length) nearby.textContent = failed() ? 'Local reports unavailable.' :
        rows ? 'No recent names returned. You can still enter a name below.' : 'Checking local reports…';
    }
    for (const host of [nearby,popular]) {
      for (const button of host.querySelectorAll('button')) {
        button.setAttribute('aria-pressed',String(isSaved(button.dataset.ship)));
      }
    }
  }

  watch = window.FreighterWatch.mount({
    anchor:'soo-watchlist', summaryTime:true, fresh, failed, locate, onChange:sync,
    locateLabel:window.L ? 'Show on the Soo map' : 'See local reports',
    note:'Reports up to 30 minutes old. A nearby ship may be stopped or headed away from the locks.'
  });
  if (!watch) return;
  choices(popular,window.SooWatchlist.POPULAR_FREIGHTERS);
  watch.render();
  document.addEventListener('soo-ais:data',watch.render);
  document.addEventListener('visibilitychange',watch.render);
  window.setInterval(() => { if (!document.hidden) watch.render(); },15000);
})();
