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
    const local = rows.filter(v => {
      const age = now - Date.parse(v.seen);
      return age >= 0 && age <= 1800000 && v.name && /^\d{9}$/.test(String(v.mmsi))
        && Number.isFinite(v.lat) && Math.abs(v.lat) <= 90 && Number.isFinite(v.lon) && Math.abs(v.lon) <= 180;
    });
    // The next approach can be well outside the map's local box. A visitor
    // who just saved it should still find that same report under My ships.
    const next = window.SooAis.last.data.nextShip;
    const core = window.SooLockWatchCore;
    if (!next?.ok || !core) return local;
    const known = new Set(local.map(v => String(v.mmsi)));
    for (const v of [...(next.inLock || []), ...(next.candidates || [])]) {
      if (!v?.name || !/^\d{9}$/.test(String(v.mmsi)) || known.has(String(v.mmsi)) ||
        !Number.isFinite(v.lat) || Math.abs(v.lat) > 90 || !Number.isFinite(v.lon) || Math.abs(v.lon) > 180 ||
        !core.freshReport(v, now)) continue;
      known.add(String(v.mmsi));
      local.push(v);
    }
    return local;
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
  let savedName;
  function syncButtons() {
    if (!savedName) return;
    for (const button of document.querySelectorAll('button[data-watch-name]')) {
      const active = savedName(button.dataset.watchName);
      button.hidden = false;
      if (button.getAttribute('aria-pressed') !== String(active)) {
        button.closest('#sooNextBody,[data-lw-dossier]').querySelector('.soo-save-note').textContent = '';
      }
      button.setAttribute('aria-pressed', String(active));
      const label = active ? 'Remove from my ships' : 'Watch this ship';
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute('aria-label', label + ' · ' + button.dataset.watchName);
    }
  }
  function sync(isSaved) {
    savedName = isSaved;
    syncButtons();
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
    note:'Local reports up to 30 minutes old, plus river approaches reported within 15 minutes. A match does not confirm a passage.'
  });
  if (!watch) return;
  choices(popular,window.SooWatchlist.POPULAR_FREIGHTERS);
  watch.render();
  document.addEventListener('soo:watch-buttons', syncButtons);
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-watch-name]');
    if (!button || button.hidden) return;
    const note = button.closest('#sooNextBody,[data-lw-dossier]').querySelector('.soo-save-note');
    // The shared list writes its result inside a usually collapsed panel.
    // Show that same result beside the action, including tab-only and full-list warnings.
    watch.toggle(button.dataset.watchName);
    const feedback = document.getElementById('fleet-feedback');
    note.textContent = feedback.textContent;
    feedback.textContent = '';
  });
  document.addEventListener('soo-ais:data',watch.render);
  document.addEventListener('visibilitychange',watch.render);
  window.setInterval(() => { if (!document.hidden) watch.render(); },15000);
})();
