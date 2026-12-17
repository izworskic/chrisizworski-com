(function () {
  'use strict';

  const API = '/api/duluth-canal';
  const ZONE = 'America/Chicago';
  const CANAL = [46.7783, -92.0908];
  const WATCH_SPOTS = [
    { id: 'north', number: 1, name: 'North side / Visitor Center', lat: 46.779847, lon: -92.092464, note: 'North-side view beside the Maritime Visitor Center. Watch the bridge and the freighter hull from the public canal paths.' },
    { id: 'south', number: 2, name: 'South side / Park Point', lat: 46.778722, lon: -92.092028, note: 'Park Point side: look back toward the bridge and Duluth waterfront for a wider ship photograph.' },
    { id: 'lakewalk', number: 3, name: 'Canal Park / Lakewalk', lat: 46.780067, lon: -92.091333, note: 'Walk along the lakefront, then turn toward the canal when a supported ship window approaches.' }
  ];
  const CAMERAS = [
    {
      id: 'canal', name: 'Canal Cam — Maritime Visitor Center', shortName: 'Canal Cam', lat: 46.779861, lon: -92.092361,
      youtubeId: 'HPS48TMmNag', directUrl: 'https://www.youtube.com/live/HPS48TMmNag', operator: 'Duluth Harbor Cam',
      note: 'See the canal and lift bridge from the Maritime Visitor Center roof. A live view is not a ship timetable.'
    },
    {
      id: 'lodge', name: 'Ship Cam — Lift Bridge Lodge', shortName: 'Ship Cam', lat: 46.7818492, lon: -92.0929547,
      youtubeId: 'H6cm5Hf-yFY', directUrl: 'https://www.youtube.com/live/H6cm5Hf-yFY', operator: 'Vibe with Mike',
      note: 'A second look at the harbor and bridge area from the Lift Bridge Lodge side.'
    }
  ];

  const $ = id => document.getElementById(id);
  let map = null;
  let keepView = false;
  let vesselLayer = null;
  let candidateLayer = null;
  let previous = null;
  let currentData = null;
  let busy = false;
  const changes=window.DuluthChanges;
  let changeState=changes?changes.initial():null,changeTimer;
  let activeCameraId = CAMERAS[0].id;
  const markers = new Map();
  const spotMarkers = new Map();
  const cameraMarkers = new Map();

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, className, handler) {
    const node = el('button', text, className);
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
  }

  function time(value) {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return 'time unavailable';
    return new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' }).format(d);
  }

  function dayTime(value) {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return 'time unavailable';
    return new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(d);
  }

  function range(window) {
    if (!window) return 'window unavailable';
    const start = new Date(window.start);
    const end = new Date(window.end);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 'window unavailable';
    const df = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
    return df.format(start) === df.format(end) ? `${dayTime(start)}–${time(end)}` : `${dayTime(start)}–${dayTime(end)}`;
  }

  function age(v) {
    const mins = Math.max(0, Math.round((Date.now() - Date.parse(v.seen)) / 60000));
    return mins === 0 ? 'just now' : `${mins} min ago`;
  }

  function confidenceLabel(value) {
    const n = Number(value);
    if (n >= 0.8) return 'strong evidence';
    if (n >= 0.65) return 'good evidence';
    return 'moderate evidence';
  }

  function explainCandidate(c) {
    if (c.evidenceType === 'harbor-motion') return 'Inside the harbor, this ship’s recent course points toward the Duluth Ship Canal. Watch for a possible outward passage.';
    if (c.evidenceType === 'lake-approach') return 'Out on Lake Superior, this ship is moving toward the canal entrance. Follow its position as it draws closer to the bridge.';
    return 'This ship reports Duluth as its destination, and its recent course supports a possible passage through the ship canal.';
  }

  function scrollMap() {
    keepView = true;
    const node = $('duluthVesselMap');
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      if (map) map.invalidateSize({ pan: false, animate: false });
    }, 250);
  }

  // One device list shared with the Soo and Great Lakes tracker. Keep
  // vessel names out of links, analytics and the server request.
  const ships = window.CizMemory && window.SooWatchlist && window.CizMemory.createSavedList({
    key: 'ciz:soo-locks:ships:v1', maxItems: 8, maxIdLength: 64,
    normalizeId: window.SooWatchlist.normalizeShipName
  });
  const shipKey = name => name.toUpperCase().replace(/[.\s-]/g, '');
  function shipAction(pick, actions, primary = true) {
    if (!ships || !pick.name || pick.name.length > 64) return;
    const id = window.SooWatchlist.normalizeShipName(pick.name);
    if (!/[A-Z]/.test(id) || /^(?:UNKNOWN|UNNAMED|N\/A|(?:VESSEL|MMSI|SHIP)\s*#?\d*)$/i.test(id)) return;
    const status = el('div', '', 'ship-feedback');
    status.setAttribute('role', 'status');
    const find = items => items.find(item => shipKey(item.id) === shipKey(id));
    function reflect(items) {
      const saved = Boolean(find(items));
      toggle.setAttribute('aria-pressed', String(saved));
      toggle.textContent = saved ? 'Remove from my ships' : 'Save ship';
    }
    const toggle = button('', 'button secondary compact', () => {
      const items = ships.read();
      const match = find(items);
      if (!match && items.length >= 8) {
        status.textContent = 'All eight spots are full. Open My ships to remove one first.';
        return;
      }
      const result = ships.write(match ? ships.remove(items, match.id) : ships.add(items, id, new Date().toISOString()));
      reflect(result.list);
      document.querySelectorAll('[data-save]').forEach(node => {
        if (node.dataset.save === String(pick.mmsi)) {
          node.setAttribute('aria-pressed', toggle.getAttribute('aria-pressed'));
          node.textContent = toggle.textContent;
        }
      });
      if (result.ok && !match) measure('ship_save', primary ? 'watch' : 'board', true);
      status.textContent = !result.ok ? 'Storage unavailable. Changes apply only to this tab.'
        : match ? 'Removed from My ships.' : 'Saved on this device. Open My ships to follow this ship across the lakes.';
    });
    if (primary) toggle.id = 'saveDuluthShip';
    toggle.dataset.save = pick.mmsi;
    reflect(ships.read());
    actions.append(toggle);
    actions.after(status);
  }
  if (ships) ships.subscribe(() => {
    if (currentData) render(currentData, unavailable);
    renderChanges();
  });

  function renderPick(data, failed) {
    const card = $('watchPick');
    card.replaceChildren();
    const pick = data.watchPick;
    if (failed) {
      card.className = 'watch-card quiet';
      card.append(el('div', 'LIVE DATA TEMPORARILY UNAVAILABLE', 'watch-kicker'),
        el('h2', 'Current passage estimate unavailable'),
        el('p', 'The latest AIS refresh failed. Earlier passage windows are withheld until fresh reports return. This is not a zero-traffic report.', 'stale-warning'),
        el('p', 'Check the harbor forecast or the camera while reports recover.', 'watch-note'));
      return;
    }
    if (!pick) {
      card.className = 'watch-card quiet';
      const nearby = data.mapVessels || [];
      const actions = el('div', '', 'watch-actions');
      actions.append(button('See nearby ships', 'button compact', () => {
        const tab = document.querySelector('[data-show="nearby"]');
        tab.click();
        tab.focus({ preventScroll: true });
        $('ship-board').scrollIntoView();
      }), button('Check the bridge', 'button secondary compact', () => openCanalCam()));
      const why = el('details');
      why.append(el('summary', 'Why no time yet?'), el('p', 'Current AIS does not support a useful bridge-passage window. That is not a zero-traffic report.'));
      card.append(
        el('div', 'LOOKING FOR A CANAL PASSAGE', 'watch-kicker'),
        el('h2', 'No approaching ship confirmed for this watch yet.'),
        el('p', nearby.length
          ? nearby.length + (nearby.length === 1 ? ' ship has' : ' ships have') + ' reported nearby. None shows a clear approach to the Aerial Lift Bridge.'
          : 'No recent local positions to show. Check the forecast for later arrivals or look down the canal on camera.')
      );
      const moving = nearby.filter(v => v.name && fresh(v.seen, 15) && localShipState(v) === 'local')
        .sort((a,b) => Date.parse(b.seen) - Date.parse(a.seen))[0];
      if (moving) {
        const preview = el('div', '', 'nearby-preview');
        preview.append(el('strong', moving.name), el('span', 'Nearby · ' + moving.speedKnots.toFixed(1) + ' kn · ' + age(moving)));
        card.append(preview);
        if (map) actions.firstElementChild.replaceWith(button('Show ship on map', 'button compact', () => focusVessel(moving.mmsi)));
      }
      if (nearby.length) card.append(actions);
      card.append(why);
      return;
    }

    card.className = 'watch-card';
    const direction = pick.direction === 'departure' ? 'Departing through the canal' : 'Arriving through the canal';
    const heading = el('div', '', 'watch-heading');
    heading.append(el('span', direction, 'direction-pill'), el('span', confidenceLabel(pick.confidence), 'confidence-pill'));
    const action = el('div', '', 'arrival-action');
    action.append(
      el('span', 'Plan around', 'arrival-label'),
      el('strong', range(pick.window) + ' CT', 'arrival-time'),
      el('span', 'AIS report ' + dayTime(pick.seen) + ' CT · ' + pick.distanceNm + ' NM from the canal', 'arrival-detail')
    );
    const actions = el('div', '', 'watch-actions');
    actions.append(
      button('Locate this ship', 'button compact', () => focusVessel(pick.mmsi)),
      button('Open live camera', 'button secondary compact', () => openCanalCam(true)),
      button('Choose a shore view', 'button secondary compact', () => {
        if (map && spotMarkers.size) focusAllWatchSpots();
        else $('where-watch').scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );
    if (!map) actions.firstElementChild.remove();
    const plan = el('details');
    plan.id = 'watchPlan';
    plan.open = expanded.has('watchPlan');
    plan.append(el('summary', 'Can I catch this ship?'), tripPlan(pick),
      el('p', explainCandidate(pick) + ' Remember, this is a watching window, not a guaranteed bridge opening.', 'watch-note'));
    plan.addEventListener('toggle', () => {
      if (plan.isConnected) plan.open ? expanded.add('watchPlan') : expanded.delete('watchPlan');
    });
    card.append(el('div', 'NEXT SHIP WORTH WATCHING', 'watch-kicker'),
      el('h2', pick.name), heading, action, actions, plan);
    shipAction(pick, actions);
  }

  // One usable board view and at most one ship action per document, even
  // after refreshes. No name, MMSI, times, query text or storage keys.
  let viewed = false;
  let completed = false;
  let filter = 'all';
  let unavailable = false;
  const expanded = new Set();
  function measure(event, choice, shipAction = false) {
    if (typeof window.gtag !== 'function') return;
    // Analytics is optional and must never change the state of the watch.
    try {
      window.gtag('event', 'duluth_' + event, { choice });
      if (shipAction && viewed && !completed && !unavailable) {
        completed = true;
        window.gtag('event', 'duluth_watch_complete', { choice: event });
      }
    } catch (_) { /* The board also works when analytics is blocked. */ }
  }

  // The same visit applies to the featured vessel and every board row.
  // Keep it in this tab only. Store a calendar day so refresh cannot extend it.
  const trip = {minutes:null, date:null, time:'', badTime:false};
  const plans = new WeakMap();
  function syncPlans() {
    document.querySelectorAll('.trip-plan').forEach(box => plans.get(box)?.());
  }
  function showOther(id) {
    if (!currentData || unavailable || !fresh(currentData.checkedAt,15)) return;
    filter = 'all';
    expanded.add(id);
    render(currentData, false);
    const row = Array.from($('anticipatedShips').querySelectorAll('.timed')).find(node=>node.dataset.ship===String(id));
    if (row) {
      row.open = true;
      row.querySelector('summary').focus({preventScroll:true});
      row.scrollIntoView({block:'center'});
    } else $('ship-board').scrollIntoView();
  }
  function tripPlan(c) {
    const box = el('div', '', 'trip-plan');
    const options = el('div', '', 'trip-options');
    options.setAttribute('role', 'group');
    options.setAttribute('aria-label', 'Minutes to reach the canal, including parking');
    const result = el('div', '', 'visit-result');
    result.setAttribute('role','status');
    result.setAttribute('aria-atomic','true');
    const actions = el('div','','visit-actions');
    const choices = [5,15,30,60];
    const planner = window.DuluthVisit;
    const minutes = el('input');
    minutes.type='number'; minutes.inputMode='numeric'; minutes.min='0'; minutes.max='720'; minutes.placeholder='min';
    const day = el('select');
    day.setAttribute('aria-label','Day you must leave Canal Park');
    const timeLimit = el('input');
    timeLimit.type='time';
    timeLimit.setAttribute('aria-label','Leave Canal Park by, Central time');
    const clear = button('Clear time','',()=>{
      trip.time='';trip.date=null;trip.badTime=false;timeLimit.value='';syncPlans();timeLimit.focus();
    });
    function setTravel(value) {
      trip.minutes=value;
      syncPlans();
    }
    for (const n of choices) {
      options.append(button(n+' min','',()=>{
        setTravel(n);
        measure('trip_plan',c.direction,true);
      }));
    }
    minutes.addEventListener('input',()=>{
      setTravel(minutes.validity.badInput ? NaN : minutes.value==='' ? null : minutes.valueAsNumber);
    });
    function setLimit() {
      trip.time=timeLimit.value;
      trip.badTime=timeLimit.validity.badInput;
      trip.date=day.value;
      syncPlans();
    }
    day.addEventListener('change',setLimit);
    timeLimit.addEventListener('input',setLimit);
    timeLimit.addEventListener('change',setLimit);
    const travelLabel=el('label','Minutes to the canal, including parking and walking','visit-travel');
    travelLabel.append(minutes);
    box.append(travelLabel,options);
    if (planner) {
      const limit=el('div','','visit-deadline');
      limit.append(day,timeLimit,clear);
      box.append(el('strong','Leave Canal Park by (Central time, optional)'),limit);
    }
    box.append(result,actions);
    function answer(title,detail) {
      const text=title+(detail?' '+detail:'');
      if (result.textContent!==text) result.replaceChildren(el('strong',title),detail?' '+detail:'');
    }
    function reflect() {
      const now=Date.now(), travel=trip.minutes;
      if (document.activeElement!==minutes) minutes.value=Number.isFinite(travel)?String(travel):'';
      Array.from(options.children).forEach((node,i)=>node.setAttribute('aria-pressed',String(choices[i]===travel)));
      actions.replaceChildren();
      if (planner) {
        const dates=planner.dates(now);
        const selected=trip.date || dates[0];
        if (day.dataset.first!==dates[0] || !Array.from(day.options).some(x=>x.value===selected)) {
          day.dataset.first=dates[0];
          day.replaceChildren(new Option('Today',dates[0]),new Option('Tomorrow',dates[1]));
          if (!dates.includes(selected)) day.add(new Option(selected,selected));
        }
        day.value=selected;
        if (document.activeElement!==timeLimit) timeLimit.value=trip.time;
      }
      if (travel===null) return answer('How long to get here?','Choose a time above or enter your own. Use 0 if you’re already here.');
      if (!Number.isInteger(travel)||travel<0||travel>720) return answer('Check your travel time.','Enter 0 to 720 whole minutes.');
      if (!fresh(c.seen,15) || !fresh(currentData?.checkedAt,15) || unavailable) return answer('Check the live camera.','Wait for a fresh ship report.');
      if (!planner) return answer('Compare your arrival with the estimated passage above.','Refresh to try the visit planner again.');
      const until=trip.time ? planner.instant(trip.date,trip.time) : null;
      if (trip.badTime || (trip.time && until===null)) return answer('Check your departure time.','Use a complete, unambiguous Duluth time or clear the limit.');
      const f=planner.classify(c,now,travel,until);
      const span=(from,to)=>range({start:from,end:to})+' CT';
      const leave=f.leave>now ? 'Aim to leave by '+dayTime(f.leave)+' CT to catch the start.' : 'Leave now to reach the canal at the estimated start.';
      if (f.kind==='expired') return answer('That time has passed.','Choose a later time or change the day.');
      if (f.kind==='unknown') return answer('Wait for a fresh estimate.','Check the Canal Cam in the meantime.');
      if (f.kind==='open' && f.arrival <= f.start) return answer(leave,'Recheck before leaving. Ships can change speed or route.');
      if (f.kind==='full') return answer('The whole estimated window fits.',leave+' You can cover '+span(f.from,f.to)+'.');
      if (f.kind==='partial' || f.kind==='open') {
        const startRisk=f.arrival>f.start ? ' You may miss the start.' : '';
        const endRisk=f.to<f.end ? ' The ship may pass after you leave.' : '';
        answer('Part of the window fits.',span(f.from,f.to)+' overlaps your visit.'+startRisk+endRisk);
      } else if (f.kind==='early') {
        answer('You’d leave before the passage.', 'You need to leave by '+dayTime(until)+' CT. The estimate starts at '+dayTime(f.start)+' CT.');
      } else if (f.kind==='late') {
        answer('You’d arrive too late.', 'You’d reach the canal at '+dayTime(f.arrival)+' CT and miss the start and end of this estimate.');
      } else if (f.kind==='no-time') {
        answer('No time at the canal.', 'You’d reach it at '+dayTime(f.arrival)+' CT, at or after your departure limit.');
      } else answer('Too close to count on.', 'Less than a minute of the estimate fits your visit.');
      const next=planner.alternative(currentData.candidates,c,now,travel,until);
      if (next && (!['partial','open'].includes(f.kind) || next.fit.kind==='full' || next.fit.kind==='open')) {
        actions.append(button((next.fit.kind==='partial'?'Partial watch · ':'Try ')+(next.ship.name||'another ship')+' · '+span(next.fit.from,next.fit.to),
          'button compact',()=>showOther(next.ship.mmsi)));
      }
      actions.append(button('Open Canal Cam','button compact',()=>openCanalCam(true)));
    }
    plans.set(box,reflect);
    reflect();
    return box;
  }
  function shipRow(c, timed, selected) {
    const row = el('details', '', timed ? 'ship-row timed' : 'ship-row');
    row.dataset.ship = c.mmsi;
    const summary = el('summary');
    const line = el('span', '', 'ship-line');
    const speed = Number.isFinite(c.speedKnots) ? c.speedKnots.toFixed(1) + ' kn' : 'Speed unavailable';
    const label = timed
      ? (selected ? 'NEXT WATCH' : c.direction === 'departure' ? 'Departure candidate' : 'Arrival candidate')
      : 'Nearby · ' + age(c);
    line.append(el('strong', c.name || 'Vessel ' + c.mmsi), el('span', timed && selected ? label + ' · ' + c.direction : label),
      el('b', timed ? range(c.window) + ' CT' : speed));
    summary.append(line);
    const details = el('div', '', 'ship-detail');
    details.append(el('p', shipTypeLabel(c) + ' · ' + speed + ' · Reported ' + dayTime(c.seen) + ' CT'));
    if (timed) {
      details.append(el('p', explainCandidate(c)), el('p', c.direction === 'departure'
        ? 'Look toward the harbor first. The ship would pass the bridge before heading out between the piers.'
        : 'Look between the pier lights on the lake side first, then follow the bow toward the bridge.'), tripPlan(c));
    } else {
      details.append(el('p', 'No passage time for this position. A ship can move within the harbor without passing the bridge.'));
    }
    const tools = el('div', '', 'ship-tools');
    if (map) tools.append(button('Show on map', 'button', () => focusVessel(c.mmsi)));
    if (timed) tools.append(button('Watch Canal Cam', 'button secondary', () => openCanalCam(true)));
    details.append(tools);
    shipAction(c, tools, false);
    row.append(summary, details);
    row.open = expanded.has(c.mmsi);
    row.addEventListener('toggle', () => {
      if (!row.isConnected || row.open === expanded.has(c.mmsi)) return;
      if (row.open) {
        expanded.add(c.mmsi);
        measure('ship_select', timed ? c.direction : 'nearby');
      } else expanded.delete(c.mmsi);
    });
    return row;
  }

  function renderCandidates(data, failed) {
    const list = $('anticipatedShips');
    const status = $('board-status');
    const candidates = data.candidates || [];
    const nearby = (data.mapVessels || []).filter(v => !candidates.some(c => c.mmsi === v.mmsi))
      .sort((a,b) => (b.speedKnots ?? -1) - (a.speedKnots ?? -1));
    const all = filter === 'all';
    const timed = candidates.filter(c => all || c.direction === filter);
    const others = all || filter === 'nearby' ? nearby : [];
    document.querySelectorAll('[data-show]').forEach(b => {
      b.setAttribute('aria-pressed', String(filter === b.dataset.show));
      b.disabled = failed;
    });
    list.replaceChildren();
    if (failed) {
      status.textContent = 'Passage windows are unavailable until fresh AIS returns. Check the published harbor forecast separately.';
      return;
    }
    status.textContent = filter === 'nearby' ? 'Other recent positions within 28 nautical miles. No canal time inferred.'
      : 'Estimated passages in Central time, sorted by midpoint. Open a ship for travel times and views.';
    for (const c of timed) list.append(shipRow(c, true, c.mmsi === data.watchPick?.mmsi));
    if (!timed.length && filter !== 'nearby') {
      const empty = el('div', '', 'empty-state');
      if (all) {
        empty.append(el('strong', 'No likely canal passage to list right now.'));
        status.textContent = 'Only ships with a recent course toward this entrance get a time.';
      } else {
        empty.append(el('strong', filter === 'arrival' ? 'No estimated arrivals right now.' : 'No estimated departures right now.'));
      }
      const link = el('a', 'Check later calls at Harbor Lookout ↗');
      link.href = 'https://harborlookout.com/';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      empty.append(' ', link);
      list.append(empty);
    }
    if (all && nearby.length) list.append(el('h3', 'Nearby without a passage time · ' + nearby.length));
    if (filter === 'nearby' && !nearby.length) status.textContent = 'No other recent local reports. Ships may still be in the harbor.';
    for (const vessel of all ? others.slice(0, 3) : others) list.append(shipRow(vessel, false, false));
    if (all && others.length > 3) {
      list.append(button('All ' + others.length + ' nearby reports', 'button secondary', () => {
        const tab = document.querySelector('[data-show="nearby"]');
        tab.click();
        tab.focus();
      }));
    }
  }

  document.querySelectorAll('[data-show]').forEach(b => b.addEventListener('click', () => {
    if (!currentData) return;
    filter = b.dataset.show;
    measure('schedule_filter', filter);
    renderCandidates(currentData, unavailable);
  }));
  document.addEventListener('click', event => {
    if (event.target.closest('a[href="https://harborlookout.com/"]')) measure('forecast_open', 'port');
  });
  $('lift-bridge').addEventListener('toggle', () => {
    if ($('lift-bridge').open) measure('bridge_open', 'rule');
  });
  function showBridgeRule() {
    if (location.hash === '#lift-bridge') $('lift-bridge').open = true;
  }
  showBridgeRule();
  window.addEventListener('hashchange', showBridgeRule);
  document.querySelector('a[href="#lift-bridge"]').addEventListener('click', () => { $('lift-bridge').open = true; });

  function renderMonitorSummary(data, failed) {
    const pick = data.watchPick;
    const next = $('monitorNext');
    if (next) {
      next.replaceChildren(el('div', 'NEXT WATCH', 'monitor-kicker'));
      if (pick) {
        next.append(
          el('strong', pick.name, 'monitor-title'),
          el('span', range(pick.window) + ' CT', 'monitor-detail'),
          el('span', `${pick.distanceNm} NM · ${Number(pick.speedKnots).toFixed(1)} kn · ${confidenceLabel(pick.confidence)}`, 'monitor-meta'),
          button('Locate next ship', 'map-jump', () => focusVessel(pick.mmsi))
        );
      } else {
        next.append(el('strong', 'No supported passage yet', 'monitor-title'), el('span', 'The harbor may still be active. Explore recent ships, cameras and shore viewpoints.', 'monitor-detail'));
      }
      if (failed) next.replaceChildren(el('div', 'NEXT WATCH', 'monitor-kicker'), el('strong', 'Current passage estimate unavailable', 'monitor-title'), el('span', 'The latest refresh failed. Last-known positions are not current passage predictions.', 'monitor-stale'));
    }
    const focus = $('focusNext');
    if (focus) focus.disabled = failed || !pick || !map;
    const visual = $('monitorVisual');
    if (visual) {
      visual.replaceChildren(
        el('div', 'VISUAL CHECK', 'monitor-kicker'),
        el('strong', '2 mapped live cameras', 'monitor-title'),
        el('span', 'Watch the lift bridge from the Maritime Visitor Center roof, or see a second angle near Lift Bridge Lodge.', 'monitor-detail'),
        button('Focus cameras', 'map-jump', focusAllCameras)
      );
    }
    const inPerson = $('monitorInPerson');
    if (inPerson) {
      inPerson.replaceChildren(
        el('div', 'IN PERSON', 'monitor-kicker'),
        el('strong', '3 mapped watch spots', 'monitor-title'),
        el('span', 'Choose a close canal view, a full bridge photograph, or a Lakewalk stroll. Green map numbers match the places below.', 'monitor-detail'),
        button('Show watch spots', 'map-jump', focusAllWatchSpots)
      );
    }
  }

  function vesselPopup(v, failed = false) {
    const wrap = el('div');
    wrap.append(el('strong', v.name || `Vessel ${v.mmsi}`));
    const motion = v.speedKnots == null ? 'speed unavailable' : `${(v.speedKnots * 1.15078).toFixed(1)} mph (${Number(v.speedKnots).toFixed(1)} kn)`;
    wrap.append(el('p', `${failed ? 'Last-known position · ' : ''}${motion} · report ${age(v)}`));
    wrap.append(el('p', `AIS type: ${shipTypeLabel(v)}`));
    if (v.destination) wrap.append(el('p', `AIS destination: ${v.destination}`));
    if (v.lengthMeters) wrap.append(el('p', `Length: ${Math.round(v.lengthMeters)} m`));
    wrap.append(button('Open live camera monitor', 'map-jump', () => openCameraMonitor(false)));
    return wrap;
  }

  function candidatePopup(c, selected) {
    const wrap = el('div');
    wrap.append(el('strong', selected ? `NEXT WATCH · ${c.name}` : c.name));
    wrap.append(el('p', `${c.direction === 'departure' ? 'Departure' : 'Arrival'} planning window: ${range(c.window)}`));
    wrap.append(el('p', `${c.distanceNm} NM · ${Number(c.speedKnots).toFixed(1)} kn · AIS ${c.ageMinutes} min old`));
    wrap.append(el('p', `${confidenceLabel(c.confidence)} · ${c.sizeLabel}`));
    wrap.append(el('p', `AIS type: ${shipTypeLabel(c)}`));
    wrap.append(button('Open live camera monitor', 'map-jump', () => openCameraMonitor(false)));
    return wrap;
  }

  function installMonitorStyles() {
    if ($('duluthMonitorStyles')) return;
    const style = document.createElement('style');
    style.id = 'duluthMonitorStyles';
    style.textContent = `
      .watch-place-card{position:relative;transition:border-color .18s ease,box-shadow .18s ease,transform .18s ease}
      .watch-place-card.is-active{border-color:#2f7057;box-shadow:0 0 0 2px rgba(47,112,87,.12),0 5px 18px rgba(28,43,50,.07);transform:translateY(-1px)}
      .watch-place-head{display:flex;align-items:flex-start;gap:9px;margin-bottom:6px}.watch-place-head h3{margin:1px 0 0}
      .watch-place-number{flex:0 0 26px;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#2f7057;color:#fff;border:2px solid #fff;box-shadow:0 1px 5px rgba(23,63,80,.25);font:700 11px/1 Arial,sans-serif}
      .watch-place-actions{margin-top:10px}.watch-spot-marker,.camera-map-marker,.ship-map-marker{background:transparent;border:0}
      .watch-spot-marker span{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#2f7057;color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(18,52,64,.35);font:700 12px/1 Arial,sans-serif;transition:transform .15s ease,background .15s ease}
      .watch-spot-marker.is-active span{background:#173f50;transform:scale(1.18)}
      .camera-map-marker span{width:34px;height:28px;border-radius:6px;display:flex;align-items:center;justify-content:center;background:#6a4c86;color:#fff;border:2px solid #fff;box-shadow:0 2px 9px rgba(18,52,64,.4);font:700 10px/1 Arial,sans-serif;transition:transform .15s ease,background .15s ease}
      .camera-map-marker.is-active span{background:#b9572a;transform:scale(1.12)}
      .ship-map-marker .ship-glyph{display:block;width:100%;height:100%;filter:drop-shadow(0 2px 3px rgba(18,52,64,.38))}
      .ship-map-marker svg{display:block;width:100%;height:100%;overflow:visible}
      .ship-map-marker.is-candidate .ship-hull{fill:#146c86}
      .ship-map-marker.is-local .ship-hull{fill:#567d8b}
      .ship-map-marker.is-stopped .ship-hull{fill:#8a6a42}
      .ship-map-marker.is-motion-unknown .ship-hull{fill:#68797f}
      .ship-map-marker.is-selected .ship-hull{fill:#b9572a}
      .ship-map-marker.is-selected .ship-glyph{filter:drop-shadow(0 0 6px rgba(185,87,42,.7)) drop-shadow(0 2px 3px rgba(18,52,64,.42))}
      .ship-map-marker .ship-fallback{display:flex;align-items:center;justify-content:center;width:100%;height:100%;border:2px solid #fff;border-radius:5px;background:#506873;color:#fff;font-weight:700}
      .ship-map-marker.is-selected .ship-fallback{background:#b9572a}
    `;
    document.head.append(style);
  }

  function watchSpotIcon(spot, active) {
    return L.divIcon({ className: `watch-spot-marker${active ? ' is-active' : ''}`, html: `<span>${spot.number}</span>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -16] });
  }

  function cameraIcon(camera, active) {
    return L.divIcon({ className: `camera-map-marker${active ? ' is-active' : ''}`, html: '<span>CAM</span>', iconSize: [34, 28], iconAnchor: [17, 14], popupAnchor: [0, -15] });
  }

  function localShipState(vessel) {
    const speed = vessel?.speedKnots;
    return typeof speed !== 'number' || !Number.isFinite(speed) || speed < 0
      ? 'motion-unknown' : speed > 0.5 ? 'local' : 'stopped';
  }

  function shipTypeLabel(vessel) {
    const icons = window.SeawayVesselIcons;
    return icons?.KINDS.find(item => item.kind === icons.classify(vessel))?.label || 'Type display unavailable';
  }

  function shipIcon(vessel, state = 'candidate') {
    const selected = state === 'selected';
    const shape = window.SeawayVesselIcons?.icon(vessel, { zoom: map?.getZoom() ?? 12, selected });
    // Category and reported-length band come from the shared AIS factory.
    // Color continues to describe the local watch state, not vessel type.
    // Never rotate side profiles by course or infer vessel type from length.
    const [width, height] = shape?.size || (selected ? [56, 34] : [38, 28]);
    const className = ['ship-map-marker', 'soo-ais-symbol', 'type-' + (shape?.kind || 'unknown'), 'size-' + (shape?.band || 'unknown'), 'is-' + state].join(' ');
    const html = shape ? '<span class="ship-glyph" aria-hidden="true">' + shape.html + '</span>' : '<span class="ship-fallback" aria-hidden="true">?</span>';
    return L.divIcon({ className, html, iconSize: [width, height], iconAnchor: [Math.round(width / 2), Math.round(height / 2)], popupAnchor: [0, -Math.round(height / 2)] });
  }

  function watchSpotPopup(spot) {
    const wrap = el('div');
    wrap.append(el('strong', `${spot.number}. ${spot.name}`), el('p', spot.note));
    return wrap;
  }

  function cameraPopup(camera) {
    const wrap = el('div');
    wrap.append(el('strong', camera.name), el('p', camera.note), el('p', `Feed operator: ${camera.operator}`));
    const watchButton = button('Watch this camera', 'map-jump', () => {
      activeCameraId = camera.id;
      openCameraMonitor(true);
    });
    wrap.append(watchButton);
    return wrap;
  }

  function setActiveWatchSpot(id) {
    document.querySelectorAll('[data-watch-spot]').forEach(card => card.classList.toggle('is-active', card.dataset.watchSpot === id));
    WATCH_SPOTS.forEach(spot => {
      const marker = spotMarkers.get(spot.id);
      if (marker) marker.setIcon(watchSpotIcon(spot, spot.id === id));
    });
  }

  function focusWatchSpot(id) {
    const spot = WATCH_SPOTS.find(item => item.id === id);
    const marker = spotMarkers.get(id);
    if (!spot || !map || !marker) return;
    setActiveWatchSpot(id);
    map.setView([spot.lat, spot.lon], 16, { animate: true });
    marker.openPopup();
    scrollMap();
  }

  function focusAllWatchSpots() {
    if (!map) return;
    setActiveWatchSpot('');
    map.fitBounds(WATCH_SPOTS.map(spot => [spot.lat, spot.lon]), { padding: [45, 45], maxZoom: 15 });
    scrollMap();
  }

  function setupWatchSpots() {
    installMonitorStyles();
    const section = document.querySelector('[aria-labelledby="where-title"]');
    const cards = section ? Array.from(section.querySelectorAll('.place-card')).slice(0, WATCH_SPOTS.length) : [];
    cards.forEach((card, index) => {
      const spot = WATCH_SPOTS[index];
      card.id = `watch-spot-${spot.id}`;
      card.dataset.watchSpot = spot.id;
      card.classList.add('watch-place-card');
      const heading = card.querySelector('h3');
      if (heading && !heading.parentElement.classList.contains('watch-place-head')) {
        const head = el('div', '', 'watch-place-head');
        heading.parentNode.insertBefore(head, heading);
        head.append(el('span', String(spot.number), 'watch-place-number'), heading);
      }
      if (!card.querySelector('[data-watch-focus]')) {
        const actions = el('div', '', 'watch-place-actions');
        const mapButton = button('Show on monitor', 'map-jump', () => focusWatchSpot(spot.id));
        mapButton.dataset.watchFocus = spot.id;
        actions.append(mapButton);
        card.append(actions);
      }
    });
    if (!map || typeof L === 'undefined') return;
    WATCH_SPOTS.forEach(spot => {
      if (spotMarkers.has(spot.id)) return;
      const marker = L.marker([spot.lat, spot.lon], { icon: watchSpotIcon(spot, false), keyboard: true, title: `${spot.number}. ${spot.name}`, zIndexOffset: 900 })
        .addTo(map).bindTooltip(`${spot.number}. ${spot.name}`, { direction: 'top' }).bindPopup(watchSpotPopup(spot));
      marker.on('click', () => setActiveWatchSpot(spot.id));
      spotMarkers.set(spot.id, marker);
    });
  }

  function updateCameraButtons() {
    document.querySelectorAll('[data-camera-id]').forEach(cameraButton => {
      const active = cameraButton.dataset.cameraId === activeCameraId;
      cameraButton.classList.toggle('is-active', active);
      cameraButton.setAttribute('aria-pressed', String(active));
    });
    CAMERAS.forEach(camera => {
      const marker = cameraMarkers.get(camera.id);
      if (marker) marker.setIcon(cameraIcon(camera, camera.id === activeCameraId));
    });
  }

  function renderCameraPlaceholder(camera) {
    const player = $('cameraPlayer');
    if (!player) return;
    player.replaceChildren();
    const placeholder = el('div', '', 'camera-placeholder');
    placeholder.append(el('span', 'Archive photo · USACE'));
    placeholder.append(button('Play ' + camera.shortName, 'button', () => loadCamera(camera.id)));
    player.append(placeholder);
  }

  function loadCamera(id, fromShip = false) {
    const camera = CAMERAS.find(item => item.id === id);
    const player = $('cameraPlayer');
    if (!camera || !player) return;
    activeCameraId = camera.id;
    updateCameraButtons();
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${camera.youtubeId}?rel=0&autoplay=1&mute=1`;
    frame.title = `${camera.name} live stream`;
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    player.replaceChildren(frame);
    measure('camera_open', id, fromShip);
  }

  function selectCamera(id, load = false, fromShip = false) {
    const camera = CAMERAS.find(item => item.id === id);
    if (!camera) return;
    activeCameraId = camera.id;
    if ($('cameraTitle')) $('cameraTitle').textContent = camera.name;
    if ($('cameraContext')) $('cameraContext').textContent = `${camera.note} Feed operator: ${camera.operator}.`;
    if ($('cameraDirect')) $('cameraDirect').href = camera.directUrl;
    updateCameraButtons();
    if (load) loadCamera(camera.id, fromShip); else renderCameraPlaceholder(camera);
  }

  function focusCamera(id, load = false) {
    const camera = CAMERAS.find(item => item.id === id);
    const marker = cameraMarkers.get(id);
    if (!camera || !map || !marker) return;
    selectCamera(id, load);
    map.setView([camera.lat, camera.lon], 16, { animate: true });
    marker.openPopup();
    scrollMap();
  }

  function focusAllCameras() {
    if (!map) return;
    map.fitBounds(CAMERAS.map(camera => [camera.lat, camera.lon]), { padding: [45, 45], maxZoom: 16 });
    scrollMap();
  }

  function openCameraMonitor(load = false, fromShip = false) {
    selectCamera(activeCameraId, load, fromShip);
    const monitor = $('cameraMonitor');
    if (monitor) monitor.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
  }

  function openCanalCam(fromShip = false) {
    activeCameraId = 'canal';
    openCameraMonitor(true, fromShip);
    $('cameraMonitor')?.focus({ preventScroll: true });
  }

  function setupCameras() {
    document.querySelectorAll('a[href="#cameraMonitor"][data-track-tool="duluth-live-canal-camera"]').forEach(link => {
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        openCanalCam();
      });
    });
    if (map && typeof L !== 'undefined') CAMERAS.forEach(camera => {
      if (cameraMarkers.has(camera.id)) return;
      const marker = L.marker([camera.lat, camera.lon], { icon: cameraIcon(camera, camera.id === activeCameraId), keyboard: true, title: camera.name, zIndexOffset: 1000 })
        .addTo(map).bindTooltip(camera.shortName, { direction: 'top' }).bindPopup(cameraPopup(camera));
      marker.on('click', () => selectCamera(camera.id, false));
      cameraMarkers.set(camera.id, marker);
    });
    document.querySelectorAll('[data-camera-id]').forEach(cameraButton => cameraButton.addEventListener('click', () => selectCamera(cameraButton.dataset.cameraId, true)));
    const locate = $('cameraOnMap');
    if (locate) {
      locate.disabled = !map;
      locate.addEventListener('click', () => focusCamera(activeCameraId, false));
    }
    selectCamera(activeCameraId, false);
  }

  function setupMonitorControls() {
    const next = $('focusNext');
    if (next) { next.disabled = true; next.addEventListener('click', () => currentData?.watchPick && focusVessel(currentData.watchPick.mmsi)); }
    const cameras = $('focusCameras');
    if (cameras) cameras.addEventListener('click', focusAllCameras);
    const spots = $('focusSpots');
    if (spots) spots.addEventListener('click', focusAllWatchSpots);
    const canal = $('resetCanal');
    if (canal) canal.addEventListener('click', () => { if (map) { map.setView(CANAL, 13, { animate: true }); scrollMap(); } });
  }

  function initMap() {
    if (map || typeof L === 'undefined') return;
    installMonitorStyles();
    map = L.map('duluthVesselMap', { scrollWheelZoom: false, fadeAnimation: false }).setView(CANAL, 12);
    // The narrow-map detail pane is a sibling of Leaflet's moving map pane.
    // Its contents stay inside the viewport while the user pans or zooms.
    map.on('dragstart', () => { keepView = true; });
    map.getContainer().addEventListener('pointerdown', () => { keepView = true; });
    map.createPane('duluthVesselDetails', map.getContainer()).classList.add('duluth-vessel-details-pane');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
    vesselLayer = L.layerGroup().addTo(map);
    candidateLayer = L.layerGroup().addTo(map);
    L.circleMarker(CANAL, { radius: 9, color: '#fff', weight: 2, fillColor: '#c35f2d', fillOpacity: 1 }).addTo(map).bindTooltip('Duluth Ship Canal', { direction: 'top' }).bindPopup('<strong>Duluth Ship Canal</strong><br>Canal Park watch zone');
  }

  function vesselPopupOptions() {
    const narrow = map.getSize().x < 600;
    return { className: 'duluth-vessel-popup',
      pane: narrow ? 'duluthVesselDetails' : 'popupPane',
      autoPan: !narrow, maxWidth: 280, minWidth: 100,
      maxHeight: Math.max(100, map.getSize().y - 100),
      autoPanPaddingTopLeft: [45, 14], autoPanPaddingBottomRight: [14, 26] };
  }

  function renderMap(data, failed) {
    initMap();
    if (!map || !vesselLayer || !candidateLayer) {
      document.querySelectorAll('.monitor-controls button, .monitor-summary .map-jump').forEach(item => { item.disabled = true; });
      $('duluthVesselMap').textContent = 'Map could not load. Live vessel details remain available above.';
      return;
    }
    // Close detail panes before replacing their source markers. Do not leave
    // fading, outdated AIS detail panels on screen during recovery.
    map.closePopup();
    vesselLayer.clearLayers();
    candidateLayer.clearLayers();
    markers.clear();

    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const candidateIds = new Set(candidates.map(c => String(c.mmsi)));
    const selectedId = data.watchPick ? String(data.watchPick.mmsi) : null;

    (data.mapVessels || []).forEach(v => {
      if (candidateIds.has(String(v.mmsi))) return;
      const state = failed ? 'local' : localShipState(v);
      const marker = L.marker([v.lat, v.lon], { icon: shipIcon(v, state), keyboard: true, title: v.name || `Vessel ${v.mmsi}`, zIndexOffset: 520 })
        .addTo(vesselLayer).bindTooltip(v.name || `Vessel ${v.mmsi}`, { direction: 'top' }).bindPopup(vesselPopup(v, failed), vesselPopupOptions());
      markers.set(String(v.mmsi), marker);
    });

    candidates.forEach(c => {
      if (!Number.isFinite(Number(c.lat)) || !Number.isFinite(Number(c.lon))) return;
      const selected = String(c.mmsi) === selectedId;
      const marker = L.marker([c.lat, c.lon], { icon: shipIcon(c, selected ? 'selected' : 'candidate'), keyboard: true, title: selected ? `Next watch: ${c.name}` : `Anticipated: ${c.name}`, zIndexOffset: selected ? 1200 : 760 })
        .addTo(candidateLayer).bindTooltip(selected ? `NEXT WATCH · ${c.name}` : c.name, { direction: 'top' }).bindPopup(candidatePopup(c, selected), vesselPopupOptions());
      markers.set(String(c.mmsi), marker);
    });

    if (!keepView && data.watchPick && Number.isFinite(Number(data.watchPick.lat)) && Number.isFinite(Number(data.watchPick.lon))) {
      map.fitBounds([CANAL, [data.watchPick.lat, data.watchPick.lon]], { padding: [55, 55], maxZoom: 11 });
    } else if (!keepView) {
      const local = (data.mapVessels || []).map(v => [v.lat, v.lon]);
      const points = [CANAL, ...WATCH_SPOTS.map(spot => [spot.lat, spot.lon]), ...CAMERAS.map(camera => [camera.lat, camera.lon]), ...local];
      if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 12 });
    }

    const caption = document.querySelector('.map-caption');
    if (caption) caption.textContent = (failed ? 'Last-known positions only, not current movement or passage predictions. ' : '') + 'Ship shapes show reported AIS vessel types; size follows reported length bands, not map scale. Color shows watch status. Select a vessel for its details and report age. A question mark means the type symbol could not load.';
  }

  function focusVessel(mmsi) {
    const marker = markers.get(String(mmsi));
    if (!marker || !map) {
      $('mapStatus').textContent = 'That vessel has no current mappable AIS position.';
      scrollMap();
      return;
    }
    measure('map_focus', 'ship', true);
    const latlng = marker.getLatLng();
    map.stop();
    map.invalidateSize({ pan: false, animate: false });
    map.fitBounds([CANAL, [latlng.lat, latlng.lng]], { padding: [55, 55], maxZoom: 11, animate: false });
    marker.openPopup();
    scrollMap();
  }

  function renderSource(data, failed) {
    const count = Array.isArray(data.mapVessels) ? data.mapVessels.length : 0;
    const candidates = Array.isArray(data.candidates) ? data.candidates.length : 0;
    $('mapStatus').textContent = failed
      ? `Refresh unavailable. Last successful AIS picture retained · ${count} last-known position${count === 1 ? '' : 's'} · passage estimates withheld · 2 cameras · 3 viewing spots.`
      : `${count} nearby AIS report${count === 1 ? '' : 's'} · ${candidates} supported passage candidate${candidates === 1 ? '' : 's'} · 2 cameras · 3 viewing spots · checked ${time(data.checkedAt)} CT`;
    $('liveDot').className = `live-dot${failed ? ' offline' : ' on'}`;
    const credits = (data.attribution || []).map(a => a.credit).filter(Boolean);
    $('sourceCredits').textContent = credits.length ? `AIS credits: ${credits.join(' · ')}` : 'AIS source credits unavailable for this refresh.';
    $('harborDay').textContent = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'short', month: 'short', day: 'numeric' }).format(Date.now()) + ' · Duluth';
    $('updated').textContent = failed ? 'AIS update unavailable' : `AIS checked ${time(data.checkedAt)} CT`;
  }

  function renderChanges() {
    if(!changes)return;
    let note=$('duluthWatchChanges');
    if(!note){note=el('p','','duluth-watch-changes');note.id='duluthWatchChanges';note.setAttribute('role','status');note.setAttribute('aria-live','polite');note.hidden=true;$('watchPick').append(note);}
    const item=changes.summary(changeState,Date.now(),currentData?.watchPick);
    const text=item?(item.kind==='recovered'?dayTime(item.to)+' CT: ':'Since '+dayTime(item.from)+' CT: ')+item.text:'';
    if(note.textContent!==text)note.textContent=text;
    note.hidden=!item;
    clearTimeout(changeTimer);
    if(item){
      const dates=[item.to+15*60000+1,changeState.last.checked+15*60000+1];
      for(const s of Object.values(changeState.last.ships))dates.push(s.seen+15*60000+1,s.end);
      const future=dates.filter(t=>t>Date.now());
      if(future.length)changeTimer=setTimeout(renderChanges,Math.max(1,Math.min(...future)-Date.now()));
    }
  }
  function fresh(value, minutes) {
    const elapsed = Date.now() - Date.parse(value);
    return elapsed >= 0 && elapsed <= minutes * 60000;
  }

  let expiry;
  function render(data, failed) {
    const active = document.activeElement || document.body;
    const focusParent = active.closest('#anticipatedShips, #watchPick');
    const focusId = active.closest('[data-ship]')?.dataset.ship;
    const focusGroup = active.closest('[data-ship]') || focusParent;
    const focusIndex = focusGroup ? [...focusGroup.querySelectorAll('summary,button,input,select')].indexOf(active) : -1;
    const now = Date.now();
    failed = failed || !fresh(data.checkedAt, 15);
    unavailable = failed;
    clearTimeout(expiry);
    if (!failed) {
      const candidates = data.candidates.filter(c => c && fresh(c.seen, 15)
        && Date.parse(c.seen) <= Date.parse(data.checkedAt) && ['arrival', 'departure'].includes(c.direction) && Date.parse(c.window?.midpoint) > now
        && Date.parse(c.window.start) <= Date.parse(c.window.midpoint) && Date.parse(c.window.end) >= Date.parse(c.window.midpoint))
        .sort((a,b) => Date.parse(a.window.midpoint) - Date.parse(b.window.midpoint));
      const watchPick = candidates.find(c => c.mmsi === data.watchPick?.mmsi) || candidates[0] || null;
      data = { ...data, watchPick, candidates, mapVessels: data.mapVessels.filter(v => fresh(v.seen, 30)) };
    }

    // A single display snapshot prevents retained candidates leaking into map, card or controls.
    if (failed) {
      data = { ...data, watchPick: null, candidates: [], mapVessels: (data.mapVessels || []).filter(v => {
        const seen = Date.parse(v.seen);
        return Number.isFinite(seen) && seen <= now && now - seen <= 30 * 60 * 1000;
      }) };
    }
    // Expire a fix even if a network request is still pending.
    const deadlines = data.mapVessels.map(v => Date.parse(v.seen) + 30 * 60000 + 1);
    if (!failed) {
      deadlines.push(Date.parse(data.checkedAt) + 15 * 60000 + 1);
      for (const c of data.candidates) deadlines.push(Date.parse(c.seen) + 15 * 60000 + 1, Date.parse(c.window.midpoint));
    }
    if (deadlines.length) expiry = setTimeout(() => render(data, failed), Math.max(1, Math.min(...deadlines) - now));
    if(changes)changeState=changes.step(changeState,data,failed,Date.now());
    currentData = data;
    renderPick(data, failed);
    renderMonitorSummary(data, failed);
    renderMap(data, failed);
    renderCandidates(data, failed);
    renderSource(data, failed);
    if (!failed && !viewed) {
      measure('watch_view', data.watchPick ? 'window' : 'quiet');
      viewed = true;
    }
    if (focusIndex >= 0 && focusParent.isConnected) {
      const parent = focusId ? [...document.querySelectorAll('[data-ship]')].find(row => row.dataset.ship === focusId) : focusParent;
      parent?.querySelectorAll('summary,button,input,select')[focusIndex]?.focus({ preventScroll:true });
    }
    renderChanges();
    window.setTimeout(() => { if (map) map.invalidateSize({ pan: false, animate: false }); }, 80);
  }

  async function load() {
    if (busy) return;
    busy = true;
    $('refreshVessels').disabled = true;
    try {
      const response = await fetch(API, { signal: AbortSignal.timeout(14000) });
      const data = await response.json();
      if (!response.ok || !data.ok || !Array.isArray(data.candidates) || !Array.isArray(data.mapVessels) || !fresh(data.checkedAt, 15)) throw new Error(data?.error || 'Live vessel feed unavailable');
      render(data, false);
      previous = data;
    } catch (_) {
      measure('feed_error', previous ? 'refresh' : 'initial');
      if (previous) render(previous, true);
      else {
        if(changes)changeState=changes.step(changeState,null,true,Date.now());
        renderChanges();
        $('watchPick').className = 'watch-card quiet';
        $('watchPick').replaceChildren(
          el('div', 'LIVE DATA TEMPORARILY UNAVAILABLE', 'watch-kicker'),
          el('h2', 'Live ship reports are unavailable.'),
          el('p', 'AIS is unavailable right now, so we cannot recommend a current arrival window. That does not mean no ships are moving.'),
          el('p', 'Check Harbor Lookout for expected arrivals or open the camera and shore-view sections to see the bridge and canal.', 'watch-note')
        );
        $('anticipatedShips').replaceChildren(el('div', 'A reliable watch list needs fresh AIS. Check the published harbor forecast while ship reports are unavailable.', 'empty-state'));
        renderMonitorSummary({ watchPick: null }, true);
        $('mapStatus').textContent = 'Fresh AIS is unavailable. You can still explore two camera locations and three shore-view spots. This is not a zero-traffic report.';
        $('liveDot').className = 'live-dot offline';
        $('updated').textContent = 'AIS unavailable';
        $('board-status').textContent = 'Ship reports unavailable.';
        document.querySelectorAll('[data-show]').forEach(b => { b.disabled = true; });
      }
    } finally {
      busy = false;
      $('refreshVessels').disabled = false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (currentData) render(currentData, unavailable);
      load();
    }
  });
  $('refreshVessels').addEventListener('click', load);
  initMap();
  setupWatchSpots();
  setupCameras();
  setupMonitorControls();
  load();
  setInterval(() => { if (!document.hidden) load(); }, 60000);
})();
