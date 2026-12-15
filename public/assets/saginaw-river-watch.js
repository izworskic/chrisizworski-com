(function () {
  'use strict';
  // Renders the "On the river now" answer and places reported ships on the river line.
  // Reads the same feed response the live map already fetched (shipwatch:update), so it adds no API request.
  const L = window.SaginawRiverLine;
  const by = id => document.getElementById(id);
  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const title = by('river-now-title'), body = by('river-now-body'), line = by('river-line');
  if (!L || !title || !body || !line) return;

  // Bridge rule for today, independent of the ship feed.
  try {
    const rule = L.bridgeRules(Date.now());
    const day = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Detroit', weekday: 'long', month: 'long', day: 'numeric'}).format(new Date());
    by('bridge-rule-date').textContent = 'Standing rule · ' + day + ' · 33 CFR 117.647';
    by('bridge-rule-head').textContent = rule.headline;
    by('bridge-rule-detail').textContent = rule.detail;
    const notice = L.lafayetteNotice(Date.now());
    if (notice) by('lafayette-notice-status').textContent = notice;
  } catch (e) { /* keep the static rule text */ }

  title.textContent = 'Checking AIS reports on the river\u2026';
  let model = null, pending = null, geometryFailed = false;
  fetch('./corridor.json', {signal: AbortSignal.timeout(6000)}).then(r => { if (!r.ok) throw Error('geometry'); return r.json(); })
    .then(d => { model = L.model(d); document.dispatchEvent(new CustomEvent('saginaw:geometry',{detail:d})); if (pending) render(pending); })
    .catch(() => { geometryFailed = true; document.dispatchEvent(new CustomEvent('saginaw:geometry',{detail:null})); render(pending || {}); });

  const fmtMile = m => 'mile ' + m.toFixed(1);
  const age = m => m < 1 ? 'reported just now' : 'reported ' + m + ' min ago';
  const DIR = {upriver: 'heading upriver', downriver: 'heading down to the bay', stopped: 'stopped', unknown: 'direction unclear'};

  function shipSentence(s) {
    if (s.direction === 'stopped') return s.nearDock ? 'Stopped near ' + s.nearDock + ' (reported position, not a confirmed berth).' : 'Reporting little or no speed at ' + fmtMile(s.mile) + '.';
    if (s.direction === 'unknown') return 'Course does not line up with the channel here, so its direction is unclear.';
    const next = s.nextBridge ? 'Next drawbridge: ' + s.nextBridge.name + ', ' + s.nextBridgeMiles.toFixed(1) + ' mi ' + (s.direction === 'upriver' ? 'ahead' : 'downriver') + '.' : (s.direction === 'upriver' ? 'Above the last Bay City drawbridge.' : 'No drawbridges left before the bay.');
    if (s.direction === 'upriver' && !s.reachesDowntown) return next + ' Its latest report is below downtown; every dock on this map is below Wenonah Park, so it may stop first. AIS does not report which dock.';
    if (s.direction === 'upriver') return next + ' It is past Wenonah Park, going on toward Saginaw.';
    return next;
  }

  function shipButton(s) {
    const b = node('button', 'Show on map', 'show-map');
    b.type = 'button';
    b.dataset.riverShip = s.mmsi;
    b.setAttribute('aria-label', 'Show on map: ' + s.name);
    b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('shipwatch:select', {detail: {mmsi: s.mmsi}})));
    return b;
  }

  function placeOnLine(river) {
    line.querySelectorAll('li.ship').forEach(n => n.remove());
    for (const s of river) {
      const li = node('li', null, 'stop ship ' + s.direction);
      li.dataset.mile = String(s.mile);
      const mi = node('span', s.mile.toFixed(1), 'mi'), mark = node('span', s.direction === 'upriver' ? '→' : s.direction === 'downriver' ? '←' : '●', 'mark');
      mark.setAttribute('aria-hidden', 'true');
      const text = node('div');
      text.append(node('strong', s.name), node('span', DIR[s.direction] + ' · ' + (s.speed != null ? s.speed.toFixed(1) + ' kn' : 'speed not reported') + ' · ' + age(s.ageMinutes)));
      text.append(shipButton(s));
      li.append(mi, mark, text);
      const after = [...line.querySelectorAll('li.stop:not(.ship)')].find(n => Number(n.dataset.mile) > s.mile);
      line.insertBefore(li, after || null);
    }
  }

  function render(state) {
    const active = document.activeElement;
    const focusScope = body.contains(active) ? body : line.contains(active) ? line : null;
    const focusShip = active?.dataset?.riverShip;
    renderReports(state);
    if (focusScope && focusShip && !active.isConnected) {
      const next = [...focusScope.querySelectorAll('[data-river-ship]')].find(b => b.dataset.riverShip === focusShip);
      if (next) next.focus({preventScroll:true});
      else { title.tabIndex = -1; title.focus({preventScroll:true}); }
    }
  }
  function renderReports(state) {
    pending = state;
    const {data, failed, blocked} = state;
    body.replaceChildren();
    if (blocked || (failed && !data)) {
      title.textContent = 'Live ship reports are unavailable right now';
      body.append(node('p', 'The feed did not return usable reports. That does not mean the river is empty. Use the current passage reports, or check the bridge rules and parks below.'));
      placeOnLine([]);
      return;
    }
    if (geometryFailed) {
      title.textContent = 'River-mile details are unavailable';
      body.append(node('p', 'The river map reference did not load. Use the live map or current passage reports; the bridge and shore references below are still available.'));
      placeOnLine([]);
      return;
    }
    if (!data) return;
    if (!model) { title.textContent = 'Reading the river…'; return; }
    const {river, inbound, bay} = model.classify(data.vessels, Date.now());
    placeOnLine(river);
    if (river.length) {
      title.textContent = river.length === 1 ? river[0].name + ' is on the river, ' + DIR[river[0].direction] + ' at ' + fmtMile(river[0].mile) : river.length + ' ships on the Saginaw River now';
      const list = node('ul', null, 'river-ships');
      for (const s of river) {
        const li = node('li');
        li.append(node('strong', s.name), node('span', ' · ' + fmtMile(s.mile) + ' · ' + DIR[s.direction] + ' · ' + age(s.ageMinutes), 'meta'), node('p', shipSentence(s)), shipButton(s));
        list.append(li);
      }
      body.append(list);
    } else {
      title.textContent = 'No ship reported on the Saginaw River right now';
      body.append(node('p', inbound.length ? 'Reports in the bay naming a river destination:' : bay.length ? 'Nothing in Saginaw Bay reports a Saginaw River destination. ' + bay.length + ' other vessel' + (bay.length === 1 ? ' is' : 's are') + ' in the bay.' : 'Nothing in Saginaw Bay reports a Saginaw River destination either.'));
    }
    if (inbound.length) {
      const list = node('ul', null, 'river-ships inbound');
      for (const s of inbound) {
        const li = node('li');
        li.append(node('strong', s.name), node('span', ' · in Saginaw Bay · destination "' + s.destination + '" · ' + age(s.ageMinutes), 'meta'), node('p', 'A reported destination is typed in by the crew and is not a confirmed arrival.'), shipButton(s));
        list.append(li);
      }
      if (river.length) body.append(node('p', 'Also in the bay, with a reported river destination:'));
      body.append(list);
    }
    body.append(node('p', (failed ? 'Refresh failed; showing the last reports received. ' : '') + 'AIS reports can be up to 30 minutes old. A missing report does not prove the river is empty.', 'fine'));
  }

  document.addEventListener('shipwatch:update', e => { if (e.detail?.site === 'saginaw') render(e.detail); });
})();
