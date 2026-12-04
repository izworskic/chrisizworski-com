(function () {
  'use strict';
  // Fills the "At the dock now" answer and draws ships on the approach dial.
  // Reads the feed response the shared live map already fetched (shipwatch:update); adds no API request.
  const A = window.MarquetteApproach;
  const by = id => document.getElementById(id);
  const title = by('dock-now-title'), body = by('dock-now-body'), shipsLayer = by('dial-ships'), list = by('dial-list');
  if (!A || !title || !body || !shipsLayer) return;
  const SVG = 'http://www.w3.org/2000/svg', C = 210, R = 180;
  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const svg = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  const age = m => m < 1 ? 'reported just now' : 'reported ' + m + ' min ago';
  const SIDE = {ore: 'beside the northeast face, the side the Coast Pilot names for ore and pellets', other: 'beside the southwest face'};

  // Season strip: Soo Locks closed January 15 through March 24 (USACE dates used on /soo-locks/).
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: 'America/Detroit', month: 'numeric', day: 'numeric'}).formatToParts(new Date()).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
    const md = p.month * 100 + p.day, closed = md >= 115 && md < 325;
    by('season-status').textContent = closed ? 'Poe Lock winter maintenance typically ends March 25 · check current Soo status' : 'Poe Lock usually operates through January 15 · check current Soo status';
  } catch (e) { /* keep static text */ }

  const select = s => document.dispatchEvent(new CustomEvent('shipwatch:select', {detail: {mmsi: s.mmsi}}));
  function mapButton(s) {
    const b = node('button', 'Show on map', 'show-map');
    b.type = 'button'; b.dataset.dockShip = s.mmsi;
    b.setAttribute('aria-label', 'Show on map: ' + s.name);
    b.addEventListener('click', () => select(s));
    return b;
  }

  function sentence(s) {
    if (s.status === 'dock') return (s.stopped ? 'Reporting little or no speed ' : s.motion === 'moving' ? 'Reporting movement ' : 'Position reported ') + (s.side ? SIDE[s.side] : 'within 600 m of the dock') + '. One report is a position, not a confirmed berth or loading.';
    if (s.status === 'harbor') return 'In or just off the Upper Harbor, ' + s.miles.toFixed(1) + ' mi from the dock' + (s.stopped ? ', reporting little or no speed.' : '.');
    const where = s.miles.toFixed(0) + ' mi ' + s.direction + ' of the dock';
    if (s.status === 'inbound') return where + ', course pointed at Marquette' + (s.reportsMarquette ? ' and destination "' + s.destination + '"' : '') + '.';
    return where + ', destination "' + s.destination + '" (typed in by the crew; not a confirmed arrival).';
  }

  function drawDial(ships) {
    shipsLayer.replaceChildren();
    for (const s of ships) {
      const r = Math.min(s.miles, A.DIAL_MILES) / A.DIAL_MILES * R, a = s.fromDock * Math.PI / 180;
      const x = C + r * Math.sin(a), y = C - r * Math.cos(a);
      const cls = s.status === 'dock' || s.status === 'harbor' ? 'at-dock' : s.status;
      const g = svg('g', {class: 'dial-ship ' + cls + (s.miles > A.DIAL_MILES ? ' beyond' : ''), transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')', tabindex: 0, role: 'button', 'data-dock-ship': s.mmsi, 'aria-label': 'Show on map: ' + s.name + ', ' + sentence(s)});
      const t = svg('title', {}); t.textContent = s.name + ' · ' + s.miles.toFixed(0) + ' mi'; g.append(t);
      if (s.course !== null && !s.stopped) g.append(svg('path', {d: 'M0,-11 L6,7 L0,3 L-6,7 Z', transform: 'rotate(' + Math.round(s.course) + ')'}));
      else g.append(svg('circle', {r: 6}));
      if (cls === 'inbound' || cls === 'destination') { const right = x > C + 40; const label = svg('text', {x: right ? -10 : 10, y: -8, 'text-anchor': right ? 'end' : 'start'}); label.textContent = s.name; g.append(label); }
      g.addEventListener('click', () => select(s));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(s); } });
      shipsLayer.append(g);
    }
  }

  function drawList(ships) {
    if (!list) return;
    list.replaceChildren();
    for (const s of ships.filter(x => x.status !== 'other').slice(0, 8)) {
      const li = node('li', null, s.status === 'dock' || s.status === 'harbor' ? 'at-dock' : 'inbound');
      li.append(node('strong', s.name), node('span', ' · ' + (s.status === 'dock' ? 'at the dock area' : s.miles.toFixed(0) + ' mi ' + s.direction), 'meta'));
      list.append(li);
    }
  }

  function render(state) {
    const active = document.activeElement;
    const focusScope = body.contains(active) ? body : shipsLayer.contains(active) ? shipsLayer : null;
    const mmsi = active?.getAttribute('data-dock-ship');
    renderReports(state);
    if (focusScope && mmsi && !active.isConnected) {
      const next = [...focusScope.querySelectorAll('[data-dock-ship]')].find(el => el.getAttribute('data-dock-ship') === mmsi);
      if (next) next.focus({preventScroll:true});
      else { title.tabIndex = -1; title.focus({preventScroll:true}); }
    }
  }

  function renderReports({data, failed, blocked}) {
    body.replaceChildren();
    if (blocked || (failed && !data)) {
      title.textContent = 'Live ship reports are unavailable right now';
      body.append(node('p', 'The feed did not return usable reports. That does not mean the harbor is empty. Use the current passage reports, or the viewing and dock details below.'));
      drawDial([]); drawList([]); return;
    }
    if (!data) return;
    const {dock, coming, dial} = A.classify(data.vessels, Date.now());
    drawDial(dial); drawList(dial);
    const atDock = dock.filter(s => s.status === 'dock');
    if (atDock.length) title.textContent = atDock.length === 1 ? atDock[0].name + ' is reported at the ore dock' : atDock.length + ' ships reported at the ore dock';
    else if (dock.length) title.textContent = dock[0].name + ' is in the Upper Harbor';
    else if (coming.length) title.textContent = 'No ship reported at the dock; ' + coming[0].name + ' is ' + coming[0].miles.toFixed(0) + ' mi out' + (coming[0].status === 'inbound' ? ' with a reported course toward Marquette' : '');
    else title.textContent = 'No ship reported at the Marquette ore dock right now';
    const shown = [...dock, ...coming].slice(0, 6);
    if (shown.length) {
      const ul = node('ul', null, 'dock-ships');
      for (const s of shown) { const li = node('li'); li.append(node('strong', s.name), node('span', ' · ' + age(s.ageMinutes), 'meta'), node('p', sentence(s)), mapButton(s)); ul.append(li); }
      body.append(ul);
    } else body.append(node('p', 'Nothing within 150 miles reports a course or destination for Marquette either.'));
    body.append(node('p', (failed ? 'Refresh failed; showing the last reports received. ' : '') + 'AIS reports can be up to 30 minutes old. A missing report does not prove the harbor is empty.', 'fine'));
  }

  document.addEventListener('shipwatch:update', e => { if (e.detail?.site === 'marquette') render(e.detail); });
})();
