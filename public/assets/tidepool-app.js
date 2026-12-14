(function () {
  'use strict';

  var PLACE_NOTES = {
    'la-jolla-cove': 'At La Jolla’s Shell Beach and Dike Rock, carved sandstone shelves stay underwater until the tide drops near +0.8 ft. On minus tides, emerald surf grass parts to show green anemones, purple urchins, and small octopuses tucked under ledges. Step on bare tan sandstone, never the dark mussel beds.',
    'acadia-bar-island': 'Bar Island’s natural gravel bar connects downtown Bar Harbor to the island for roughly three hours around low tide. Atlantic water rises fast here — over ten feet in six hours — and vehicles parked too long on the gravel bar are stranded every summer. Start walking back well before the turn-back time.',
    'crystal-cove': 'Reef Point and Treasure Island in Laguna Beach open clean rock ledges below +0.8 ft MLLW. Look inside shaded crevices for chestnut cowries and sea hares, and stay clear of slick green algae on the seaward side where south swells break unexpectedly.',
    'fitzgerald-marine': 'Fitzgerald’s broad shale reef at Moss Beach is one of California’s richest intertidal flats, and also one of its slipperiest. Keep a wide quiet buffer from harbor seals resting on the outer rocks, and keep one eye on long-period Pacific sets.',
    'natural-bridges': 'Monterey Bay’s cold upwelling feeds dense kelp-fringed mudstone pools at Natural Bridges and Point Pinos. Morning fog often lingers over the reef; minus tides under 0.0 ft expose giant green anemones and ochre sea stars along the outer rim.',
    'morro-bay-cayucos': 'Corallina Cove and the Cayucos benches drain into calm pocket pools below +0.9 ft. Northwest swells can push water half a foot higher than the paper chart predicts, so check the live surge anomaly before driving out.',
    'cannon-beach-haystack': 'Haystack Rock’s marine garden opens on dry sand around its base below +1.2 ft MLLW, revealing vibrant sea stars and nudibranchs while tufted puffins nest on the grassy upper slopes in spring and summer. Never climb the rock itself, and leave the base before incoming surge fills the seaward channel.',
    'cape-perpetua-thors-well': 'Black volcanic basalt shelves around Devil’s Churn and Cook’s Chasm hold deep pocket pools at low water — while Thor’s Well puts on its dramatic spouting show about an hour before high tide. Long-period Oregon sneaker waves sweep these benches with no warning; stay well back from wet black rock.',
    'sunset-bay-coos': 'Sheltered inside a tight sandstone cove, Sunset Bay stays calmer than open Oregon headlands when northwest swell builds. Low tide exposes broad golden benches lined with anemones and shore crabs.',
    'ruby-beach-olympic': 'Along Olympic’s wild coast, sea stacks rise out of driftwood-strewn cobblestone beaches and the Hole-in-the-Wall arch at Rialto only opens safely below +2.0 ft. Headlands cut off hikers quickly on the incoming flood — treat the turn-back cutoff as hard.',
    'shi-shi-neah': 'Point of the Arches reveals dozens of sculpted sea stacks and deep kelp-ringed pools during minus tides. The approach crosses Makah Reservation land (recreation permit required) and muddy forest boardwalks.',
    'puget-sound-edmonds': 'Because Puget Sound swings twelve feet or more between tides, spring and summer minus tides drop two to three feet below average low water right in the middle of the afternoon, exposing moon snails, sand dollars, and giant red rock crabs along Edmonds and Alki.',
    'mendocino-glass': 'Cold, fog-cooled basalt coves around Mendocino and Fort Bragg open below +1.0 ft. Keep children away from outer surge channels — Mendocino’s steep offshore shelf funnels big swell energy straight onto flat ledges.',
    'brewster-flats': 'Cape Cod Bay drains out more than a mile at low tide on Brewster Flats, turning the seafloor into rippled warm sandbars dotted with hermit crabs and moon snails. Because the flat is so wide, the incoming Atlantic tide races across ankle-deep channels faster than people expect.',
    'cape-disappointment': 'Near the Columbia River bar, ocean swell and river outflow routinely add half a foot or more of live surge onto the astronomical chart. Watch the live anomaly before stepping out onto basalt benches.',
    'seward-resurrection': 'Glacial-fed Resurrection Bay swings more than eleven feet each cycle, uncovering dark silt flats and barnacle-crusted cobbles fast. Cold Alaskan water and deep mud demand sturdy boots and an early turn-back.',
  };

  var state = { spotId: 'la-jolla-cove', data: null, scrubIdx: 0 };
  var els = {
    card: document.getElementById('tpLiveCard'),
    spot: document.getElementById('tpSpot'),
    cycleBadge: document.getElementById('tpCycleBadge'),
    eyebrow: document.getElementById('tpEyebrow'),
    plain: document.getElementById('tpPlain'),
    headline: document.getElementById('tpHeadline'),
    sub: document.getElementById('tpSub'),
    delta: document.getElementById('tpDelta'),
    facts: document.getElementById('tpFacts'),
    fresh: document.getElementById('tpFresh'),
    err: document.getElementById('tpErr'),
    save: document.getElementById('tpSave'),
    ics: document.getElementById('tpIcs'),
    authLink: document.getElementById('tpAuthLink'),
    refresh: document.getElementById('tpRefresh'),
    saved: document.getElementById('tpSaved'),
    placeStory: document.getElementById('tpPlaceStory'),
    hourStrip: document.getElementById('tpHourStrip'),
    waveSvg: document.getElementById('tpWaveSvg'),
    scrub: document.getElementById('tpScrub'),
    scrubOut: document.getElementById('tpScrubOut'),
    zonesGrid: document.getElementById('tpZonesGrid'),
    calGrid: document.getElementById('tpCalGrid'),
    srcMeta: document.getElementById('tpSrcMeta'),
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function fmtHourShort(h) {
    var r = Math.floor(h) % 24;
    if (r === 0) return '12a';
    if (r === 12) return '12p';
    return r > 12 ? (r - 12) + 'p' : r + 'a';
  }

  function fmtHourFull(h) {
    var r = Math.floor(h) % 24;
    var ampm = r >= 12 ? 'PM' : 'AM';
    var h12 = r % 12 || 12;
    return h12 + ':00 ' + ampm;
  }

  function fmtDayLabel(dateStr) {
    var parts = String(dateStr || '').split('-');
    if (parts.length !== 3) return dateStr || '';
    var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12));
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  function syncQuickPills() {
    document.querySelectorAll('[data-tp-quick]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-tp-quick') === state.spotId ? 'true' : 'false');
    });
  }

  function renderSaved() {
    if (!window.FieldStateKit) return;
    var items = window.FieldStateKit.readSaved('tidepool');
    if (!items.length) { els.saved.innerHTML = ''; return; }
    els.saved.innerHTML = items.map(function (it) {
      return '<span class="saved-chip"><button type="button" data-open="' + esc(it.id) + '">' + esc(it.label) + '</button>'
        + '<button type="button" data-rm="' + esc(it.id) + '" aria-label="Remove ' + esc(it.label) + '">&times;</button></span>';
    }).join('');
    els.saved.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () { selectSpot(b.getAttribute('data-open')); });
    });
    els.saved.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () {
        var next = window.FieldStateKit.readSaved('tidepool').filter(function (x) { return x.id !== b.getAttribute('data-rm'); });
        window.FieldStateKit.writeSaved('tidepool', next);
        renderSaved();
      });
    });
  }

  function renderZones(pt, d) {
    var ft = pt.adjFt;
    var exp = d.exposeFt;
    var prime = d.primeFt;
    var zones = [
      {
        name: 'High Splash Shelf',
        thresh: exp + 1.5,
        life: 'Acorn barnacles, periwinkles, and shore crabs along the upper rock line.',
      },
      {
        name: 'Mid Intertidal Ledge',
        thresh: exp,
        life: 'Mussel beds, gooseneck barnacles, hermit crabs, and chitons begin uncovering.',
      },
      {
        name: 'Low Reef Pools',
        thresh: (exp + prime) / 2,
        life: 'Ochre sea stars, giant green anemones, purple urchins, and kelp-fringed pockets.',
      },
      {
        name: 'Minus-Tide Subtidal Rim',
        thresh: prime,
        life: 'Deepest pools: nudibranchs, small octopuses, sea hares, and exposed archways.',
      },
    ];
    els.zonesGrid.innerHTML = zones.map(function (z) {
      var open = ft <= z.thresh;
      var cls = open ? 'tp-zone-card uncovered' : 'tp-zone-card';
      var lbl = open ? (pt.isDaylight ? 'Uncovered in daylight' : 'Uncovered (dark)') : 'Underwater';
      return '<div class="' + cls + '"><span class="tp-zone-state">' + lbl + '</span><strong>' + z.name + '</strong><p>' + z.life + '</p></div>';
    }).join('');
  }

  function renderWaveSvg(d) {
    var curve = d.curve || [];
    if (!curve.length) return;
    var W = 680, H = 205, pL = 44, pR = 16, pT = 18, pB = 30;
    var allV = curve.map(function (c) { return c.adjFt; }).concat(curve.map(function (c) { return c.predFt; }), [d.exposeFt, d.primeFt]);
    var minV = Math.min.apply(null, allV) - 0.6;
    var maxV = Math.max.apply(null, allV) + 0.6;
    var span = Math.max(2, maxV - minV);
    function xOf(i) { return pL + (i / Math.max(1, curve.length - 1)) * (W - pL - pR); }
    function yOf(v) { return pT + (1 - (v - minV) / span) * (H - pT - pB); }

    var nightRects = '';
    curve.forEach(function (c, i) {
      if (!c.isDaylight) {
        var x1 = xOf(i);
        var x2 = i < curve.length - 1 ? xOf(i + 1) : W - pR;
        nightRects += '<rect x="' + x1.toFixed(1) + '" y="' + pT + '" width="' + Math.max(2, x2 - x1).toFixed(1) + '" height="' + (H - pT - pB) + '" fill="#1e2a30" opacity="0.09"/>';
      }
    });

    var yExp = yOf(d.exposeFt);
    var predD = curve.map(function (c, i) { return (i ? 'L' : 'M') + xOf(i).toFixed(1) + ',' + yOf(c.predFt).toFixed(1); }).join(' ');
    var adjD = curve.map(function (c, i) { return (i ? 'L' : 'M') + xOf(i).toFixed(1) + ',' + yOf(c.adjFt).toFixed(1); }).join(' ');

    var idx = Math.max(0, Math.min(curve.length - 1, state.scrubIdx));
    var cur = curve[idx];
    var cx = xOf(idx), cy = yOf(cur.adjFt);

    var ticks = [0, 12, 24, 36, 47].filter(function (i) { return i < curve.length; }).map(function (i) {
      var lbl = (i === 0 ? 'Now' : fmtHourShort(curve[i].hour));
      return '<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#5a665f" font-weight="600">' + lbl + '</text>';
    }).join('');

    var yLabels = [maxV - 0.3, d.exposeFt, minV + 0.3].map(function (v) {
      return '<text x="' + (pL - 6) + '" y="' + (yOf(v) + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#5a665f">' + v.toFixed(1) + 'ft</text>';
    }).join('');

    els.waveSvg.innerHTML =
      '<rect x="' + pL + '" y="' + pT + '" width="' + (W - pL - pR) + '" height="' + (H - pT - pB) + '" fill="#ffffff" stroke="#e2e7e4"/>'
      + '<rect x="' + pL + '" y="' + yExp.toFixed(1) + '" width="' + (W - pL - pR) + '" height="' + Math.max(0, (H - pB) - yExp).toFixed(1) + '" fill="#185753" opacity="0.10"/>'
      + nightRects
      + '<line x1="' + pL + '" y1="' + yExp.toFixed(1) + '" x2="' + (W - pR) + '" y2="' + yExp.toFixed(1) + '" stroke="#185753" stroke-width="1.5" stroke-dasharray="5 4"/>'
      + '<text x="' + (W - pR - 4) + '" y="' + Math.max(pT + 12, yExp - 5).toFixed(1) + '" text-anchor="end" font-size="11" font-weight="700" fill="#185753">Reef opens below ' + d.exposeFt.toFixed(1) + ' ft</text>'
      + '<path d="' + predD + '" fill="none" stroke="#9aa7a2" stroke-width="1.8" stroke-dasharray="4 3"/>'
      + '<path d="' + adjD + '" fill="none" stroke="#185753" stroke-width="3" stroke-linejoin="round"/>'
      + '<line x1="' + cx.toFixed(1) + '" y1="' + pT + '" x2="' + cx.toFixed(1) + '" y2="' + (H - pB) + '" stroke="#9a5319" stroke-width="1.5" stroke-dasharray="3 3"/>'
      + '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="6" fill="#9a5319" stroke="#fff" stroke-width="2"/>'
      + yLabels + ticks;

    var statusText = !cur.isDaylight
      ? 'Dark (' + cur.adjFt.toFixed(1) + ' ft)'
      : cur.prime ? 'Prime daylight minus (' + cur.adjFt.toFixed(1) + ' ft)'
        : cur.exposed ? 'Exposed in daylight (' + cur.adjFt.toFixed(1) + ' ft)'
          : 'Submerged (' + cur.adjFt.toFixed(1) + ' ft)';
    els.scrubOut.textContent = fmtDayLabel(cur.date) + ' · ' + fmtHourFull(cur.hour) + ' — ' + statusText;
    renderZones(cur, d);
  }

  function renderHourStrip(d) {
    var curve = d.curve || [];
    els.hourStrip.innerHTML = curve.map(function (pt, idx) {
      var cls = !pt.isDaylight ? 'dark' : pt.prime ? 'prime' : pt.exposed ? 'open' : 'wet';
      var pressed = idx === state.scrubIdx ? 'true' : 'false';
      var ht = (pt.adjFt >= 0 ? '+' : '') + pt.adjFt.toFixed(1);
      return '<button type="button" class="tp-hblock ' + cls + '" data-tp-hr="' + idx + '" aria-pressed="' + pressed + '" title="' + esc(fmtDayLabel(pt.date) + ' ' + fmtHourFull(pt.hour) + ': ' + ht + ' ft') + '">'
        + fmtHourShort(pt.hour) + '<span>' + ht + '</span></button>';
    }).join('');

    els.hourStrip.querySelectorAll('[data-tp-hr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.scrubIdx = Number(btn.getAttribute('data-tp-hr')) || 0;
        els.scrub.value = String(state.scrubIdx);
        updateScrubSelection();
      });
    });
  }

  function updateScrubSelection() {
    if (!state.data) return;
    els.hourStrip.querySelectorAll('[data-tp-hr]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', Number(btn.getAttribute('data-tp-hr')) === state.scrubIdx ? 'true' : 'false');
    });
    renderWaveSvg(state.data);
  }

  function render(d) {
    state.data = d;
    var curve = d.curve || [];
    // Default scrubber to the current or first exposed daylight hour if available
    var firstOpen = curve.findIndex(function (c) { return c.isDaylight && c.exposed; });
    state.scrubIdx = firstOpen >= 0 ? firstOpen : 0;
    els.scrub.max = String(Math.max(0, curve.length - 1));
    els.scrub.value = String(state.scrubIdx);

    var uiState = d.status === 'GO' ? 'go' : d.status === 'NO-GO' ? 'stop' : 'verify';
    els.card.setAttribute('data-state', uiState);

    els.cycleBadge.textContent = d.tideClass || 'Tidal cycle';
    els.cycleBadge.className = 'tp-cycle-badge' + (/KING|SPRING/i.test(d.tideClass || '') ? ' king' : '');

    els.eyebrow.textContent = d.name + ' · NOAA station ' + d.station;
    if (d.status === 'GO') {
      els.plain.textContent = d.nextWindow ? ('Daylight window open — plan to turn back before ' + d.nextWindow.turnBackBy) : 'Good daylight low-tide exposure ahead';
    } else if (d.status === 'NO-GO') {
      els.plain.textContent = 'No daylight reef opening in the next 48 hours — check the 14-day almanac below';
    } else {
      els.plain.textContent = d.nextWindow ? ('Moderate opening — aim for ' + d.nextWindow.start + ' to ' + d.nextWindow.turnBackBy) : 'Marginal surge-adjusted low tide';
    }
    els.headline.textContent = d.headline;

    var anom = Number(d.anomalyFt || 0);
    var anomStr = (anom >= 0 ? '+' : '') + anom.toFixed(2) + ' ft';
    var anomNote = anom >= 0.35
      ? 'Ocean water is running ' + anomStr + ' above the paper tide chart right now, which trims exposed ledge time.'
      : anom <= -0.25
        ? 'Ocean water is running ' + anomStr + ' below the paper tide chart right now, giving a little extra reef clearance.'
        : 'Live ocean height is tracking closely (' + anomStr + ') to the astronomical chart.';
    els.sub.textContent = anomNote;

    if (window.FieldStateKit) {
      var dl = window.FieldStateKit.recordAndReadDelta('tidepool', d.spotId, anom, 'ft surge');
      if (dl) { els.delta.hidden = false; els.delta.textContent = dl.text; } else { els.delta.hidden = true; }
    }

    var winTxt = d.nextWindow ? (d.nextWindow.start + ' – ' + d.nextWindow.turnBackBy) : 'None in 48h';
    var winSub = d.nextWindow ? ('Lowest: ' + d.nextWindow.minAdjFt.toFixed(1) + ' ft · ' + fmtDayLabel(d.nextWindow.date)) : 'See 14-day dates below';
    var wtTxt = d.waterTempF != null ? (d.waterTempF.toFixed(1) + '°F') : 'Sensor offline';

    els.facts.innerHTML =
      '<div class="fact"><span>Live surge vs chart</span><strong>' + esc(anomStr) + '</strong><small>' + (d.observedFt != null ? ('Observed: ' + d.observedFt.toFixed(2) + ' ft MLLW') : 'Predicted curve') + '</small></div>'
      + '<div class="fact"><span>Next daylight window</span><strong>' + esc(winTxt) + '</strong><small>' + esc(winSub) + '</small></div>'
      + '<div class="fact"><span>Reef opens below</span><strong>' + esc((d.exposeFt >= 0 ? '+' : '') + d.exposeFt.toFixed(1) + ' ft') + '</strong><small>Prime below ' + esc((d.primeFt >= 0 ? '+' : '') + d.primeFt.toFixed(1) + ' ft') + '</small></div>'
      + '<div class="fact"><span>Daylight &amp; sea temp</span><strong>' + esc((d.sunrise || '—') + ' – ' + (d.sunset || '—')) + '</strong><small>Water: ' + esc(wtTxt) + '</small></div>';

    els.fresh.textContent = 'Live NOAA CO-OPS observation: ' + (d.observedAt || 'current') + ' (station ' + d.station + ')';
    els.authLink.href = d.authorityUrl || ('https://tidesandcurrents.noaa.gov/stationhome.html?id=' + d.station);
    if (els.srcMeta) {
      els.srcMeta.textContent = 'NOAA CO-OPS station ' + d.station + ' · live water level & 14-day MLLW predictions (' + (d.observedAt || 'live') + ')';
    }

    els.placeStory.innerHTML = '<strong>Field note for ' + esc(d.name) + ':</strong> ' + esc(PLACE_NOTES[d.spotId] || d.note || '');

    renderHourStrip(d);
    renderWaveSvg(d);

    var cal = d.calendar || [];
    if (!cal.length) {
      els.calGrid.innerHTML = '<p class="method-note">No daylight low tides fall below this reef’s exposure threshold in the next 14 days — check back near the next full or new moon spring cycle.</p>';
    } else {
      els.calGrid.innerHTML = cal.map(function (c) {
        var isPrime = c.tier === 'PRIME MINUS';
        return '<div class="tp-day-card' + (isPrime ? ' prime' : '') + '">'
          + '<div class="tp-day-date">' + esc(fmtDayLabel(c.date)) + '</div>'
          + '<div class="tp-day-time">' + esc(c.time) + '</div>'
          + '<div class="tp-day-ht">' + esc((c.predictedFt >= 0 ? '+' : '') + c.predictedFt.toFixed(2) + ' ft MLLW') + '</div>'
          + '<span class="tp-day-tag">' + (isPrime ? 'Prime minus tide' : 'Daylight exposed') + '</span></div>';
      }).join('');
    }
  }

  async function loadSpot(id) {
    els.err.hidden = true;
    els.fresh.textContent = 'Fetching live NOAA CO-OPS tide & surge data…';
    try {
      var res = await fetch('/api/fieldstate-live?domain=tidepool&id=' + encodeURIComponent(id), { cache: 'no-store' });
      var json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || ('HTTP ' + res.status));
      render(json);
    } catch (e) {
      els.err.hidden = false;
      els.err.textContent = 'Could not load live NOAA station right now (' + e.message + '). Use the official NOAA station link or try refreshing in a moment.';
    }
  }

  function selectSpot(id) {
    state.spotId = id;
    if (els.spot.value !== id) els.spot.value = id;
    syncQuickPills();
    try {
      var u = new URL(location.href);
      u.searchParams.set('spot', id);
      history.replaceState(null, '', u);
    } catch (_) {}
    loadSpot(id);
  }

  document.querySelectorAll('[data-tp-quick]').forEach(function (btn) {
    btn.addEventListener('click', function () { selectSpot(btn.getAttribute('data-tp-quick')); });
  });
  els.spot.addEventListener('change', function () { selectSpot(els.spot.value); });
  els.scrub.addEventListener('input', function () {
    state.scrubIdx = Number(els.scrub.value) || 0;
    updateScrubSelection();
  });
  els.refresh.addEventListener('click', function () { loadSpot(state.spotId); });
  els.save.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var list = window.FieldStateKit.readSaved('tidepool').filter(function (x) { return x.id !== state.data.spotId; });
    list.unshift({ id: state.data.spotId, label: state.data.name });
    window.FieldStateKit.writeSaved('tidepool', list.slice(0, 5));
    renderSaved();
  });
  els.ics.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var w = state.data.nextWindow;
    var start = w && w.startT ? new Date(w.startT.replace(' ', 'T') + ':00') : new Date(Date.now() + 3600000);
    window.FieldStateKit.downloadIcs({
      filename: 'tidepool-' + state.data.spotId + '.ics',
      title: 'Tidepool Window: ' + state.data.name,
      description: state.data.headline + '. Turn back before incoming tide. ' + location.href,
      location: state.data.name,
      startDate: isNaN(start.getTime()) ? new Date(Date.now() + 3600000) : start,
      durationMinutes: 120,
    });
  });

  var qSpot = new URLSearchParams(location.search).get('spot');
  if (qSpot && Array.from(els.spot.options).some(function (o) { return o.value === qSpot; })) {
    state.spotId = qSpot;
    els.spot.value = qSpot;
  }
  syncQuickPills();
  renderSaved();
  loadSpot(state.spotId);
})();
