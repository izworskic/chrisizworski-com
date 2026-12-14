(function () {
  'use strict';

  var BEACH_NOTES = {
    'obx-corolla-4x4': {
      strict4wd: true,
      story: 'North of where NC-12 ends at Corolla, the beach itself is the road for eleven miles to the Virginia line. The softest, deepest sand sits right at the ramp entrance where dozens of trucks chew ruts — air down to 15–18 PSI before leaving pavement, stay clear of wild Spanish mustangs, and never drive onto the dune line.',
    },
    'obx-cape-hatteras': {
      strict4wd: true,
      story: 'Cape Hatteras has a steeper shingle profile than Corolla, which means waves climb fast on rising tides and narrow stretches near Oregon Inlet, Buxton, and Ramp 27 pinch first. NPS also closes ramps dynamically for piping plover and sea turtle nests — check the NPS ORV link before heading south.',
    },
    'assateague-osv': {
      strict4wd: true,
      story: 'Assateague’s OSV zone enforces a strict 145-vehicle active beach cap on the Maryland side and requires carrying a shovel, jack, board, tow strap, and tire gauge at the gate. Loose shell-sand pockets sit right behind the entry cut and swallow highway-pressure tires quickly.',
    },
    'daytona-new-smyrna': {
      strict4wd: false,
      story: 'Fine packed coquina sand makes Daytona and New Smyrna one of the few beaches where 2WD vehicles routinely drive inside marked lanes — until spring high tides or onshore wind setup flood the flats and Volusia County closes the gates. Soft sugar-sand pockets still linger around ramp transitions.',
    },
    'fort-fisher-freeman-nc': {
      strict4wd: true,
      story: 'Both Fort Fisher State Recreation Area and Freeman Park have deep, sugar-soft entry cuts that catch un-deflated trucks within fifty yards of the gate. Once past the cut, the lower bench firms up nicely around low water.',
    },
    'cape-cod-race-point': {
      strict4wd: true,
      story: 'Cape Cod’s ten-foot Atlantic tidal swing and coarse gravel-sand demand low tire pressure — 12 to 15 PSI is standard here. Upper beach tracks stay soft all day while spring high tides push surf close to the dune toe.',
    },
    'island-beach-nj': {
      strict4wd: true,
      story: 'Island Beach State Park allows 4x4 access for active surf anglers carrying a valid NJ Mobile Sportfishing Vehicle Permit. Steep winter-nourished berms can drop sharply at high water.',
    },
    'amelia-huguenot-fl': {
      strict4wd: false,
      story: 'Huguenot Memorial Park’s northern flats drain wide at low tide and flood fast from both the ocean and the St. Johns River inlet side on incoming spring water. Keep an eye behind you so tidal sloughs do not cut off your exit.',
    },
    'padre-island-tx': {
      strict4wd: false,
      story: 'The first five miles of Padre Island National Seashore are usually firm enough for careful 2WD cars in calm weather, but past Mile 5 ("Big Shell") deep loose shell and Gulf wind setup turn the corridor into strict 4WD country with zero cell signal.',
    },
    'crystal-beach-galveston-tx': {
      strict4wd: false,
      story: 'Bolivar Peninsula’s flat Gulf profile responds dramatically to sustained southeast winds, which regularly stack an extra foot of water across the driving lane right up to the dunes.',
    },
    'oceano-pismo-ca': {
      strict4wd: false,
      story: 'Oceano Dunes SVRA has firm highway-like wet sand near the entry, but soft wind-blown sand builds past Mile 1 and the Arroyo Grande Creek crossing deepens noticeably at high tide or after coastal rain.',
    },
    'long-beach-peninsula-wa': {
      strict4wd: false,
      story: 'Washington’s Long Beach Peninsula is an official 25 MPH state highway on broad, flat Pacific sand. Avoid driving over wet razor-clam beds, watch for massive rolling driftwood logs on high tides, and stay well clear of soft dry sand near approach roads.',
    },
  };

  var state = { spotId: 'obx-corolla-4x4', vehicle: '4wd', data: null, scrubIdx: 0 };
  var els = {
    card: document.getElementById('bxLiveCard'),
    spot: document.getElementById('bxSpot'),
    alert: document.getElementById('bxAlert'),
    vehWarn: document.getElementById('bxVehWarn'),
    eyebrow: document.getElementById('bxEyebrow'),
    plain: document.getElementById('bxPlain'),
    headline: document.getElementById('bxHeadline'),
    sub: document.getElementById('bxSub'),
    delta: document.getElementById('bxDelta'),
    facts: document.getElementById('bxFacts'),
    fresh: document.getElementById('bxFresh'),
    err: document.getElementById('bxErr'),
    save: document.getElementById('bxSave'),
    ics: document.getElementById('bxIcs'),
    authLink: document.getElementById('bxAuthLink'),
    refresh: document.getElementById('bxRefresh'),
    saved: document.getElementById('bxSaved'),
    placeStory: document.getElementById('bxPlaceStory'),
    hourStrip: document.getElementById('bxHourStrip'),
    xsecSvg: document.getElementById('bxXsecSvg'),
    scrub: document.getElementById('bxScrub'),
    scrubPill: document.getElementById('bxScrubPill'),
    psiStep: document.getElementById('bxPsiStep'),
    srcMeta: document.getElementById('bxSrcMeta'),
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
    return (r % 12 || 12) + ':00 ' + (r >= 12 ? 'PM' : 'AM');
  }

  function fmtDayLabel(dateStr) {
    var parts = String(dateStr || '').split('-');
    if (parts.length !== 3) return dateStr || '';
    var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12));
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  function syncQuickPills() {
    document.querySelectorAll('[data-bx-quick]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-bx-quick') === state.spotId ? 'true' : 'false');
    });
  }

  function renderSaved() {
    if (!window.FieldStateKit) return;
    var items = window.FieldStateKit.readSaved('beach-driving');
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
        var next = window.FieldStateKit.readSaved('beach-driving').filter(function (x) { return x.id !== b.getAttribute('data-rm'); });
        window.FieldStateKit.writeSaved('beach-driving', next);
        renderSaved();
      });
    });
  }

  function renderCrossSection(d) {
    var curve = d.curve || [];
    if (!curve.length) return;
    var idx = Math.max(0, Math.min(curve.length - 1, state.scrubIdx));
    var pt = curve[idx];
    var bench = pt.usableSandFt || 0;
    var W = 680, H = 195;

    // Dune occupies left 0..170; soft upper sand 170..265; usable hard-pack stretches from 265 toward ocean
    var waterX = Math.max(205, Math.min(595, 210 + (bench / 95) * 380));
    var waterFill = pt.state === 'OVERWASH' ? '#b33b3b' : pt.state === 'PINCH' ? '#c27824' : '#246c7d';
    var stateLbl = pt.state === 'OVERWASH' ? 'Overwash against dunes — do not drive'
      : pt.state === 'PINCH' ? ('Soft-sand pinch (~' + bench + ' ft bench)')
        : ('Firm hard-pack corridor (~' + bench + ' ft wide)');

    var truckX = Math.min(waterX - 58, 305);
    var showTruck = pt.state !== 'OVERWASH' && waterX > 255;

    els.xsecSvg.innerHTML =
      // Sky
      '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="#f4f8fa"/>'
      // Dune mound + grass
      + '<path d="M0,195 L0,76 Q55,46 112,72 Q155,95 190,118 L190,195 Z" fill="#d9c6a3"/>'
      + '<path d="M22,68 L28,50 L33,66 M45,58 L49,40 L56,57 M76,60 L82,42 L88,61 M102,68 L108,52 L114,70" fill="none" stroke="#4f744c" stroke-width="2.2" stroke-linecap="round"/>'
      + '<text x="16" y="106" font-size="11.5" font-weight="800" fill="#5b4933">PROTECTED DUNES</text>'
      + '<text x="16" y="121" font-size="10.5" fill="#6f5b43">Stay off vegetation</text>'
      // Beach sand slope
      + '<polygon points="180,118 ' + W + ',162 ' + W + ',195 180,195" fill="#e9dcc1"/>'
      // Soft sand near dune toe
      + '<polygon points="180,118 255,127 255,195 180,195" fill="#e1cfa9"/>'
      + '<text x="218" y="148" text-anchor="middle" font-size="10.5" font-weight="700" fill="#7d5c2b">Soft sand</text>'
      // Ocean water
      + '<polygon points="' + waterX.toFixed(0) + ',126 ' + W + ',126 ' + W + ',195 ' + waterX.toFixed(0) + ',195" fill="' + waterFill + '" opacity="0.82"/>'
      + '<path d="M' + waterX.toFixed(0) + ',126 Q' + (waterX + 26).toFixed(0) + ',119 ' + (waterX + 52).toFixed(0) + ',126 T' + (waterX + 104).toFixed(0) + ',126 T' + W + ',126" fill="none" stroke="#ffffff" stroke-width="2.5"/>'
      + '<text x="' + Math.min(W - 14, waterX + 16).toFixed(0) + '" y="156" font-size="12" font-weight="800" fill="#ffffff">SURF LINE</text>'
      + '<text x="' + Math.min(W - 14, waterX + 16).toFixed(0) + '" y="172" font-size="11" fill="#eef4f6">' + pt.adjFt.toFixed(1) + ' ft adj.</text>'
      // Width callout arrow
      + '<line x1="190" y1="86" x2="' + waterX.toFixed(0) + '" y2="86" stroke="#17211d" stroke-width="1.6" stroke-dasharray="4 3"/>'
      + '<circle cx="190" cy="86" r="3.5" fill="#17211d"/><circle cx="' + waterX.toFixed(0) + '" cy="86" r="3.5" fill="#17211d"/>'
      + '<text x="' + ((190 + waterX) / 2).toFixed(0) + '" y="76" text-anchor="middle" font-size="12.5" font-weight="800" fill="#17211d">' + esc(stateLbl) + '</text>'
      // Simple 4x4 silhouette when passable/pinch
      + (showTruck
        ? '<g transform="translate(' + truckX.toFixed(0) + ',108)">'
          + '<rect x="0" y="10" width="44" height="13" rx="3" fill="#2c3a35"/>'
          + '<path d="M8,10 L14,2 L32,2 L38,10 Z" fill="#465c53"/>'
          + '<circle cx="10" cy="24" r="6" fill="#17211d"/><circle cx="34" cy="24" r="6" fill="#17211d"/>'
          + '</g>'
        : '');

    els.scrubPill.textContent = fmtDayLabel(pt.date) + ' · ' + fmtHourFull(pt.hour) + ' — ' + pt.adjFt.toFixed(1) + ' ft (' + pt.state + ')';
  }

  function renderHourStrip(d) {
    var curve = d.curve || [];
    els.hourStrip.innerHTML = curve.map(function (pt, idx) {
      var cls = pt.state === 'OVERWASH' ? 'over' : pt.state === 'PINCH' ? 'pinch' : 'pass';
      var pressed = idx === state.scrubIdx ? 'true' : 'false';
      var tag = pt.state === 'OVERWASH' ? 'OVW' : pt.state === 'PINCH' ? 'PNC' : (pt.usableSandFt + 'ft');
      return '<button type="button" class="bx-hblock ' + cls + '" data-bx-hr="' + idx + '" aria-pressed="' + pressed + '">'
        + fmtHourShort(pt.hour) + '<span>' + tag + '</span></button>';
    }).join('');
    els.hourStrip.querySelectorAll('[data-bx-hr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.scrubIdx = Number(btn.getAttribute('data-bx-hr')) || 0;
        els.scrub.value = String(state.scrubIdx);
        els.hourStrip.querySelectorAll('[data-bx-hr]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-bx-hr')) === state.scrubIdx ? 'true' : 'false');
        });
        renderCrossSection(state.data);
      });
    });
  }

  function applyVehicleWarning(d) {
    var info = BEACH_NOTES[d.spotId] || { strict4wd: true };
    if (state.vehicle === '2wd' && info.strict4wd) {
      els.vehWarn.hidden = false;
      els.vehWarn.textContent = '2WD vehicles are NOT recommended on ' + d.name + ' — deep loose ramp sand traps two-wheel-drive cars quickly, and tow recoveries cost hundreds of dollars.';
    } else if (state.vehicle === 'awd' && info.strict4wd) {
      els.vehWarn.hidden = false;
      els.vehWarn.textContent = 'AWD crossover caution on ' + d.name + ': low ground clearance and lack of low-range gearing frequently cause belly high-centering and clutch overheating in deep ramp ruts.';
    } else if (state.vehicle === '2wd' && !info.strict4wd) {
      els.vehWarn.hidden = false;
      els.vehWarn.textContent = '2WD note: stay strictly on firm wet packed sand during low-tide windows; avoid soft dry sand near entry ramps or dune toes.';
    } else {
      els.vehWarn.hidden = true;
    }
  }

  function render(d) {
    state.data = d;
    var curve = d.curve || [];
    state.scrubIdx = 0;
    els.scrub.max = String(Math.max(0, curve.length - 1));
    els.scrub.value = '0';

    var info = BEACH_NOTES[d.spotId] || { strict4wd: true, story: d.permitNote || '' };
    var uiState = d.status === 'NO-GO' ? 'stop' : d.status === 'CAUTION' ? 'verify' : 'go';
    if (state.vehicle === '2wd' && info.strict4wd) uiState = 'stop';
    else if (state.vehicle === 'awd' && info.strict4wd && uiState === 'go') uiState = 'verify';
    els.card.setAttribute('data-state', uiState);

    if (d.alerts && d.alerts.length) {
      els.alert.hidden = false;
      els.alert.textContent = 'Active NWS Marine Alert: ' + d.alerts.map(function (a) { return a.event; }).join(' · ');
    } else {
      els.alert.hidden = true;
    }
    applyVehicleWarning(d);

    els.eyebrow.textContent = d.name + ' · NOAA station ' + d.station;
    if (uiState === 'stop') {
      els.plain.textContent = state.vehicle === '2wd' && info.strict4wd && d.status !== 'NO-GO'
        ? 'Skip with a 2WD vehicle — this beach requires true 4WD'
        : 'Stay off the sand right now — overwash or active coastal hazard';
    } else if (uiState === 'verify') {
      els.plain.textContent = 'Tight sand corridor or vehicle caution — air down and watch wave runup';
    } else {
      els.plain.textContent = 'Passable now — watch your surge-adjusted exit deadline';
    }
    els.headline.textContent = d.headline;

    var anom = Number(d.anomalyFt || 0);
    var anomStr = (anom >= 0 ? '+' : '') + anom.toFixed(2) + ' ft';
    els.sub.textContent = d.permitNote + ' Live ocean water is running ' + anomStr + ' relative to the astronomical tide chart.';

    if (window.FieldStateKit) {
      var dl = window.FieldStateKit.recordAndReadDelta('beach-driving', d.spotId, d.usableSandFt, 'ft bench');
      if (dl) { els.delta.hidden = false; els.delta.textContent = dl.text; } else { els.delta.hidden = true; }
    }

    els.facts.innerHTML =
      '<div class="fact"><span>Usable sand bench</span><strong>~' + esc(d.usableSandFt) + ' ft wide</strong><small>Pinch starts at ' + esc(d.safeMaxFt.toFixed(1)) + ' ft MLLW</small></div>'
      + '<div class="fact"><span>Must exit sand by</span><strong>' + esc(d.mustExitBy) + '</strong><small>Overwash at ' + esc(d.pinchMaxFt.toFixed(1)) + ' ft MLLW</small></div>'
      + '<div class="fact"><span>Live surge vs chart</span><strong>' + esc(anomStr) + '</strong><small>' + (d.observedFt != null ? ('Observed: ' + d.observedFt.toFixed(2) + ' ft') : 'Predicted curve') + '</small></div>'
      + '<div class="fact"><span>Tire PSI &amp; daylight</span><strong>' + esc(d.psiSpec.split('·').pop().trim()) + '</strong><small>' + esc((d.sunrise || '—') + ' – ' + (d.sunset || '—')) + '</small></div>';

    els.fresh.textContent = 'Live NOAA CO-OPS observation: ' + (d.observedAt || 'current') + ' (station ' + d.station + ')';
    els.authLink.href = d.authorityUrl || ('https://tidesandcurrents.noaa.gov/stationhome.html?id=' + d.station);
    if (els.srcMeta) {
      els.srcMeta.textContent = 'NOAA CO-OPS station ' + d.station + ' + NWS Marine Alerts (' + (d.observedAt || 'live') + ')';
    }
    els.placeStory.innerHTML = '<strong>Field note for ' + esc(d.name) + ':</strong> ' + esc(info.story);
    if (els.psiStep) {
      els.psiStep.textContent = 'For ' + d.name + ': ' + d.psiSpec + '. Deflate at the gravel pullout before touching soft ramp ruts — airing down lengthens your tire footprint so you float on top of loose sand instead of digging straight down to the axles.';
    }

    renderHourStrip(d);
    renderCrossSection(d);
  }

  async function loadSpot(id) {
    els.err.hidden = true;
    els.fresh.textContent = 'Fetching live NOAA surge & NWS marine alerts…';
    try {
      var res = await fetch('/api/fieldstate-live?domain=beach-driving&id=' + encodeURIComponent(id), { cache: 'no-store' });
      var json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || ('HTTP ' + res.status));
      render(json);
    } catch (e) {
      els.err.hidden = false;
      els.err.textContent = 'Could not load live NOAA station right now (' + e.message + '). Check official ramp status directly or refresh shortly.';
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

  document.querySelectorAll('[data-bx-quick]').forEach(function (btn) {
    btn.addEventListener('click', function () { selectSpot(btn.getAttribute('data-bx-quick')); });
  });
  document.querySelectorAll('[data-bx-veh]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.vehicle = btn.getAttribute('data-bx-veh');
      document.querySelectorAll('[data-bx-veh]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (state.data) render(state.data);
    });
  });
  els.spot.addEventListener('change', function () { selectSpot(els.spot.value); });
  els.scrub.addEventListener('input', function () {
    state.scrubIdx = Number(els.scrub.value) || 0;
    els.hourStrip.querySelectorAll('[data-bx-hr]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-bx-hr')) === state.scrubIdx ? 'true' : 'false');
    });
    if (state.data) renderCrossSection(state.data);
  });
  els.refresh.addEventListener('click', function () { loadSpot(state.spotId); });
  els.save.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var list = window.FieldStateKit.readSaved('beach-driving').filter(function (x) { return x.id !== state.data.spotId; });
    list.unshift({ id: state.data.spotId, label: state.data.name });
    window.FieldStateKit.writeSaved('beach-driving', list.slice(0, 5));
    renderSaved();
  });
  els.ics.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var exitD = state.data.mustExitT ? new Date(state.data.mustExitT.replace(' ', 'T') + ':00') : new Date(Date.now() + 7200000);
    if (!isNaN(exitD.getTime())) exitD = new Date(exitD.getTime() - 1800000);
    window.FieldStateKit.downloadIcs({
      filename: 'beach-exit-' + state.data.spotId + '.ics',
      title: 'Exit Beach Sand: ' + state.data.name,
      description: 'Must exit narrow corridors by ' + state.data.mustExitBy + '. ' + state.data.psiSpec + '. ' + location.href,
      location: state.data.name,
      startDate: isNaN(exitD.getTime()) ? new Date(Date.now() + 3600000) : exitD,
      durationMinutes: 30,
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
