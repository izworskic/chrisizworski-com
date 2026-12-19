(function () {
  'use strict';
  const container = document.getElementById('sooVesselMap');
  const status = document.getElementById('vesselMapStatus');
  const dot = document.getElementById('vesselMapDot');
  const refresh = document.getElementById('vesselMapRefresh');
  const list = document.getElementById('sooVesselList');
  const credits = document.getElementById('sooAisCredits');
  const card = document.getElementById('soo-next-ship');
  const cardKicker = document.getElementById('sooNextKicker');
  const cardHeading = document.getElementById('soo-next-ship-heading');
  const cardBody = document.getElementById('sooNextBody');
  const cardNow = document.getElementById('sooNextNow');
  let map, layer, focusLayer, detailPopup, fitted = false, busy = false, mapStarted = false, polling = false, previous, previousFailed = false;
  let selectedMarker = null, nearExpiryTimer = null;
  const nearMotion = window.SooNearLockMotion;
  const visibleMarkers = new Map();
  // Shared local SVG silhouettes, also used by the Seaway map.
  const Icons = window.SeawayVesselIcons;
  const TZ = 'America/Detroit';
  const title = v => v.name || 'Vessel ' + v.mmsi;
  const age = v => Math.max(0, Math.round((Date.now() - Date.parse(v.seen)) / 60000));
  function text(tag, content, cls) { const el = document.createElement(tag); el.textContent = content; if (cls) el.className = cls; return el; }
  const clock = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
  const clockZone = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ, timeZoneName: 'short' });
  function feet(m) { return Number.isFinite(m) ? Math.round(m * 3.28084).toLocaleString('en-US') + ' ft' : null; }
  function sizeTag(v) {
    const L = v.lengthMeters;
    if (Number.isFinite(L) && L >= 298) return '1,000-footer';
    if (Number.isFinite(L) && L >= 190) return 'laker ' + feet(L);
    if (Number.isFinite(L) && L >= 90) return feet(L);
    return null;
  }
  function details(v) {
    return (v.speedKnots === null ? 'Speed unavailable' : (v.speedKnots * 1.15078).toFixed(1) + ' mph (' + v.speedKnots.toFixed(1) + ' kn)') +
      ' · reported ' + age(v) + ' min ago · ' + v.source;
  }
  function radius(v) {
    const L = v.lengthMeters;
    if (Number.isFinite(L)) return L >= 298 ? 11 : L >= 190 ? 9 : L >= 90 ? 7 : 5;
    return v.shipType >= 70 && v.shipType < 90 ? 9 : 6;
  }
  function typeLabel(v) {
    if (!Icons) return 'Type unknown';
    const kind = Icons.classify(v);
    return Icons.KINDS.find(item => item.kind === kind)?.label || 'Type unknown';
  }
  function shipIcon(v, selected = false) {
    if (!Icons) return null;
    const shape = Icons.icon(v, { zoom: map ? map.getZoom() : 13, selected });
    const [w, h] = shape.size;
    return L.divIcon({
      className: shape.className + ' soo-ais-symbol',
      html: shape.html, iconSize: shape.size,
      iconAnchor: [w / 2, h / 2], popupAnchor: [0, -h / 2]
    });
  }
  function labelShipMarker(marker, v) {
    const el = marker.getElement();
    if (!el) return;
    el.setAttribute('aria-label', title(v) + ' · ' + typeLabel(v));
    marker.sooLabel = title(v) + ' · ' + typeLabel(v);
  }
  function addShipMarker(v, into, selected = false) {
    const icon = shipIcon(v, selected);
    // If the optional symbol module fails, the map still retains clickable AIS observations.
    if (icon) {
      const marker = L.marker([v.lat, v.lon], { icon, keyboard: true }).addTo(into);
      // A single detail popup on click; an aria-label replaces the extra hover card.
      labelShipMarker(marker, v);
      return marker;
    }
    return L.circleMarker([v.lat, v.lon], {
      radius: radius(v), color: '#fff', weight: 2,
      fillColor: v.speedKnots === null ? '#64748b' : v.speedKnots > 0.5 ? '#146c86' : '#a6651e',
      fillOpacity: 0.95
    }).addTo(into);
  }
  // One Leaflet popup object is shared by every vessel, so selection cannot stack cards.
  function openShipPopup(marker) {
    if (!map || !marker.sooContent) return;
    if (!detailPopup) detailPopup = L.popup({ autoClose: true, closeOnClick: true, maxWidth: 240, autoPanPaddingTopLeft: L.point(50, 12), autoPanPaddingBottomRight: L.point(10, 12) });
    const anchor = marker.options.icon?.options?.popupAnchor || [0, -8];
    detailPopup.options.offset = L.point(anchor[0], anchor[1]);
    detailPopup.setLatLng(marker.getLatLng()).setContent(marker.sooContent).openOn(map);
  }
  // Moored boats at the same dock draw on top of each other, so a tap there could only ever
  // reach the top symbol. When symbols overlap the tapped one, offer every vessel at that spot
  // in the same single popup. A keyboard user has already focused one marker: open it directly.
  function crowdAt(marker) {
    const el = marker.getElement && marker.getElement();
    if (!layer || !el) return [marker];
    const a = el.getBoundingClientRect();
    const crowd = [];
    layer.eachLayer(other => {
      const o = other.sooContent && other.getElement && other.getElement();
      if (!o) return;
      const b = o.getBoundingClientRect();
      const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlapW > 0 && overlapH > 0) crowd.push(other);
    });
    return crowd.length ? crowd : [marker];
  }
  function openCrowdChooser(marker, crowd) {
    if (!detailPopup) detailPopup = L.popup({ autoClose: true, closeOnClick: true, maxWidth: 240, autoPanPaddingTopLeft: L.point(50, 12), autoPanPaddingBottomRight: L.point(10, 12) });
    const box = document.createElement('div');
    box.className = 'soo-ais-crowd';
    box.append(text('p', crowd.length + ' vessels are reported at this spot. Choose one:', 'soo-ais-crowd-lead'));
    const ul = document.createElement('ul');
    crowd.forEach(m => {
      const li = document.createElement('li');
      const b = text('button', m.sooLabel || 'Vessel'); b.type = 'button';
      b.addEventListener('click', () => openShipPopup(m));
      li.append(b); ul.append(li);
    });
    box.append(ul);
    const anchor = marker.options.icon?.options?.popupAnchor || [0, -8];
    detailPopup.options.offset = L.point(anchor[0], anchor[1]);
    detailPopup.setLatLng(marker.getLatLng()).setContent(box).openOn(map);
    const first = box.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  function attachShipPopup(marker, content) {
    marker.sooContent = content;
    marker.on('click', e => {
      const viaKeyboard = /^key/.test(e?.originalEvent?.type || '');
      const crowd = viaKeyboard ? [marker] : crowdAt(marker);
      if (crowd.length > 1) openCrowdChooser(marker, crowd);
      else openShipPopup(marker);
    });
    // Leaflet 1.9 only opens popups bound with bindPopup on Enter. This shared popup is opened
    // by hand, so a focused marker (role="button") needs Enter and Space wired explicitly.
    marker.on('keydown', e => {
      const k = e?.originalEvent?.key;
      if (k !== 'Enter' && k !== ' ') return;
      e.originalEvent.preventDefault();
      openShipPopup(marker);
    });
  }
  function renderLegend() {
    const target = document.getElementById('sooVesselLegend');
    if (!target || !Icons) return;
    target.replaceChildren();
    for (const kind of Icons.KINDS) {
      const item = text('span', '', 'soo-vessel-legend-item type-' + kind.kind);
      const glyph = text('span', '', 'soo-vessel-legend-glyph');
      glyph.setAttribute('aria-hidden', 'true');
      glyph.innerHTML = Icons.svg(kind.kind); // Authored, static SVG paths, never provider markup.
      item.append(glyph, text('span', kind.label));
      target.append(item);
    }
  }
  const directionText = d => d === 'upbound' ? 'Upbound from Lake Huron, heading up to Lake Superior' : d === 'downbound' ? 'Downbound from Lake Superior, heading to the lower lakes' : 'Direction not reported';
  // USACE maintains the boat-schedule hotline only while the Visitor Center is open, May 1 to October 31.
  const hotlineSeason = () => { const m = Number(new Date().toLocaleString('en-US', { month: 'numeric', timeZone: TZ })); return m >= 5 && m <= 10; };
  const checkElsewhere = () => hotlineSeason() ? 'Call the hotline at 906-202-1333, or see the other ways to check further down this page.' : 'See the other ways to check further down this page; the USACE boat hotline runs only May 1 to October 31.';
  const chamberWhere = chamber => chamber === 'poe' ? 'The Poe is the second chamber out from the viewing platform.' : 'The MacArthur is the chamber right below the viewing platform.';

  // ---- next-ship card ----
  function renderCard(data, failed) {
    if (!card) return;
    const n = data && data.nextShip;
    delete card.dataset.direction;
    const now = Date.now();
    const core = window.SooLockWatchCore;
    cardBody.replaceChildren();
    if (cardNow) { cardNow.hidden = true; cardNow.replaceChildren(); }
    if (failed) {
      cardKicker.textContent = 'Next ship at the locks';
      cardHeading.textContent = 'Live ship reports are unavailable right now';
      cardBody.append(text('p', data ? 'The last refresh failed. Earlier arrival estimates and chamber observations are not current. Check the last-known positions on the map, then refresh before planning your visit.' : 'The feed did not return usable reports. This does not mean the river is empty.')); 
      cardBody.append(text('p', checkElsewhere()));
      const links = text('div', '', 'next-ship-actions');
      const sources = text('a', 'Schedule sources'); sources.href = '#soo-schedule-answer';
      const camera = text('a', 'Check the camera'); camera.href = '#st-marys-soo-camera-heading';
      links.append(sources, camera);
      cardBody.append(links);
      return;
    }
    // Position reports remain useful during maintenance. An approaching vessel
    // alone is not evidence that the Corps has opened a lock for passage.
    const calendar = window.SooSeason;
    const season = calendar?.navigationSeason(Date.now());
    if (!season || !season.open) {
      cardKicker.textContent = 'Ship watching at the Soo';
      const observed = n?.ok && n.inLock?.find(ship => {
        const elapsed = Date.now() - Date.parse(ship.seen);
        return elapsed >= 0 && elapsed <= 15 * 60000;
      });
      cardHeading.textContent = observed
        ? title(observed) + ' last reported in the ' + observed.chamberName
        : season ? 'Winter maintenance season' : 'Check the shipping dates';
      cardBody.append(text('p', season
        ? 'The usual reopening date is March 25, ' + season.winterYear + '. A nearby ship may be waiting. Check the Corps notices before heading out to see a passage.'
        : 'The calendar is unavailable. Check the Corps notices before planning a visit around a ship.'));
      const links = text('div', '', 'next-ship-actions');
      const notices = text('a', 'Dates and Corps notices'); notices.href = '#liveStrip';
      notices.addEventListener('click', calendar?.expand || (() => { document.getElementById('liveStrip').open = true; }));
      const mapLink = text('a', 'See river reports'); mapLink.href = '#live-vessel-activity';
      links.append(notices, mapLink); cardBody.append(links);
      return;
    }
    if (!n || !n.ok) {
      cardKicker.textContent = 'Next ship at the locks';
      cardHeading.textContent = 'The next-ship estimate is unavailable right now';
      cardBody.append(text('p', 'The live vessel map below still shows ships near the locks.'));
      return;
    }
    // Recheck the same fix and window limits used by Lock Watch on resumed tabs.
    const fresh = ship => !core || core.freshReport(ship, now);
    const eligible = ship => fresh(ship) && (!core || core.validWindow(ship.window, now));
    const inLock = (n.inLock || []).filter(fresh);
    const pick = n.pick && eligible(n.pick) ? n.pick : null;
    const lead = pick || inLock[0];
    if (lead && ['upbound','downbound'].includes(lead.direction)) card.dataset.direction = lead.direction;
    const nearby = nearMotion?.visitorState(data, failed, Date.now());
    if (inLock.length) {
      const s = inLock[0];
      if (pick && cardNow) {
        cardNow.append(text('strong', s.chamberName + ' · ' + age(s) + ' min ago'), document.createTextNode(title(s) + (s.direction ? ' · ' + s.direction : '')));
        cardNow.hidden = false;
      } else {
        cardKicker.textContent = 'Last reported in the locks';
        cardHeading.textContent = title(s);
        cardBody.append(tags([s.sizeLabel, s.lengthFeet ? s.lengthFeet.toLocaleString('en-US') + ' ft' : null, s.chamberName]));
        cardBody.append(text('p', directionText(s.direction) + '. ' + chamberWhere(s.chamber) + ' Reported ' + age(s) + ' min ago.'));
        cardBody.append(actions(s));
        if (nearby) appendNearMotion(nearby, false);
        else cardBody.append(text('p', 'No other freighter is clearly heading for the locks in reports under 30 minutes old.', 'next-ship-also'));
        return;
      }
    }
    if (!pick) {
      if (nearby) {
        cardKicker.textContent = 'Vessel observation near the locks';
        cardHeading.textContent = nearby.headline;
        appendNearMotion(nearby, true);
        return;
      }
      cardKicker.textContent = 'Next ship at the locks';
      if (n.pick || n.inLock?.length) {
        cardHeading.textContent = 'No current arrival estimate';
        cardBody.append(text('p', 'The earlier report or its arrival window has expired. Check the map and schedule sources for a newer report.'));
        return;
      }
      cardHeading.textContent = 'No ship is clearly heading for the locks right now';
      cardBody.append(text('p', 'Nothing in reports under 30 minutes old shows a freighter moving toward the locks. That does not mean none is coming: ships wait at docks and anchorages, and AIS coverage has gaps. ' + checkElsewhere()));
      return;
    }
    cardKicker.textContent = 'Next ship heading for the locks';
    cardHeading.textContent = title(pick);
    cardBody.append(tags([pick.sizeLabel, pick.lengthFeet ? pick.lengthFeet.toLocaleString('en-US') + ' ft' : null]));
    const win = document.createElement('div'); win.className = 'next-ship-window';
    const date = iso => new Date(iso).toLocaleDateString('en-US', {timeZone:TZ, weekday:'short', month:'short', day:'numeric'});
    const withDay = (iso, format) => (date(iso) === date(now) ? '' : date(iso) + ' ') + format(iso);
    win.append(text('span', 'Estimated arrival at the locks'), text('strong', withDay(pick.window.start,clock) + '–' + withDay(pick.window.end,clockZone)),
      text('small', pick.channelMilesToLocks + ' river miles away at ' + (pick.speedKnots * 1.15078).toFixed(1) + ' mph, reported ' + age(pick) + ' min ago'));
    cardBody.append(win);
    const chamberHint = pick.lockCertain
      ? 'This ship needs the Poe, the second chamber out.'
      : 'The MacArthur is closest, the Poe is one farther out. The lockmaster assigns the chamber.';
    const cue = pick.direction === 'upbound' ? 'Upbound · Look to your right.' :
      pick.direction === 'downbound' ? 'Downbound · Look to your left.' : '';
    const where = text('p', '', 'soo-approach');
    if (cue) {
      where.append(text('strong', cue + ' '));
      where.append(document.createTextNode('Face the locks from the U.S. platform. '));
    } else where.append(document.createTextNode('Direction not reported. '));
    where.append(document.createTextNode(chamberHint));
    cardBody.append(where);
    cardBody.append(actions(pick));
    const others = (n.candidates || []).filter(c => c.id !== pick.id && eligible(c));
    if (others.length) {
      const more = text('details', '', 'soo-more');
      more.append(text('summary', 'Also approaching · ' + others.length + (others.length === 1 ? ' ship' : ' ships')));
      for (const c of others) {
        const link = planLink(c, title(c) + ' · ' + (c.direction || 'direction unknown') + ' · ' +
          withDay(c.window.start,clock) + '–' + withDay(c.window.end,clockZone));
        link.href = '#lw-ship';
        more.append(link);
      }
      more.open = moreOpen;
      more.addEventListener('toggle', () => { if (more.isConnected) moreOpen = more.open; });
      cardBody.append(more);
    }
    cardBody.append(text('p', 'Ships can slow or stop. Check the map before leaving. AIS estimates only. Not for navigation.', 'next-ship-note'));
    if (nearby) appendNearMotion(nearby, false);
  }
  function appendNearMotion(nearby, primary) {
    const box = document.createElement('div'); box.className = 'next-ship-near-motion';
    if (!primary) box.append(text('strong', nearby.headline));
    box.append(text('p', nearby.detail));
    if (nearby.additional) box.append(text('p', nearby.additional + ' other nearby low-speed vessel report' + (nearby.additional === 1 ? '' : 's') + ' on the map.'));
    const acts = document.createElement('div'); acts.className = 'next-ship-actions';
    const button = text('button', nearby.action); button.type = 'button';
    button.addEventListener('click', () => {
      const fresh = nearMotion?.freshNearLock(previous, previousFailed, Date.now()).find(v => v.id === nearby.ship.id);
      if (fresh) focusShip(fresh);
      else refreshNearMotion();
    });
    acts.append(button); box.append(acts); cardBody.append(box);
  }
  function tags(items) {
    const ul = document.createElement('ul'); ul.className = 'next-ship-tags';
    items.filter(Boolean).forEach(t => { const li = text('li', t); if (t === '1,000-footer' || t === 'ocean-going saltie' || t === 'cruise ship') li.className = 'big'; ul.append(li); });
    return ul;
  }
  let moreOpen = false;
  function planLink(ship, label) {
    const link = text('a', label);
    link.href = '#soo-lock-watch';
    link.dataset.sooPlan = '';
    link.addEventListener('click', e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      document.dispatchEvent(new CustomEvent('soo:plan-ship', {detail:{id:String(ship.id || ship.mmsi),name:title(ship)}}));
    });
    return link;
  }
  function actions(ship) {
    const box = text('div', '', 'next-ship-actions');
    const show = text('button', 'Find on map'); show.type = 'button';
    show.addEventListener('click', () => focusShip(ship));
    const plan = planLink(ship, 'Plan for this ship');
    box.append(plan, show);
    if (ship.name && !/^Vessel \d+$/i.test(ship.name)) {
      const save = text('button', 'Watch this ship', 'soo-save');
      save.type = 'button';
      save.dataset.watchName = ship.name;
      save.hidden = true;
      box.append(save);
    }
    if (hotlineSeason()) {
      const hotline = text('a', 'Boat hotline 906-202-1333');
      hotline.href = 'tel:+19062021333';
      box.append(hotline);
    }
    const note = text('span', '', 'soo-save-note');
    note.setAttribute('role', 'status');
    box.append(note);
    return box;
  }
  function focusShip(ship) {
    startMap();
    container.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    if (!map || !Number.isFinite(ship.lat) || !Number.isFinite(ship.lon)) return;
    if (selectedMarker?.getElement()) selectedMarker.getElement()?.classList.remove('is-selected');
    focusLayer.clearLayers();
    const mmsi = String(ship.mmsi || ship.id || '');
    const present = visibleMarkers.get(mmsi);
    const observed = previous?.vessels?.find(v => String(v.mmsi) === mmsi);
    const m = present?.marker || addShipMarker(observed || ship, focusLayer, true);
    selectedMarker = m;
    m.getElement()?.classList.add('is-selected');
    if (!present) attachShipPopup(m, text('strong', title(ship)));
    const zoom = Number(ship.channelMilesToLocks) > 8 ? 11 : 14;
    map.setView([ship.lat, ship.lon], zoom);
    // Re-centre once smooth scrolling settles.
    setTimeout(() => { map.invalidateSize(); map.setView([ship.lat, ship.lon], zoom, { animate: false }); openShipPopup(m); }, 600);
  }

  // ---- map and list ----
  function render(data, failed) {
    const vessels = data.vessels.filter(v => Number.isFinite(Date.parse(v.seen)) && Date.now() >= Date.parse(v.seen) && Date.now() - Date.parse(v.seen) <= 1800000);
    const inLock = new Map((failed ? [] : ((data.nextShip && data.nextShip.inLock) || []))
      .filter(s => !window.SooLockWatchCore || window.SooLockWatchCore.freshReport(s, Date.now())).map(s => [s.mmsi, s]));
    list.replaceChildren();
    if (detailPopup && map?.hasLayer(detailPopup)) map.removeLayer(detailPopup);
    if (layer) layer.clearLayers();
    if (focusLayer) focusLayer.clearLayers();
    visibleMarkers.clear();
    selectedMarker = null;
    const points = [];
    vessels.forEach(v => {
      const content = document.createElement('div'); content.append(text('strong', title(v)));
      const size = sizeTag(v);
      content.append(text('p', 'Reported AIS type: ' + typeLabel(v)));
      if (size) content.append(text('p', size));
      else if (Number.isFinite(v.lengthMeters)) content.append(text('p', 'Reported length: ' + feet(v.lengthMeters)));
      if (inLock.has(v.mmsi)) content.append(text('p', 'In the ' + inLock.get(v.mmsi).chamberName + ' now'));
      content.append(text('p', details(v)), text('p', 'MMSI ' + v.mmsi));
      if (v.course !== null) content.append(text('p', 'Course ' + Math.round(v.course) + '°'));
      if (v.destination) content.append(text('p', 'Reported destination: ' + v.destination));
      let marker;
      if (map) {
        marker = addShipMarker(v, layer);
        attachShipPopup(marker, content);
        visibleMarkers.set(String(v.mmsi), { marker, v });
        points.push([v.lat, v.lon]);
      }
      const item = document.createElement('li');
      if (marker) {
        const button = text('button', title(v)); button.type = 'button'; button.addEventListener('click', () => { map.setView([v.lat, v.lon], 15, { animate: false }); openShipPopup(marker); container.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }); item.append(button);
      } else item.append(text('strong', title(v)));
      const extra = [typeLabel(v), inLock.has(v.mmsi) ? 'in the ' + inLock.get(v.mmsi).chamberName + ' now' : null, size || feet(v.lengthMeters)].filter(Boolean).join(' · ');
      item.append(text('span', (extra ? extra + ' · ' : '') + details(v))); list.append(item);
    });
    if (!vessels.length) list.append(text('li', failed ? 'No last-known positions remain within 30 minutes. Live reports are unavailable; this is not a zero-traffic report.' : 'No reports less than 30 minutes old were returned for this area. This does not mean there are no ships.'));
    if (map && points.length && !fitted) { map.fitBounds(points, { padding: [30, 30], maxZoom: 13 }); fitted = true; }
    const count = vessels.length + (failed ? ' last-known vessel report' : ' recent vessel report') + (vessels.length === 1 ? '' : 's');
    status.textContent = failed ? 'Refresh unavailable. ' + count + ' retained from the earlier check; see report ages below.' :
      count + ' near the Soo · checked ' + new Date(data.checkedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ, timeZoneName: 'short' }) + (map || !mapStarted ? '' : ' · map unavailable; vessel list below');
    dot.className = 'vessel-map-status-dot' + (failed ? ' offline' : vessels.length ? ' live' : '');
    credits.textContent = 'Source credits: ' + data.attribution.map(a => a.credit).join(' · ');
    renderCard(data, failed);
    share(data, failed);
    scheduleNearExpiry(data, failed);
  }
  function scheduleNearExpiry(data, failed) {
    clearTimeout(nearExpiryTimer); nearExpiryTimer = null;
    const expiry = nearMotion?.nextExpiry(data, failed, Date.now());
    if (Number.isFinite(expiry)) nearExpiryTimer = setTimeout(refreshNearMotion, Math.max(1, expiry - Date.now()));
  }
  function refreshNearMotion() {
    if (!previous || !previous.nextShip?.nearLockMotion?.length) return;
    renderCard(previous, previousFailed);
    share(previous, previousFailed);
    scheduleNearExpiry(previous, previousFailed);
  }
  // Hand each check to the Lock Watch planner (public/assets/soo-lock-watch.js).
  function share(data, failed) {
    window.SooAis.last = { data, failed };
    try { document.dispatchEvent(new CustomEvent('soo-ais:data', { detail: window.SooAis.last })); } catch (_) { /* planner optional */ }
  }
  async function load() {
    if (busy) return;
    busy = true; refresh.disabled = true;
    try {
      const r = await fetch('/api/soo-ais', { signal: AbortSignal.timeout(15000) }); const data = await r.json();
      if (!r.ok || !data.ok || !Array.isArray(data.vessels)) throw new Error('AIS unavailable');
      previous = data; previousFailed = false; render(data, false);
    } catch (_) {
      previousFailed = true;
      if (previous) render(previous, true);
      else {
        status.textContent = 'Vessel reports are temporarily unavailable. Try again, or see the other ways to check above the map.'; dot.className = 'vessel-map-status-dot offline';
        list.replaceChildren(text('li', 'The feed did not return usable data. This is not a zero-traffic report.'));
        renderCard(null, true);
        share(null, true);
      }
    } finally { busy = false; refresh.disabled = false; }
  }
  function startPolling() {
    if (polling) return; polling = true;
    load(); setInterval(() => { if (!document.hidden) load(); }, 60000);
  }
  // The map is built only when it nears the viewport; the card needs data at once.
  function startMap() {
    if (mapStarted) return; mapStarted = true;
    if (typeof L !== 'undefined') {
      map = L.map(container, { scrollWheelZoom: false }).setView([46.5036,-84.36], 13);
      const tileNote = document.getElementById('soo-map-message');
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      if (tileNote) {
        const unavailable = () => {
          tileNote.textContent = 'Map detail may be missing. Check the vessel names and reports below.';
          tileNote.hidden = false;
        };
        tiles.on('tileerror', unavailable);
        tiles.on('load', () => {
          const images = [...tiles.getContainer().querySelectorAll('img')];
          if (images.length && images.every(image => image.naturalWidth > 0)) tileNote.hidden = true;
        });
      }
      layer = L.layerGroup().addTo(map);
      focusLayer = L.layerGroup().addTo(map);
      map.on('zoomend', () => {
        for (const { marker, v } of visibleMarkers.values()) {
          const updated = shipIcon(v, marker === selectedMarker);
          if (updated && marker.setIcon) {
            marker.setIcon(updated);
            labelShipMarker(marker, v);
          }
        }
      });
    } else container.textContent = 'Map could not load. Recent vessel reports remain available in the list below.';
    if (previous) render(previous, previousFailed);
  }
  // Reconcile the card with the planner as the season changes, including a
  // restored tab. Never revive an old candidate when shipping resumes.
  window.SooAis = { focusShip, last: null, recheckCard() {
    if (previous) {
      renderCard(previous, previousFailed);
      document.dispatchEvent(new Event('soo:watch-buttons'));
    }
  }, seasonChanged() {
    if (!previous) return;
    const age = Date.now() - Date.parse(previous.checkedAt);
    renderCard(previous, previousFailed || !(age >= 0 && age < 15 * 60000));
  } };
  refresh.addEventListener('click', () => { startMap(); load(); });
  renderLegend();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshNearMotion(); });
  startPolling();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { observer.disconnect(); startMap(); } }, { rootMargin: '300px' });
    observer.observe(container);
  } else startMap();
})();
