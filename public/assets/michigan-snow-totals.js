(function () {
  'use strict';
  var C = window.SnowCore;
  if (!C) return;
  var PAGE = 'https://chrisizworski.com/michigan-snow-totals/';
  var TABLE_STEP = 40;
  var params = C.parseParams(location.search);
  // "My town" is a per-visitor convenience: it lives only in this browser and
  // the page works the same when storage is blocked.
  var SAVED_KEY = 'michigan-snow-totals:town';
  function savedTown() { try { return localStorage.getItem(SAVED_KEY) || ''; } catch (_) { return ''; } }
  function saveTown(t) { try { if (t) localStorage.setItem(SAVED_KEY, t); else localStorage.removeItem(SAVED_KEY); } catch (_) {} }
  // "My towns": up to five, newest first, with the archive time last seen for each.
  var TOWNS_KEY = 'ciz:michigan-snow-totals:towns:v1';
  function readTowns() {
    var list = [];
    try { list = C.parseTowns(localStorage.getItem(TOWNS_KEY)); } catch (_) { list = []; }
    if (!list.length && savedTown()) list = C.addTown([], savedTown()); // seed from the older single-town key
    return list;
  }
  function writeTowns(list) { try { if (list.length) localStorage.setItem(TOWNS_KEY, JSON.stringify(list)); else localStorage.removeItem(TOWNS_KEY); } catch (_) {} }
  var myTowns = readTowns();
  var sinceShown = {};
  function track(name, data) { try { if (typeof window.va === 'function') window.va('event', { name: name, data: data || {} }); } catch (_) {} }
  function rememberTown(t) { saveTown(t); if (t) { myTowns = C.addTown(myTowns, t); writeTowns(myTowns); } }
  var fromSaved = !params.town && Boolean(savedTown());
  if (fromSaved) params.town = savedTown();
  var state = {
    data: null, reportsPending: true, season: null, outlook: null, outlookGrid: null, places: null, placesPromise: null,
    window: params.window || '24h', windowChosen: Boolean(params.window), region: params.region, town: params.town,
    geo: null, shareRow: null, tableLimit: TABLE_STEP, map: null, layer: null, markers: {}, mapUnavailable: false, dataStale: false, selectedReportKey: ''
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // API URLs are untrusted input. Link only to HTTPS NWS text archives.
  function originalReportUrl(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return '';
    try {
      var url = new URL(raw), host = url.hostname.toLowerCase();
      if (url.protocol !== 'https:' || !(host === 'mesonet.agron.iastate.edu' || host === 'weather.gov' || host.endsWith('.weather.gov'))) return '';
      return url.href;
    } catch (_) { return ''; }
  }

  // The coordinates are an observation reference, never a parking or arrival point.
  function reportMapHref(r) {
    var lat = Number(r && r.lat), lon = Number(r && r.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 41 || lat > 49 || lon < -91 || lon > -82) return '';
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lat.toFixed(4) + ',' + lon.toFixed(4));
  }
  function reportKey(r) { return [r.place, r.county, r.reportedAt].join('|'); }

  function color(n) { return n >= 12 ? '#17476f' : n >= 8 ? '#2671a4' : n >= 4 ? '#438dbb' : n >= 2 ? '#77b5dc' : '#b1d4ea'; }
  // The report endpoint can serve cached responses for up to 75 minutes.
  // After two hours, suppress a current answer rather than replay old reports.
  // The season endpoint may serve for up to 30 hours; allow 36 hours.
  function olderThan(timestamp, hours) {
    var issued = Date.parse(timestamp);
    return !Number.isFinite(issued) || Date.now() - issued > hours * 3600e3 || issued - Date.now() > 2 * 3600e3;
  }
  // Every current-season consumer uses the same packet eligibility rule.
  function seasonIsFresh(s) { return Boolean(s && s.ok === true && !olderThan(s.generatedAt, 36)); }
  var freshnessTimer = null, seasonExpired = false, outlookShown = false;
  // Expire the evidence in memory; never poll or silently spend another API call.
  function scheduleFreshness() {
    if (freshnessTimer !== null) clearTimeout(freshnessTimer);
    freshnessTimer = null;
    var deadlines = [];
    if (state.data && state.data.ok && !state.dataStale) deadlines.push(Date.parse(state.data.generatedAt) + 2 * 3600e3);
    if (state.season && seasonIsFresh(state.season) && !seasonExpired) deadlines.push(Date.parse(state.season.generatedAt) + 36 * 3600e3);
    if (outlookShown && state.outlook && window.SnowOutlook) deadlines.push(Date.parse(state.outlook.run) + window.SnowOutlook.MAX_RUN_AGE_HOURS * 3600e3);
    if (deadlines.length) freshnessTimer = setTimeout(checkFreshness, Math.max(1, Math.min(60000, Math.min.apply(null, deadlines) - Date.now() + 1)));
  }
  function addRefresh(el) {
    var button = document.createElement('button');
    button.type = 'button'; button.className = 'ghost'; button.textContent = 'Refresh reports';
    button.addEventListener('click', function () { syncUrl(); location.reload(); });
    el.appendChild(document.createTextNode(' ')); el.appendChild(button);
  }
  function expireReports() {
    state.dataStale = true;
    if ($('snowMapDialog').open) $('snowMapDialog').close();
    state.selectedReportKey = ''; state.shareRow = null; state.markers = {};
    var checked = Number.isFinite(Date.parse(state.data.generatedAt)) ? C.when(state.data.generatedAt) + ' ET' : 'an unknown time';
    $('snowSummary').textContent = 'The NWS report check is more than two hours old or has an invalid check time (last checked ' + checked + '). Current snowfall rankings are paused until a fresh source check is available. Use the linked original NWS report archive.';
    addRefresh($('snowSummary'));
    $('reportWindow').hidden = true;
    $('live-title').textContent = 'Current snowfall reports unavailable';
    $('mapHeading').textContent = 'Where the reports came from';
    $('snowStamp').textContent = 'Observation feed outdated; the previous check cannot be treated as current snowfall.';
    document.querySelectorAll('.windows button').forEach(function (b) { b.disabled = true; });
    renderStormPulse([]); renderSelectedReport([]);
    $('alertList').textContent = '';
    $('regionChips').textContent = ''; $('regionTrails').hidden = true;
    $('showAll').hidden = true;
    // mapFallback may already have run because tiles failed. Clear stale
    // rows and the note even in that case.
    mapFallback('The NWS observation feed is outdated, so the current map is hidden. Use the original NWS archive or the historical season reference below.');
    $('mapNote').textContent = 'The NWS observation feed is outdated. Current map and rankings are unavailable.';
    $('snowTable').querySelector('tbody').innerHTML = '<tr><td colspan="5">The latest reports are unavailable. Use the linked NWS archive for source reports.</td></tr>';
    $('snowTable').querySelector('caption').textContent = 'Current reports unavailable';
    renderTown(true);
  }
  var reportDay;
  function checkFreshness() {
    paintGround();
    if (state.data && state.data.ok && !state.dataStale && olderThan(state.data.generatedAt, 2)) expireReports();
    if (state.season && !seasonExpired && !seasonIsFresh(state.season)) {
      seasonExpired = true;
      renderSeason(); renderTown(true);
    }
    if (timelineRequest && timelineRequest.done && timelineRequest.refreshView) timelineRequest.refreshView();
    if (state.window === 'yesterday' && reportDay && reportDay !== C.detroitDate(Date.now()) && !state.dataStale) render(true);
    // An outlook that ages past its run limit leaves the table and the town answer.
    if (outlookShown && !outlookReady()) { outlookShown = false; renderOutlook(); renderTown(true); }
    scheduleFreshness();
  }
  function dataNow() { return state.data ? Date.parse(state.data.generatedAt) : Date.now(); }
  function place(r) { return C.prettyPlace(r.place); }
  function where(r) { var c = C.countyLabel(r.county); return place(r) + (c ? ', ' + c : ''); }
  function stamp(r) { return C.when(r.reportedAt) + ' ET (' + C.relTime(r.reportedAt, Date.now()) + ')'; }
  function kind(r) { return (r.measured ? 'measured' : 'estimated') + ', ' + (r.sourceLabel || C.sourceLabel(r.source)); }
  function windowLabel() {
    if (state.window === 'yesterday') return 'reports dated ' + C.detroitDate(C.windowStart('yesterday', Date.now())) + ' ET';
    return C.WINDOW_LABEL[state.window];
  }
  function regionLabel() { var r = C.regionById(state.region); return r ? r.label : 'Michigan'; }

  function allRows() { return state.data ? C.rowsFor(state.data.reports || [], state.window, state.window === 'yesterday' ? Date.now() : dataNow()) : []; }
  function visibleRows() { var rows = allRows(); return state.region ? rows.filter(function (r) { return C.matchesRegion(state.region, r.region); }) : rows; }

  // ---- Map ----
  // A basemap failure does not invalidate the independent NWS observations.
  // Move the same Leaflet instance into a native modal. Its selected marker,
  // regional filters, pan and zoom stay live in both sizes.
  var mapSlot = $('snowMapSlot'), mapPanel = $('snow-map-view'), mapDialog = $('snowMapDialog');
  var expandMap = $('expandSnowMap'), closeMap = $('closeSnowMap');
  function resizeSnowMap() {
    if (!state.map || !state.map.getContainer().isConnected) return;
    state.map.invalidateSize({animate:false, pan:true, debounceMoveend:true});
  }
  // Label nearby dots where there is room, including on the local outline.
  // Keep every report selectable even when a label has to be skipped.
  function refreshMapLabels() {
    var map = state.map;
    if (!map || !map.snowLabels || map.snowFrame) return;
    map.snowFrame = requestAnimationFrame(function () {
      map.snowFrame = null;
      if (state.map !== map) return;
      var size = map.getSize(), taken = [], labels = map.snowLabels;
      labels.clearLayers();
      if (map.getZoom() < 7) return;
      var points = Object.values(state.markers).map(function (marker) {
        var point = map.latLngToContainerPoint(marker.getLatLng());
        return { x: point.x, y: point.y, marker: marker, radius: marker.getRadius() };
      }).filter(function (p) { return p.x > 0 && p.x < size.x && p.y > 0 && p.y < size.y; });
      points.forEach(function (p) {
        var left = p.x - 66, top = p.y + p.radius + 4;
        if (left < 4 || left + 132 > size.x - 4 || top + 25 > size.y - 21 || (left < 51 && top < 92)) return;
        if (taken.some(function (pos) { return Math.abs(pos.x-left) < 141 && Math.abs(pos.y-top) < 40; })) return;
        if (points.some(function (q) { return q !== p && q.x + q.radius > left - 3 && q.x - q.radius < left + 135 &&
          q.y + q.radius > top - 3 && q.y - q.radius < top + 28; })) return;
        taken.push({x:left, y:top});
        L.marker(p.marker.getLatLng(), {interactive:false, keyboard:false, icon:L.divIcon({
          className:'snow-dot-caption', html:p.marker.snowCaption, iconSize:[132,25], iconAnchor:[66,-p.radius-4]
        })}).addTo(labels);
      });
    });
  }
  function enableExpansion() {
    state.map.snowLabels = L.layerGroup().addTo(state.map);
    state.map.on('moveend resize', refreshMapLabels);
    refreshMapLabels();
    expandMap.hidden = !state.map || typeof mapDialog.showModal !== 'function';
  }
  if (typeof ResizeObserver !== 'undefined') {
    var mapObserver = new ResizeObserver(resizeSnowMap);
    mapObserver.observe($('snowMap'));
    mapObserver.observe($('snowOutline'));
  }
  expandMap.addEventListener('click', function () {
    if (mapDialog.open || !state.map) return;
    mapSlot.style.height = mapSlot.getBoundingClientRect().height + 'px';
    mapDialog.appendChild(mapPanel);
    mapDialog.showModal();
    closeMap.focus({preventScroll:true});
    resizeSnowMap();
    track('Snow Map Expanded');
  });
  function restoreMap() {
    if (mapDialog.open || mapPanel.parentNode !== mapDialog) return;
    mapSlot.appendChild(mapPanel);
    mapSlot.style.height = '';
    resizeSnowMap();
    (expandMap.hidden ? mapPanel : expandMap).focus({preventScroll:true});
  }
  closeMap.addEventListener('click', function () { mapDialog.close(); });
  mapDialog.addEventListener('close', restoreMap);
  mapDialog.addEventListener('click', function (event) {
    if (event.target !== mapDialog) return;
    var rect = mapDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) mapDialog.close();
  });
  mapDialog.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    mapDialog.close();
  }, true);

  var mapTimer = null;
  function canRetryMap() { return Boolean(state.data && state.data.ok && !state.dataStale && !olderThan(state.data.generatedAt, 2)); }
  function clearMapTimer() { if (mapTimer !== null) clearTimeout(mapTimer); mapTimer = null; }
  var outlineGeneration = 0;
  function clearOutline() {
    outlineGeneration++;
    if (!$('snowOutline').hidden && state.map) {
      state.map.remove(); state.map = null; state.layer = null; state.markers = {};
    }
    $('snowOutline').hidden = true;
  }
  function mapFallback(message) {
    expandMap.hidden = true;
    clearOutline();
    clearMapTimer();
    $('snowMapRetry').hidden = !canRetryMap();
    $('snowMapStatus').hidden = true;
    if (state.mapUnavailable) return;
    state.mapUnavailable = true;
    $('snowMap').hidden = true;
    $('snowMap').setAttribute('aria-hidden', 'true');
    $('mapNote').textContent = message || 'The map could not load. Open the full report list below or use the original NWS archive link.';
    var list = document.querySelector('.report-table-disclosure');
    if (list) list.open = true;
    if (!state.data || !state.data.ok || state.dataStale) {
      var body = $('snowTable').querySelector('tbody');
      body.innerHTML = '<tr><td colspan="5">The latest reports are unavailable. Use the linked NWS archive for source reports.</td></tr>';
    }
    if (state.map) { var oldMap = state.map; state.map = null; state.layer = null; state.markers = {}; removeMap(oldMap); }
    if (state.data && state.data.ok && !state.dataStale) renderSelectedReport(visibleRows());
  }
  // Leaflet 1.9.4 finishes an animated zoom on a 250 ms timer that reads the map
  // pane, so removing the map mid-zoom throws when that timer fires. The map is
  // already hidden here; let the zoom finish, then remove it.
  function removeMap(map) {
    if (map.snowZooming) map.once('moveend', function () { map.remove(); });
    else map.remove();
  }
  function initMap() {
    if (state.map || state.mapUnavailable) return;
    if (typeof L === 'undefined') { mapFallback(); return; }
    try {
      var loaded = 0, failed = 0;
      var map = state.map = L.map('snowMap', { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false }).setView([44.9, -85.9], 6);
      map.on('zoomanim', function () { map.snowZooming = true; });
      map.on('zoomend', function () { map.snowZooming = false; });
      state.layer = L.layerGroup().addTo(map);
      var status = $('snowMapStatus');
      status.hidden = false; status.textContent = 'Loading map background…';
      var tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '&copy; OpenStreetMap contributors' });
      // Keep the selectable report layer even if the remote street tiles fail.
      // The simplified local boundary is only for orientation, never directions.
      var outlinePending = false;
      function useOutline() {
        if (state.map !== map || outlinePending || loaded) return;
        outlinePending = true;
        var center = map.getCenter(), zoom = map.getZoom();
        var openKey = Object.keys(state.markers).find(function (key) { return state.markers[key].isPopupOpen(); });
        var selection = state.region + '|' + state.window + '|' + state.town;
        mapFallback('The street map could not load. Retry it or browse the full report list below.');
        // The normal retry, expanded report table and original sources stay
        // available, even if the local outline fails or loads after a retry.
        var token = ++outlineGeneration;
        if (!canRetryMap()) return;
        fetch('/assets/michigan-ski-outline.json', {signal: AbortSignal.timeout(6000)})
          .then(function (r) { if (!r.ok) throw Error(); return r.json(); })
          .then(function (data) {
            if (token !== outlineGeneration || !state.mapUnavailable || !canRetryMap()) return;
            if (data.type !== 'MultiPolygon' || !data.coordinates.length) throw Error();
            $('snowOutline').hidden = false;
            var outline = state.map = L.map('snowOutline', {scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false});
            var land = L.geoJSON({ type: data.type, coordinates: data.coordinates }, { interactive: false,
              style: { color: '#54859e', weight: 1.4, fillOpacity: 1, fillColor: '#fffdf4' },
              attribution: '<a href="https://github.com/PublicaMundi/MappingAPI/blob/master/data/geojson/us-states.json">Michigan outline</a>'
            }).addTo(outline);
            outline.fitBounds(land.getBounds());
            state.layer = L.layerGroup().addTo(outline);
            status.hidden = false;
            status.textContent = 'Simplified Michigan outline. Select a report for its time and source.';
            var unchanged = selection === state.region + '|' + state.window + '|' + state.town;
            renderMap(visibleRows(), !unchanged);
            if (unchanged) {
              outline.setView(center, zoom, {animate:false});
              if (openKey && state.markers[openKey]) state.markers[openKey].openPopup();
            }
            enableExpansion();
          }).catch(function () { if (token === outlineGeneration) clearOutline(); });
      }
      tiles.on('tileload', function () { if (state.map !== map) return; loaded++; clearMapTimer(); });
      tiles.on('tileerror', function () { if (state.map === map) failed++; });
      // Wait for the entire visible batch; early tile errors do not establish an outage.
      tiles.on('load', function () {
        if (state.map !== map || outlinePending) return;
        clearMapTimer();
        var visibleTile = $('snowMap').querySelector('img.leaflet-tile-loaded');
        if (!loaded && !visibleTile && failed) {
          // Leaflet still accesses its map after firing the load event.
          setTimeout(function () { if (state.map === map && !loaded && !$('snowMap').querySelector('img.leaflet-tile-loaded')) useOutline(); }, 0);
          return;
        }
        status.hidden = !failed; status.textContent = failed ? 'Some map background tiles are unavailable. Snow reports remain available below.' : '';
      });
      mapTimer = setTimeout(useOutline, 10000);
      tiles.addTo(map);
      enableExpansion();
    } catch (_) { mapFallback(); }
  }
  $('snowMapRetry').addEventListener('click', function () {
    checkFreshness();
    if (!canRetryMap() || !state.mapUnavailable) return;
    clearOutline();
    state.mapUnavailable = false;
    $('snowMapRetry').hidden = true;
    $('snowMap').hidden = false; $('snowMap').removeAttribute('aria-hidden');
    render(true);
  });
  function popup(r) {
    return '<b>' + esc(C.inches(r.inches)) + ' at ' + esc(where(r)) + '</b><br>' + esc(stamp(r)) + '<br>' + esc(kind(r)) +
      (r.remark ? '<br><i>' + esc(r.remark) + '</i>' : '') +
      (originalReportUrl(r.productUrl) ? '<br><a href="' + esc(originalReportUrl(r.productUrl)) + '" target="_blank" rel="noopener noreferrer">Original NWS report</a>' : '') +
      (reportMapHref(r) ? '<br><a href="' + esc(reportMapHref(r)) + '" target="_blank" rel="noopener noreferrer">Reported area in Google Maps</a><br><small>Approximate report location, not a public entrance.</small>' : '');
  }
  function renderMap(rows, fit) {
    initMap();
    if (!state.layer) return;
    // Never place historical marks on the fallback outline without its date.
    if (state.mapUnavailable) rows = visibleRows();
    state.layer.clearLayers();
    state.markers = {};
    rows.forEach(function (r) {
      var m = L.circleMarker([r.lat, r.lon], { radius: Math.max(5, Math.min(18, 4 + r.inches)), color: '#fff', weight: 1, fillColor: color(r.inches), fillOpacity: 0.9 })
.bindPopup(popup(r)).addTo(state.layer);
      var shortName = place(r).replace(/^\d+(?:\.\d+)? mi ([NSEW]{1,3}) of (.+)$/, '$2 · $1');
      m.snowCaption = '<span>' + esc(shortName) + '</span><b>' + esc(C.inches(r.inches)) + '</b>';
      m.on('click', function () { selectReport(r, true); });
      state.markers[r.place + '|' + r.county] = m;
    });
    if (fit && !rows.length && state.region === 'upper-peninsula') state.map.fitBounds([[45.5,-90.5],[48.3,-83.5]]);
    else if (fit && rows.length) state.map.fitBounds(L.latLngBounds(rows.map(function (r) { return [r.lat, r.lon]; })).pad(0.25), { maxZoom: 9 });
    else if (fit) state.map.setView([44.9, -85.9], 6);
    refreshMapLabels();
  }
  function focusRow(r) {
    if (!state.map || !r) return;
    var m = state.markers[r.place + '|' + r.county];
    state.map.setView([r.lat, r.lon], 9);
    if (m) m.openPopup();
  }

  // ---- Summary ----
  function renderSummary(rows) {
    var d = state.data, el = $('snowSummary');
    if (rows.length) {
      var top = rows[0];
      el.innerHTML = 'In ' + esc(windowLabel()) + ', <strong>' + rows.length + ' place' + (rows.length === 1 ? '' : 's') + ' in ' + esc(regionLabel()) + '</strong> reported snow to the National Weather Service. Largest reported amount: ' +
        '<span class="snow-peak"><strong class="snow-peak-value">' + esc(C.inches(top.inches)) + '</strong><span class="snow-peak-place">at ' + esc(where(top)) + '</span></span>' +
        '<span class="snow-report-context">Reported ' + esc(stamp(top)) + ', ' + esc(kind(top)) + '.</span>';
      return;
    }
    var week = C.rowsFor(d.reports || [], '168h', dataNow());
    if (state.region) week = week.filter(function (r) { return C.matchesRegion(state.region, r.region); });
    var empty = 'No NWS snowfall reports found for ' + esc(regionLabel()) + ' in ' + esc(windowLabel()) + '. Actual snowfall is unknown.';
    if (state.window === 'yesterday') { el.textContent = empty; return; }
    if (week.length) {
      el.innerHTML = empty + ' The last 7 days had <strong>' + week.length + '</strong> reporting place' + (week.length === 1 ? '' : 's') + ', led by ' +
        esc(C.inches(week[0].inches)) + ' at ' + esc(where(week[0])) + ' (' + esc(stamp(week[0])) + '). Choose 7 days to see them.';
      return;
    }
    // The archived last report is statewide. Never substitute it for a local result.
    if (!state.region && d.lastSnow && d.lastSnow.latest) {
      var l = d.lastSnow.latest;
      el.innerHTML = empty + ' Most recent archived report: <strong>' +
        esc(C.inches(l.inches)) + ' at ' + esc(where(l)) + '</strong> on ' + esc(C.when(l.reportedAt)) + ' ET. This is a historical observation, not current conditions.';
      return;
    }
    el.innerHTML = empty;
  }

  // Uses only existing NWS Local Storm Report rows in the selected window.
  // The rankings are observations of mixed durations, NOT storm totals.
  function renderStormPulse(rows) {
    var panel = $('stormPulse'), list = $('stormPulseList');
    if (!panel || !list) return;
    if (rows.length < 2) { list.textContent = ''; panel.hidden = true; return; }
    var largest = Math.max(0.1, Number(rows[0].inches) || 0);
    list.innerHTML = rows.slice(0, 3).map(function (r, index) {
      var inches = Math.max(0, Number(r.inches) || 0);
      var percent = (Math.min(100, inches / largest * 100)).toFixed(1);
      return '<button type="button" data-pulse-rank="' + index + '" aria-pressed="' + String(reportKey(r) === state.selectedReportKey) + '">' +
        '<strong>' + esc(C.inches(r.inches)) + ' · ' + esc(where(r)) + '</strong>' +
        '<span>' + esc(stamp(r)) + ' · ' + esc(kind(r)) + '</span>' +
        '<span class="report-bar-track" aria-hidden="true"><span class="report-bar-fill" style="width:' + percent + '%;background:' + color(inches) + '"></span></span></button>';
    }).join('');
    panel.hidden = false;
  }


  // A selection has exactly one report identity across list, details and map.
  // This keeps the original reported amount and observation time intact.
  function renderSelectedReport(rows) {
    var panel = $('selectedSnowReport');
    if (!panel) return;
    var found = rows.find(function (r) { return reportKey(r) === state.selectedReportKey; });
    document.querySelectorAll('#stormPulseList button[data-pulse-rank]').forEach(function (b) {
      var r = rows[Number(b.getAttribute('data-pulse-rank'))];
      b.setAttribute('aria-pressed', String(Boolean(found && r && reportKey(r) === state.selectedReportKey)));
    });
    if (!found) {
      state.selectedReportKey = '';
      panel.hidden = true;
      panel.textContent = '';
      return;
    }
    var origin = originalReportUrl(found.productUrl), locationHref = reportMapHref(found);
    var other = C.nearest(Number(found.lat), Number(found.lon), rows.filter(function (r) {
      return reportKey(r) !== reportKey(found);
    }), 2, 25);
    panel.innerHTML = '<div class="selected-primary"><h4>Report detail: ' + esc(where(found)) + '</h4>' +
      '<p><strong>' + esc(C.inches(found.inches)) + '</strong> reported ' + esc(stamp(found)) + '; ' + esc(kind(found)) + '.</p>' +
      (found.remark ? '<p>' + esc(found.remark) + '</p>' : '') +
      '<p class="selected-source-actions">' +
      (origin ? '<a href="' + esc(origin) + '" target="_blank" rel="noopener noreferrer">Read original NWS report</a>' : '<span>Original NWS text not linked for this observation.</span>') +
      (locationHref ? ' <a href="' + esc(locationHref) + '" target="_blank" rel="noopener noreferrer">See reported area in Google Maps</a>' : '') +
      (state.map ? ' <a href="' + (state.mapUnavailable ? '#snowOutline' : '#snowMap') + '">See marked report on map</a>' : '') + '</p>' +
      '<p class="selected-source-note">The reported coordinates are approximate. They are not a verified road entrance, parking place, or travel route.</p></div>' +
      '<div class="selected-nearby">' +
      (other.length ? '<p><strong>Other reports within 25 miles</strong> in the selected period:</p>' + nearLines(other) :
        '<p>No other report was found within 25 miles in this period. That does not mean no snow fell.</p>') + '</div>';
    panel.hidden = false;
  }
  function selectReport(r, fromMap) {
    checkFreshness();
    if (!r || state.dataStale) return;
    state.selectedReportKey = reportKey(r);
    renderSelectedReport(visibleRows());
    if (!fromMap && state.map) focusRow(r);
  }

  function renderAlerts() {
    var a = (state.data && state.data.alerts) || [];
    $('alertList').innerHTML = a.map(function (x) {
      return '<div class="alert"><b>' + esc(x.event) + '</b>' + (x.headline ? ': ' + esc(x.headline) : '') + (x.areas ? '<br><small>' + esc(x.areas) + '</small>' : '') + '</div>';
    }).join('');
  }

  // ---- Regions ----
  function renderChips() {
    var counts = C.byRegion(allRows());
    var chips = ['<button type="button" data-region="" aria-pressed="' + String(!state.region) + '">All Michigan</button>'];
    chips.push('<button type="button" data-region="upper-peninsula" aria-pressed="' + String(state.region === 'upper-peninsula') + '">All Upper Peninsula</button>');
    counts.forEach(function (c) {
      chips.push('<button type="button" data-region="' + c.id + '" aria-pressed="' + String(state.region === c.id) + '"' + (c.places ? '' : ' class="empty"') + '>' +
        esc(c.label) + ' <span>' + (c.largest ? esc(C.inches(c.largest.inches)) : 'No reports') + '</span></button>');
    });
    $('regionChips').innerHTML = chips.join('');
    var region = C.regionById(state.region), trails = $('regionTrails');
    if (region && region.trails.length) {
      trails.innerHTML = 'Riding in the ' + esc(region.label) + '? ' + region.trails.map(function (t) { return '<a href="' + t.href + '">' + esc(t.label) + '</a>'; }).join(' · ');
      trails.hidden = false;
    } else trails.hidden = true;
  }

  // ---- Table ----
  function renderTable(rows) {
    var body = $('snowTable').querySelector('tbody');
    $('snowTable').querySelector('caption').textContent = 'Largest report from each place in ' + regionLabel() + ', ' + windowLabel();
    if (!rows.length) { body.innerHTML = '<tr><td colspan="5">No snow reports in ' + esc(regionLabel()) + ' in ' + esc(windowLabel()) + '. Actual snowfall is unknown.</td></tr>'; $('showAll').hidden = true; return; }
    body.innerHTML = rows.slice(0, state.tableLimit).map(function (r, i) {
      return '<tr><td>' + (i + 1) + '</td><td class="in">' + esc(C.inches(r.inches)) + '<span class="tag">' + (r.measured ? 'measured' : 'estimated') + '</span></td>' +
        '<td>' + esc(where(r)) + (r.remark ? '<span class="rm">' + esc(r.remark) + '</span>' : '') + '</td>' +
        '<td>' + esc(C.when(r.reportedAt)) + '<span class="rm">' + esc(C.relTime(r.reportedAt, Date.now())) + '</span></td><td>' + esc(r.sourceLabel || C.sourceLabel(r.source)) +
        (originalReportUrl(r.productUrl) ? ' · <a href="' + esc(originalReportUrl(r.productUrl)) + '" target="_blank" rel="noopener noreferrer">NWS text</a>' : '') + '</td></tr>';
    }).join('');
    $('showAll').hidden = rows.length <= state.tableLimit;
    $('showAll').textContent = 'Show all ' + rows.length + ' places';
  }

  // ---- Find your town ----
  function loadPlaces() {
    if (!state.placesPromise) {
      state.placesPromise = fetch('/assets/michigan-places.json').then(function (r) { return r.json(); })
        .then(function (j) { state.places = j.places || []; fillTownList(); return state.places; })
        .catch(function () { state.places = []; return state.places; });
    }
    return state.placesPromise;
  }
  function fillTownList() {
    var names = {};
    allRows().forEach(function (r) { names[C.baseTown(r.place)] = C.baseTown(r.place).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); });
    (state.places || []).forEach(function (p) { if (p[3] !== 't') names[C.normName(p[0])] = p[3] === 'c' ? p[0] + ' County' : p[0]; });
    $('townList').innerHTML = Object.keys(names).sort().map(function (k) { return '<option value="' + esc(names[k]) + '">'; }).join('');
  }
  function reportLine(r, extra) {
    return '<li><strong>' + esc(C.inches(r.inches)) + '</strong> at ' + esc(where(r)) + (extra ? ', ' + esc(extra) : '') + ' <span class="when">' + esc(stamp(r)) + ', ' + esc(kind(r)) + '</span>' +
      (r.remark ? '<span class="rm">' + esc(r.remark) + '</span>' : '') +
      (originalReportUrl(r.productUrl) ? ' <a class="snow-report-source" href="' + esc(originalReportUrl(r.productUrl)) + '" target="_blank" rel="noopener noreferrer">Original NWS report ↗</a>' : '') + '</li>';
  }
  function nearLines(list) {
    return '<ul class="near">' + list.map(function (n) { return reportLine(n.row, Math.round(n.miles) + ' mi ' + n.dir); }).join('') + '</ul>';
  }
  function dateOnly(d) { return C.when(d + 'T16:00:00Z').replace(/^\w+, /, '').replace(/,[^,]*$/, ''); }
  function stationLines(lat, lon) {
    if (!state.season) return '';
    var fresh = !seasonExpired && seasonIsFresh(state.season);
    // Retain explicitly labeled historical totals, but never pass an expired
    // or failed current-season packet into a town's local station answer.
    var x = C.stationContext(lat, lon, fresh ? state.season : { lastSeason: state.season.lastSeason });
    var parts = fresh ? [] : ['Current-season station data is unavailable or out of date.'];
    if (!x) return parts.length ? '<p class="season-line">' + parts.join(' ') + '</p>' : '';
    var at = esc(x.station) + ' (' + Math.round(x.miles) + ' mi ' + x.dir + ')';
    if (x.season && x.season.anySnow === true) {
      parts.push('Season so far at the nearest climate station, ' + at + ': <strong>' + esc(C.inches(x.season.total)) + '</strong>' + (x.season.pctOfNormal != null ? ', ' + x.season.pctOfNormal + '% of normal' : '') + (x.season.complete && x.season.missing === 0 ? '.' : '. Some daily observations are missing or unverified; the reported total may be incomplete.'));
    } else if (x.season && x.season.anySnow === false) {
      parts.push('No measurable snow yet this season at the nearest climate station, ' + at + '.');
    } else if (x.season) {
      parts.push('Season snowfall is not established at the nearest climate station, ' + at + '. Missing or invalid observations cannot establish zero snowfall.');
    }
    if (x.firstSnowNormal && !(x.season && x.season.first)) parts.push('First measurable snow there usually comes around <strong>' + esc(x.firstSnowNormal.median) + '</strong>' + (x.firstSnowNormal.station !== x.station ? ' (at ' + esc(x.firstSnowNormal.station) + ')' : '') + '.');
    if (x.season && x.season.first) parts.push('This season\'s first snow there: ' + esc(C.inches(x.season.first.inches)) + ' on ' + esc(dateOnly(x.season.first.date)) + '.');
    if (x.lastSeason) parts.push('Last winter (' + esc(x.lastSeason.label) + ') it finished with <strong>' + esc(C.inches(x.lastSeason.total)) + '</strong>' + (x.lastSeason.pctOfNormal != null ? ', ' + x.lastSeason.pctOfNormal + '% of normal' : '') + '.');
    return '<p class="season-line">' + parts.join(' ') + '</p>';
  }
  function emptyNote(radius, label) {
    var quiet = !C.rowsFor(state.data.reports || [], '168h', dataNow()).length;
    if (quiet) return '<p>No snow has been reported anywhere in Michigan in the last 7 days' + (label ? ', so nothing yet for <strong>' + esc(label) + '</strong>' : '') + '.</p>';
    return '<p>No snow reports within ' + radius + ' miles of ' + (label ? '<strong>' + esc(label) + '</strong>' : 'you') + ' in ' + esc(windowLabel()) + '. Try a longer window.</p>';
  }
  // keepMap: a region or window change owns the map view; the town answer does not pan it.
  // ---- Two-week outlook (ECMWF ensemble forecast, never a report) ----
  var O = window.SnowOutlook;
  function outlookReady() { return Boolean(O && state.outlook && state.outlookGrid && O.isFresh(state.outlook, Date.now())); }
  function outlookEnd(w) { return C.when(w.ends).replace(/,[^,]*$/, ''); }
  function outlookLine(lat, lon) {
    if (!outlookReady()) return '';
    var o = O.at(state.outlookGrid, lat, lon); if (!o) return '';
    var v = state.outlook, w7 = v.windows[0], w15 = v.windows[1];
    return '<p class="season-line outlook-line"><strong>Snow outlook (forecast, not a report):</strong> ' +
      esc(O.windowText(o.d7, v.members, outlookEnd(w7), v.cap)) + '. ' + esc(O.windowText(o.d15, v.members, outlookEnd(w15), v.cap)) +
      '. <a href="#outlook">How to read the outlook</a></p>';
  }
  function outlookCell(w, members, cap) {
    if (!w) return 'n/a';
    return '<strong>' + esc(w.ge1) + ' of ' + esc(members) + '</strong> bring 1 in.+' + (w.ge6 ? ', ' + esc(w.ge6) + ' bring 6 in.+' : '') +
      '<span class="rm">most runs ' + esc(O.amount(w, cap)) + '</span>';
  }
  function renderOutlook() {
    var v = state.outlook, sum = $('outlookSummary'), box = $('outlookBox');
    if (!sum || !box) return;
    if (!outlookReady()) {
      box.hidden = true;
      sum.textContent = v && v.reason === 'not_published' ? 'The two-week snow outlook is not published yet.' : 'The two-week snow outlook is unavailable or out of date right now. Snow reports and season totals above are unaffected.';
      return;
    }
    var w7 = v.windows[0], w15 = v.windows[1];
    var rows = (v.stations || []).filter(function (st) { return C.matchesRegion(state.region, st.region); })
      .sort(function (a, b) { return (b.d15.p50 - a.d15.p50) || (b.d15.ge1 - a.d15.ge1); });
    var top = rows[0];
    sum.innerHTML = 'A forecast, not a report, from the ECMWF run of ' + esc(C.when(v.run)) + '. ' +
      (top ? 'Snowiest outlook in ' + esc(regionLabel()) + ': <strong>' + esc(top.name) + '</strong>, where ' + esc(O.windowText(top.d15, v.members, outlookEnd(w15), v.cap)) + '.' : '');
    $('outlookHead7').textContent = 'Through ' + outlookEnd(w7);
    $('outlookHead15').textContent = 'Through ' + outlookEnd(w15);
    $('outlookCaption').textContent = 'Two-week snow outlook, ' + regionLabel() + ' (runs out of ' + v.members + ')';
    $('outlookTable').querySelector('tbody').innerHTML = rows.map(function (st) {
      return '<tr><td>' + esc(st.name) + '</td><td>' + outlookCell(st.d7, v.members, v.cap) + '</td><td>' + outlookCell(st.d15, v.members, v.cap) + '</td></tr>';
    }).join('');
    box.hidden = !rows.length;
  }

  function skiChecks(result) {
    if (!window.SnowSki || !result.place || !state.places) return '';
    var links = window.SnowSki.options(result.place, state.places);
    if (!links.length) return '';
    return '<section class="town-ski" aria-label="Nearby ski reports"><strong>Skiing near ' +
      esc(result.place.name) + '?</strong><p>Check the latest lift or grooming report. Fresh snowfall alone can’t tell you what’s open.</p>' +
      links.map(function (link) {
        var label = link.kind === 'hill' ? 'Downhill' : 'Cross-country';
        var distance = link.miles < 1 ? 'Under 1 mi' : Math.round(link.miles) + ' mi';
        return '<a data-ski-check="' + link.kind + '" href="' + esc(link.url) + '"><span><small>' + label +
          '</small>' + esc(link.name) + '</span><span>' + distance + ' →</span></a>';
      }).join('') + '<small>Approximate straight-line distance from town to a site in our guide.</small></section>';
  }

  // Only gazetteer matches can request a forecast. Never send a device
  // position or free text here. Keep asynchronous results tied to their town.
  function measureForecast(name, fields) {
    track(name, fields);
    try { if (typeof window.gtag === 'function') window.gtag('event', name, fields || {}); } catch (_) {}
  }
  // All towns share this one station feed. Re-resolve against the currently
  // mounted place after each search, even if an earlier request finishes late.
  var depthFeed, depthAt = 0, depthPending = false, depthPlace;
  function groundBlock(origin) {
    return '<section class="town-ground"><h3>Snow on the ground</h3><p id="townGround">Checking nearby stations…</p>' +
      '<a data-growth-cta="town-to-snow-depth" href="/michigan-snow-depth/?origin=' +
      esc(encodeURIComponent(origin)) + '">Compare stations on the snow depth map →</a> · <a href="#winter-trip">Compare winter trips</a></section>';
  }
  function paintGround() {
    var box = $('townGround');
    if (!box || !depthPlace || depthPending) return;
    var view = C.stationDepth(depthFeed, depthPlace, Date.now());
    var signature = JSON.stringify(view);
    if (box.dataset.reading === signature) return;
    box.dataset.reading = signature;
    if (!view) { box.textContent = 'Today’s depth readings are unavailable. Snowfall alone cannot tell us how much remains.'; return; }
    var date = dateOnly(view.date);
    if (view.reading === null) {
      box.textContent = 'No depth reading within 25 miles on ' + date + '. Missing readings do not mean zero snow.';
      return;
    }
    var link = box.parentNode.querySelector('a');
    if (link) link.setAttribute('aria-label', 'Compare snow depth near ' + depthPlace.name + ' on the Michigan station map');
    box.innerHTML = '<strong>' + (view.reading === 'T' ? 'Trace' : esc(C.inches(view.reading))) + '</strong> at ' +
      esc(view.name) + ' · ' + view.miles.toFixed(1) + ' mi from ' + esc(depthPlace.name) +
      '<small>' + esc(date) + ' · ACIS daily reading. Conditions can change after measurement.</small>';
  }
  function syncGround(result) {
    depthPlace = C.forecastTown(result, state.places) ? result.place : null;
    if (!depthPlace || !$('townGround') || depthPending) return;
    if (Date.now() - depthAt < (depthFeed ? 1800000 : 60000) &&
        (!depthFeed || C.detroitDate(depthAt) === C.detroitDate(Date.now()))) { paintGround(); return; }
    depthPending = true;
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 12000);
    fetch('/api/michigan-snow-depth', {signal: controller.signal})
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (d) {
        clearTimeout(timeout);
        depthAt = Date.now(); depthPending = false; depthFeed = d;
        paintGround();
      });
  }
  // Expire dated information even when the reports themselves are unavailable.
  setInterval(paintGround, 60000);

  var timelineRequest = null;
  function townForecast(result) {
    var town = C.forecastTown(result, state.places);
    if (!town) return '';
    var belt = town.belt;
    return groundBlock(town.name) + '<section class="town-forecast" aria-label="Local snow forecast"><h3>When could it snow in ' + esc(town.name) +
      '?</h3><div id="townForecast">Checking the NWS forecast…</div>' +
      '<a data-growth-cta="snow-town-timeline" href="/snow-storm-timeline/?q=' + esc(encodeURIComponent(town.name + ', MI')) +
      '">See the hourly timeline →</a>' +
      (belt ? '<a data-growth-cta="snow-town-snowbelt" href="/lake-effect-snow/?region=' + esc(belt.id) +
        '">Regional lake effect · ' + esc(belt.name) + ' →</a>' : '') + '</section>';
  }
  function syncForecast(result) {
    syncGround(result);
    var town = C.forecastTown(result, state.places), box = $('townForecast');
    var key = town && town.lat + ',' + town.lon;
    if (timelineRequest && timelineRequest.key !== key) {
      timelineRequest.controller.abort();
      clearTimeout(timelineRequest.expiry);
      timelineRequest = null;
    }
    if (!box || !town) return;
    function paint(request) {
      if (request !== timelineRequest || !$('townForecast')) return;
      var view = C.forecastSummary(request.data, town, Date.now());
      $('townForecast').innerHTML = view ?
        '<p><strong>NWS forecast</strong> · ' + esc(view.updated) + '</p><p>' + esc(view.headline) + '</p>' +
        (view.peak ? '<p>Heaviest stretch around ' + esc(view.peak) + '</p>' : '') +
        (view.partial ? '<small>Some supporting feeds are unavailable.</small>' : '') :
        '<p>Fresh timing is unavailable. Check the full forecast for updates.</p>';
      request.refreshView = view ? function () { if (Date.now() >= view.expires) paint(request); } : null;
      if (view) {
        clearTimeout(request.expiry);
        request.expiry = setTimeout(function () { paint(request); }, Math.max(1, view.expires - Date.now() + 1));
      }
      if (!request.counted) {
        measureForecast('snow_town_forecast_result', { status: view ? view.status : 'unavailable' });
        request.counted = true;
      }
    }
    if (timelineRequest) { if (timelineRequest.done) paint(timelineRequest); return; }
    var request = timelineRequest = { key: key, controller: new AbortController() };
    measureForecast('snow_town_forecast_search');
    var timer = setTimeout(function () { request.controller.abort(); }, 15000);
    fetch('/api/snow-timeline?lat=' + town.lat + '&lon=' + town.lon, {signal: request.controller.signal})
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (d) {
        clearTimeout(timer); request.data = d; request.done = true;
        paint(request);
      });
  }

  function renderTown(keepMap) {
    var box = $('townResult'), share = $('shareBtn');
    state.shareRow = null;
    if (!state.town && !state.geo) { syncForecast(null); box.innerHTML = ''; box.hidden = true; share.hidden = true; renderMyTowns(); return; }
    if (!state.data || !state.data.ok || state.dataStale) {
      box.hidden = false; share.hidden = true;
      // The town directory does not depend on a successful snowfall report.
      // Do not use expired reports, update lastCheckedAt or enable sharing here.
      var notice = state.reportsPending ? 'Checking for current snow reports…' :
        'Current snow reports are not available for this search. <a href="https://mesonet.agron.iastate.edu/lsr/">Check the original NWS archive</a>.';
      var local = state.town && !state.geo && state.places ? C.findTown(state.town, [], state.places) : null;
      box.innerHTML = '<p>' + notice + '</p>' + townForecast(local) + (local ? skiChecks(local) : '');
      syncForecast(local);
      if (state.town && !state.geo && C.townEntry(myTowns, state.town)) {
        box.insertAdjacentHTML('beforeend', '<p class="saved-note"><button type="button" class="linkish" id="forgetTown">Forget this town</button></p>');
      }
      renderMyTowns();
      return;
    }
    var rows = allRows(), html = '', result;
    if (state.geo) {
      var near = C.nearest(state.geo.lat, state.geo.lon, rows, 3, 40);
      html = near.length ? '<p><strong>Nearest reports to you</strong> in ' + esc(windowLabel()) + ':</p>' + nearLines(near) : emptyNote(40, '');
      html += stationLines(state.geo.lat, state.geo.lon) + outlookLine(state.geo.lat, state.geo.lon);
      if (near.length) { state.shareRow = near[0].row; if (!keepMap) focusRow(near[0].row); }
    } else {
      result = C.findTown(state.town, rows, state.places);
      if (result.kind === 'town') {
        html = '<p><strong>' + esc(result.label) + '</strong>, ' + esc(windowLabel()) + ':</p><ul class="near">' + result.rows.slice(0, 3).map(function (r) { return reportLine(r); }).join('') + '</ul>';
        if (result.nearby && result.nearby.length) html += '<p class="also">Also nearby:</p>' + nearLines(result.nearby);
        state.shareRow = result.rows[0];
      } else if (result.kind === 'county') {
        html = result.rows.length ? '<p><strong>' + esc(result.label) + '</strong>, ' + esc(windowLabel()) + ' (' + result.rows.length + ' place' + (result.rows.length === 1 ? '' : 's') + '):</p><ul class="near">' + result.rows.slice(0, 5).map(function (r) { return reportLine(r); }).join('') + '</ul>'
          : emptyNote(0, result.label).replace(/within 0 miles of/, 'from');
        state.shareRow = result.rows[0] || null;
      } else if (result.kind === 'nearby') {
        html = result.nearby.length
          ? '<p><strong>' + esc(result.label) + '</strong> has no report of its own in ' + esc(windowLabel()) + '. Nearest reports:</p>' + nearLines(result.nearby)
          : emptyNote(result.radius, result.label);
        if (result.nearby.length) state.shareRow = result.nearby[0].row;
      } else if (result.kind === 'choose') {
        html = '<p>Which one did you mean?</p><p class="choices">' + result.choices.map(function (c) { return '<button type="button" class="ghost" data-town="' + esc(c) + '">' + esc(c) + '</button>'; }).join(' ') + '</p>';
      } else if (result.kind === 'unknown') {
        html = state.places ? '<p>Could not find "' + esc(result.label) + '" in Michigan. Try a nearby town or the county name.</p>' : '<p>Loading the town list.</p>';
      }
      // Keep full reports and source links, but put the three answers together.
      if (C.forecastTown(result, state.places)) {
        var closest = C.nearest(result.place.lat, result.place.lon, rows, 1, 25)[0];
        var localSummary = '<h3><strong>' + esc(result.place.name) + '</strong> · ' + esc(windowLabel()) + '</h3>';
        if (closest) {
          var r = closest.row;
          localSummary += '<p class="town-fell"><strong>' + esc(C.inches(r.inches)) + '</strong> · nearest snow report' +
            '<small>' + esc(closest.miles.toFixed(1) + ' mi ' + closest.dir + ' of ' + result.place.name + ' · ' + C.when(r.reportedAt) +
            ' ET · ' + kind(r)) + '</small>Report periods vary. This is one observation.</p>';
          // During a storm a later observation may exist a little farther away.
          var later = (result.rows || []).slice(0, 3).filter(function (item) {
            return Date.parse(item.reportedAt) > Date.parse(r.reportedAt);
          }).sort(function (a, b) { return Date.parse(b.reportedAt) - Date.parse(a.reportedAt); })[0];
          if (later) localSummary += '<p class="town-later">Later local report · <b>' + esc(C.inches(later.inches)) +
            '</b> at ' + esc(where(later)) + ' · ' + esc(C.when(later.reportedAt)) + ' ET</p>';
          if (originalReportUrl(r.productUrl)) localSummary += '<a class="snow-report-source" href="' +
            esc(originalReportUrl(r.productUrl)) + '" target="_blank" rel="noopener noreferrer">Source for nearest report ↗</a>';
          if (!(result.rows || []).slice(0, 3).includes(r) && !(result.nearby || []).some(function (item) { return item.row === r; })) {
            html = '<ul class="near">' + reportLine(r) + '</ul>' + html;
          }
          state.shareRow = r;
        } else {
          localSummary += '<p>No snowfall report within 25 miles for this period. Snow may still have fallen.</p>';
        }
        html = localSummary + townForecast(result) + '<details class="town-sources"><summary>More reports and observer notes</summary>' + html + '</details>';
      }
      if (result.place) html += stationLines(result.place.lat, result.place.lon) + outlookLine(result.place.lat, result.place.lon);
      if (state.shareRow && !keepMap && !state.region) focusRow(state.shareRow);
    }
    // A checked town becomes an editable origin on the separate depth tool.
    // This never converts observed snowfall into modeled snow on the ground.
    if (state.town && result && (result.kind === 'town' || result.kind === 'nearby') && !C.forecastTown(result, state.places)) {
      var origin = state.town.trim().slice(0, 60);
      html += '<p class="snow-next-town"><a data-growth-cta="town-to-snow-depth" href="/michigan-snow-depth/?origin=' +
        esc(encodeURIComponent(origin)) + '">Check snow still on the ground near ' + esc(origin) +
        '</a><span>Snowfall reports are dated observations. The separate depth map shows daily station readings.</span></p>';
    }
    if (state.town && !state.geo && result && /^(town|nearby)$/.test(result.kind)) {
      html += skiChecks(result);
    }
    // Return visit: what is new for this saved town since the last check on this device.
    var sinceKey = state.town ? C.cleanQuery(state.town) : '';
    if (html && sinceKey && !state.geo && result && /^(town|county|nearby)$/.test(result.kind)) {
      var entry = C.townEntry(myTowns, state.town);
      // Wait for the town list so the match is the same one the answer used.
      if (state.places && !(sinceKey in sinceShown)) {
        var ch = entry && entry.lastCheckedAt ? C.changeSince(state.town, state.data.reports || [], state.places, entry.lastCheckedAt, dataNow()) : null;
        sinceShown[sinceKey] = C.sinceText(ch);
        if (sinceShown[sinceKey]) track('Snow Towns Return Line', { status: ch.status });
        if (entry) { myTowns = C.markChecked(myTowns, state.town, state.data.generatedAt); writeTowns(myTowns); }
      }
      if (sinceShown[sinceKey]) html = '<p class="since-last">' + esc(sinceShown[sinceKey]) + '</p>' + html;
    }
    if (html && state.town && !state.geo) {
      html += '<p class="saved-note">' + (fromSaved ? 'Your saved town. ' : 'Saved on this device for your next visit. ') + '<button type="button" class="linkish" id="forgetTown">Forget</button></p>';
    }
    box.innerHTML = html;
    syncForecast(result);
    box.hidden = !html;
    share.hidden = !state.shareRow;
    renderMyTowns();
  }

  function renderMyTowns() {
    var el = $('myTowns');
    if (!el) return;
    var cur = state.town && !state.geo ? C.cleanQuery(state.town) : '';
    var others = myTowns.filter(function (x) { return C.cleanQuery(x.town) !== cur; });
    if (!others.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.innerHTML = '<span class="my-towns-label">My towns</span>' + myTowns.map(function (x) {
      var on = C.cleanQuery(x.town) === cur;
      return '<button type="button" class="my-town" data-my-town="' + esc(x.town) + '" aria-pressed="' + on + '">' + esc(x.town) + '</button>';
    }).join('') + '<button type="button" class="linkish" id="clearTowns">Clear my towns</button>';
    el.hidden = false;
  }

  function share() {
    checkFreshness();
    var r = state.shareRow;
    if (!r) return;
    var url = C.shareUrl(PAGE, { town: state.town || C.baseTown(r.place), window: state.window });
    var text = C.shareText(r);
    if (navigator.share) { navigator.share({ title: 'Michigan snow totals', text: text, url: url }).catch(function () {}); return; }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text + ' ' + url).then(function () { $('shareBtn').textContent = 'Copied to clipboard'; setTimeout(function () { $('shareBtn').textContent = 'Share this report'; }, 2500); });
    }
  }

  function syncUrl() {
    var u = new URL(location.href);
    ['town', 'window', 'region'].forEach(function (k) { u.searchParams.delete(k); });
    if (state.town) u.searchParams.set('town', state.town);
    if (state.window !== '24h') u.searchParams.set('window', state.window);
    if (state.region) u.searchParams.set('region', state.region);
    history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  }

  function render(fit) {
    reportDay = C.detroitDate(Date.now());
    checkFreshness();
    var d = state.data;
    if (!d || !d.ok || state.dataStale) { renderTown(fit); return; }
    var rows = visibleRows(), quiet = !(d.reports || []).length, mapRows = rows;
    var historical = quiet && !state.region && state.window !== 'yesterday' && d.lastSnow && Array.isArray(d.lastSnow.sameDay) && d.lastSnow.sameDay.length;
    if (historical) mapRows = d.lastSnow.sameDay;
    var lead = rows[0];
    $('live-title').textContent = lead ? 'Largest report · ' + C.inches(lead.inches) + ' at ' + place(lead) :
      'No reports for ' + regionLabel() + ' in this window';
    $('mapHeading').textContent = regionLabel().replace(/^the /, '') + ' · ' + windowLabel();
    var note = $('reportWindow');
    note.hidden = state.window !== 'yesterday';
    if (!note.hidden) note.textContent = 'Yesterday · ' + C.detroitDate(C.windowStart('yesterday', Date.now())) +
      ' · Midnight to midnight Eastern. Reports may span more than one day. Choose Since yesterday for this morning’s updates.';
    renderSummary(rows); renderStormPulse(rows); renderAlerts(); renderChips(); renderTable(rows); renderMap(mapRows, fit); renderSelectedReport(rows); renderTown(fit);
    if (!state.mapUnavailable) $('mapNote').textContent = historical
      ? 'Historical map: last archived report day, ' + C.when(d.lastSnow.reportedAt).replace(/,[^,]*$/, '') + '. Not current snowfall.'
      : rows.length ? 'Each dot is one official report, larger and darker for more snow. Tap a dot for the time, source and remark.'
      : 'No reports in the selected region and time window. Actual snowfall is unknown.';
    var checked = C.when(d.generatedAt) + ' ET';
    if (d.snapshot) {
      var notice = document.createElement('strong');
      notice.textContent = 'Saved reports from ' + checked + '. Newer reports may be missing. ';
      $('snowSummary').prepend(notice);
      addRefresh($('snowSummary'));
    }
    var source = d.reportSource === 'bulk' ? 'the Iowa Environmental Mesonet backup export' : 'the Iowa Environmental Mesonet archive';
    $('snowStamp').textContent = 'Checked ' + checked + '. NWS Local Storm Reports via ' + source + '. ' +
      ((d.errors || []).indexOf('winter-alerts') >= 0 ? 'The NWS alert check is unavailable.' : 'Alert source is api.weather.gov.');
    document.querySelectorAll('.windows button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-window') === state.window)); });
    syncUrl();
  }

  // ---- Season ----
  // A positive, dated station observation establishes that snow has fallen.
  // Missing station rows, truncated daily series and missing values cannot establish zero.
  function seasonFirstAnswer(packet, fresh) {
    if (!fresh || !packet || packet.ok !== true || !packet.season) return 'Current-season snowfall evidence is unavailable or outdated.';
    var cur = packet.season;
    function validDate(d) {
      if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
      var t = Date.parse(d + 'T00:00:00Z');
      return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
    }
    if (!validDate(cur.start) || !validDate(cur.through) || cur.start > cur.through ||
        !Array.isArray(cur.stations) || !cur.stations.length) return 'Current-season station evidence is unavailable.';
    var candidates = cur.stations.filter(function (st) {
      return st && typeof st.name === 'string' && st.name.trim() && st.first &&
        validDate(st.first.date) && st.first.date >= cur.start && st.first.date <= cur.through &&
        Number.isFinite(st.first.inches) && st.first.inches >= 0.1 &&
        Number.isFinite(st.total) && st.total >= st.first.inches;
    }).sort(function (a, b) { return a.first.date.localeCompare(b.first.date) || b.first.inches - a.first.inches; });
    if (candidates.length) {
      var st = candidates[0];
      function readable(d) {
        return new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      }
      return 'Yes. ' + st.name + ' reported ' + st.first.inches.toFixed(1) + ' in. on ' + readable(st.first.date) +
        '. That’s the earliest measurable snow in the available station records through ' + readable(cur.through) + '.';
    }
    return 'Measurable snowfall is not established by the available station records through ' + cur.through +
      '. Missing or incomplete reports cannot prove that no snow fell.';
  }

  function renderSeason() {
    var s = state.season; if (!s) return;
    var answer = seasonFirstAnswer(s, !seasonExpired && seasonIsFresh(s));
    $('seasonFirstAnswer').textContent = answer;
    var cur = s.season, sum = $('seasonSummary'), box = $('seasonCurrent'), last = $('lastSeasonBox'), liveBars = $('seasonLiveBars');
    var regionFilter = function (st) { return C.matchesRegion(state.region, st.region); };
    document.querySelectorAll('#lastSeasonTable tbody tr').forEach(function (tr) { tr.hidden = !regionFilter({ region: tr.getAttribute('data-region') }); });
    if (seasonExpired || !seasonIsFresh(s)) {
      if (liveBars) liveBars.hidden = true;
      box.hidden = true;
      sum.textContent = s.ok !== true
        ? 'Current-season station data is unavailable. Last winter\'s historical figures remain below.'
        : 'The current-season station report is outside the 36 hours freshness limit or its check time is invalid. Updated season comparisons are paused; last winter\'s historical figures remain below.';
      addRefresh(sum);
      last.open = true;
      return;
    }
    if (!cur) { if (liveBars) liveBars.hidden = true; sum.textContent = 'This season\'s station data did not load just now. Last winter\'s final totals are below.'; return; }
    var through = C.when(cur.through + 'T16:00:00Z').replace(/,[^,]*$/, '');
    if (!cur.anySnow) {
      if (liveBars) liveBars.hidden = true;
      sum.textContent = answer + ' Historical first-snow dates and last winter\'s final totals are below.';
      box.hidden = true; last.open = true;
      return;
    }
    var f = cur.firstOfSeason;
    sum.innerHTML = cur.label + ' season through ' + esc(through) + '.' + (f ? ' First measurable snow: <strong>' + esc(C.inches(f.inches)) + ' at ' + esc(f.station) + '</strong> on ' + esc(C.when(f.date + 'T16:00:00Z').replace(/,[^,]*$/, '')) + '.' : '');
    var rows = cur.stations.filter(regionFilter).sort(function (a, b) { return b.total - a.total; });
    if (liveBars) {
      var complete = rows.filter(function (st) { return Number.isFinite(st.total) && st.total >= 0 && st.complete === true && Number.isFinite(st.pctOfNormal) && Number.isFinite(st.normal) && st.normal >= 2; }).slice(0, 5);
      liveBars.hidden = !complete.length;
      liveBars.innerHTML = complete.length ? '<h3>Current season against normal</h3>' +
        '<p>Percent of each station\'s normal through ' + esc(through) + '. The reference line is 100%; bars are capped at 200% on this visual scale, with exact values labeled.</p>' +
        complete.map(function (st) {
          var percent = Math.max(0, Number(st.pctOfNormal));
          var width = (Math.min(200, percent) / 2).toFixed(1);
          return '<div class="comparison"><strong>' + esc(st.name) + '</strong><span class="value">' + esc(percent) + '% <small>' +
            esc(st.total.toFixed(1)) + ' vs ' + esc(st.normal.toFixed(1)) + ' in</small></span>' +
            '<div class="comparison-track" style="--bar:' + width + '%" role="img" aria-label="' +
            esc(st.name) + ': ' + esc(st.total.toFixed(1)) + ' inches, ' + esc(percent) +
            ' percent of ' + esc(st.normal.toFixed(1)) + ' inches normal to date"></div></div>';
        }).join('') + '<p class="season-bar-key">0 to 200% of normal; see the station table for every report.</p>' : '';
    }

    $('seasonCaption').textContent = cur.label + ' season so far, ' + regionLabel();
    $('seasonTable').querySelector('tbody').innerHTML = rows.map(function (st) {
      var validTotal = Number.isFinite(st.total) && st.total >= 0;
      var pct = validTotal && st.complete === true && Number.isFinite(st.pctOfNormal) ? st.pctOfNormal + '%' + (st.missing ? '<span class="rm">' + esc(st.missing) + ' d missing</span>' : '') : esc(st.pctNote || 'n/a');
      var first = validTotal && st.first ? C.when(st.first.date + 'T16:00:00Z').replace(/^\w+, /, '').replace(/,[^,]*$/, '') : validTotal && st.complete === true && st.missing === 0 ? 'not yet' : 'unknown';
      return '<tr><td>' + esc(st.name) + '</td><td class="in">' + (validTotal ? esc(st.total.toFixed(1)) + (st.complete !== true || st.missing !== 0 ? '<span class="rm">incomplete or unverified</span>' : '') : 'unknown') + '</td><td>' + (Number.isFinite(st.normal) ? esc(st.normal.toFixed(1)) : 'n/a') + '</td><td>' + pct + '</td><td>' + esc(first) +
        (st.firstSnowNormal ? '<span class="rm">median ' + esc(st.firstSnowNormal) + '</span>' : '') + '</td></tr>';
    }).join('');
    box.hidden = false; last.open = false;
  }

  // Show the answer after an explicit search, without moving the page on restore.
  function showTownAnswer() {
    render(false);
    var box = $('townResult');
    if (!box.hidden && box.getBoundingClientRect().top > window.innerHeight * 0.55) {
      box.focus({preventScroll:true});
      box.scrollIntoView({block:'start'});
    }
  }

  // ---- Events ----
  document.querySelectorAll('.windows button').forEach(function (b) {
    b.addEventListener('click', function () { state.selectedReportKey = ''; state.window = b.getAttribute('data-window'); state.windowChosen = true; measureForecast('snow_report_window', { period: state.window }); state.tableLimit = TABLE_STEP; render(true); });
  });
  $('stormPulse').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-pulse-rank]'); if (!b) return;
    var index = Number(b.getAttribute('data-pulse-rank'));
    var rows = visibleRows();
    if (!Number.isInteger(index) || index < 0 || index >= Math.min(rows.length, 3)) return;
    selectReport(rows[index], false);
  });
  $('regionChips').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.selectedReportKey = ''; state.region = b.getAttribute('data-region') || null; state.tableLimit = TABLE_STEP; render(true); renderSeason(); renderOutlook();
  });
  $('showAll').addEventListener('click', function () { checkFreshness(); if (state.dataStale) return; state.tableLimit = 100000; renderTable(visibleRows()); });
  $('townForm').addEventListener('submit', function (e) {
    e.preventDefault();
    state.town = $('townSearch').value.trim().slice(0, 60); state.geo = null; fromSaved = false;
    rememberTown(state.town);
    loadPlaces().then(showTownAnswer);
  });
  $('townSearch').addEventListener('focus', loadPlaces, { once: true });
  $('nearMe').addEventListener('click', function () {
    if (!navigator.geolocation) { $('townResult').hidden = false; $('townResult').textContent = 'This browser cannot share its location. Type a town instead.'; return; }
    $('nearMe').textContent = 'Locating';
    navigator.geolocation.getCurrentPosition(function (pos) {
      $('nearMe').textContent = 'Near me';
      state.geo = { lat: pos.coords.latitude, lon: pos.coords.longitude }; state.town = ''; $('townSearch').value = '';
      render(false);
    }, function () {
      $('nearMe').textContent = 'Near me';
      $('townResult').hidden = false; $('townResult').textContent = 'Location was not shared. Type a town instead.';
    }, { timeout: 10000, maximumAge: 600000 });
  });
  $('shareBtn').addEventListener('click', share);
  $('townResult').addEventListener('click', function (e) {
    var next = e.target.closest('a[data-growth-cta]');
    if (next && next.closest('.town-forecast')) measureForecast('snow_town_forecast_open', { destination: next.getAttribute('data-growth-cta') });
    var ski = e.target.closest('a[data-ski-check]');
    if (ski && !e.defaultPrevented) {
      track('Snow Town Ski Check', { type: ski.getAttribute('data-ski-check') });
      return;
    }
    if (e.target.id === 'forgetTown') { myTowns = C.removeTown(myTowns, state.town); writeTowns(myTowns); saveTown(''); state.town = ''; fromSaved = false; $('townSearch').value = ''; render(false); return; }
    var b = e.target.closest('button[data-town]'); if (!b) return;
    $('townSearch').value = b.getAttribute('data-town'); state.town = b.getAttribute('data-town').replace(/ Township,.*$/, ''); state.geo = null; fromSaved = false; rememberTown(state.town); render(false);
  });

  var myTownsEl = $('myTowns');
  if (myTownsEl) myTownsEl.addEventListener('click', function (e) {
    if (e.target.id === 'clearTowns') { myTowns = []; writeTowns(myTowns); saveTown(''); renderMyTowns(); return; }
    var b = e.target.closest('button[data-my-town]'); if (!b) return;
    var t = b.getAttribute('data-my-town');
    $('townSearch').value = t; state.town = t; state.geo = null; fromSaved = true; saveTown(t);
    track('Snow Towns Switch');
    loadPlaces().then(showTownAnswer);
  });

  // Browser suspension can delay timers. Recheck immediately when a tab returns.
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkFreshness(); });
  window.addEventListener('focus', checkFreshness);
  window.addEventListener('pageshow', checkFreshness);

  // ---- Load ----
  if (state.town) {
    $('townSearch').value = state.town;
    loadPlaces().then(function () {
      if (!state.data || !state.data.ok || state.dataStale) renderTown(true);
    });
  }
  fetch('/api/michigan-snow-totals', { headers: { Accept: 'application/json' } })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      state.reportsPending = false;
      state.data = d;
      if (!d.ok) { $('snowSummary').textContent = 'The NWS snow report archive did not respond. Actual snowfall is unknown.'; addRefresh($('snowSummary')); mapFallback(); renderTown(); return; }
      if (olderThan(d.generatedAt, 2)) { expireReports(); checkFreshness(); return; }
      scheduleFreshness();
      // Open on the shortest window that has snow, so a quiet day still shows the latest storm.
      if (!state.windowChosen) {
        var first = C.WINDOWS.filter(function (k) { return d.windows[k] && d.windows[k].placeCount; })[0];
        if (first) state.window = first;
      }
      if (state.places) fillTownList();
      (state.town ? loadPlaces() : Promise.resolve()).then(function () { render(Boolean(state.region)); });
    })
    .catch(function () { state.reportsPending = false; $('snowSummary').textContent = 'Snow reports did not load just now. Actual snowfall is unknown.'; addRefresh($('snowSummary')); mapFallback(); renderTown(); });
  fetch('/api/michigan-snow-totals?view=season', { headers: { Accept: 'application/json' } })
    .then(function (r) { return r.json(); })
    .then(function (s) { state.season = s; seasonExpired = !seasonIsFresh(s); renderSeason(); if (state.data) renderTown(); checkFreshness(); })
    .catch(function () { $('seasonFirstAnswer').textContent = 'Current-season station data did not load.'; $('seasonSummary').textContent = 'Current season station data did not load. Last winter\'s final totals remain available below.'; });
  fetch('/api/michigan-snow-totals?view=outlook', { headers: { Accept: 'application/json' } })
    .then(function (r) { return r.json(); })
    .then(function (v) {
      state.outlook = v;
      try { state.outlookGrid = v && v.available && O ? O.decodePayload(v.outlook) : null; } catch (_) { state.outlookGrid = null; }
      // Add the outlook line to an open town answer without moving the map.
      renderOutlook(); outlookShown = outlookReady();
      if (state.data && outlookShown) renderTown(true);
      scheduleFreshness();
    })
    .catch(function () { state.outlook = null; renderOutlook(); });
})();
