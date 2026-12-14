(function () {
  'use strict';

  var PARK_TERRAIN = {
    'yosemite-ca': 'Yosemite Valley’s granite walls trap overnight smoke inversions along the Merced River floor; morning sun usually starts lifting valley haze by late morning, while high-country ridges along Tioga Road can sit in completely different air.',
    'lake-tahoe-ca': 'Lake Tahoe sits inside a high Sierra bowl where Sierra-crest west winds can pull distant California smoke over the rim in an afternoon, then drain cooler clean air downslope after midnight.',
    'yellowstone-wy': 'Yellowstone’s broad plateaus ventilate faster than deep canyons, though distant Montana and Idaho plumes often ride high-altitude westerly flow across Old Faithful and Hayden Valley.',
    'glacier-mt': 'West Glacier and Lake McDonald funnel evening drainage smoke down from surrounding valleys; checking the east side (Many Glacier or Two Medicine) often finds clearer air when west slopes are hazy.',
    'olympic-wa': 'Marine onshore air off the Pacific keeps Olympic National Park clearer than the Cascades most summers, except during east-wind heat events that pull interior smoke west to the coast.',
    'crater-lake-or': 'At 7,000 feet on the rim, Crater Lake can swing from crystal cobalt views to milky haze in two hours when Cascade fires burn southwest of the caldera.',
    'bend-sisters-or': 'Bend and the Three Sisters sit right on the dry eastern rain shadow of the Cascades, where overnight cooling frequently pools fine PM2.5 in town while upper trailheads clear earlier.',
    'rocky-mountain-co': 'Front Range afternoon upslope winds can carry regional smoke up Trail Ridge Road; dawn starts typically give the cleanest breathing and sharpest alpine light.',
    'zion-ut': 'Zion Canyon’s narrow sandstone walls hold trapped smoke and heat during stagnant afternoons; early canyon starts before 9 AM beat both haze and radiant cliff heat.',
    'grand-canyon-az': 'Smoke settles down into the inner gorge overnight, turning South Rim viewpoints hazy at sunrise before midday thermals mix the canyon air upward.',
    'sequoia-ca': 'San Joaquin Valley haze and Sierra smoke rise up the foothills on afternoon thermals; check Giant Forest conditions before climbing the Generals Highway.',
    'big-sur-ca': 'The coastal marine layer often holds smoke aloft over Highway 1 while keeping shoreline trails cool and breathable — unless offshore winds reverse the flow.',
    'smokies-tn-nc': 'Appalachian valleys hold humid summer haze and distant Canadian or regional wildfire smoke; Clingmans Dome and high ridgelines can differ sharply from Gatlinburg below.',
    'acadia-me': 'Sea breezes off Frenchman Bay normally scrub Acadia’s granite ridges clean, though continental smoke plumes from northern Quebec occasionally reach coastal Maine.',
    'adirondacks-ny': 'High Peaks valleys trap cool overnight air and distant boreal smoke plumes; dawn summits can sit just above a thin valley haze layer.',
    'boundary-waters-mn': 'Northern Minnesota’s lake country sits directly downwind of boreal forest fires in Ontario and Manitoba during dry summers — check the 150-mile fire compass before paddling remote entry points.',
  };

  var state = { parkId: 'yosemite-ca', zip: '', exert: 'strenuous', data: null, activeIdx: 0 };
  var els = {
    card: document.getElementById('wfLiveCard'),
    park: document.getElementById('wfPark'),
    zipForm: document.getElementById('wfZipForm'),
    zipInput: document.getElementById('wfZipInput'),
    modeHint: document.getElementById('wfModeHint'),
    alert: document.getElementById('wfAlert'),
    eyebrow: document.getElementById('wfEyebrow'),
    plain: document.getElementById('wfPlain'),
    headline: document.getElementById('wfHeadline'),
    sub: document.getElementById('wfSub'),
    delta: document.getElementById('wfDelta'),
    facts: document.getElementById('wfFacts'),
    fresh: document.getElementById('wfFresh'),
    err: document.getElementById('wfErr'),
    save: document.getElementById('wfSave'),
    ics: document.getElementById('wfIcs'),
    npsLink: document.getElementById('wfNpsLink'),
    refresh: document.getElementById('wfRefresh'),
    saved: document.getElementById('wfSaved'),
    hourStrip: document.getElementById('wfHourStrip'),
    hourReadout: document.getElementById('wfHourReadout'),
    skyProse: document.getElementById('wfSkyProse'),
    compassSvg: document.getElementById('wfCompassSvg'),
    fireListWrap: document.getElementById('wfFireListWrap'),
    srcMeta: document.getElementById('wfSrcMeta'),
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function fmtIsoHour(iso) {
    var m = String(iso || '').match(/T(\d{2})/);
    if (!m) return '';
    var h = Number(m[1]);
    if (h === 0) return '12a';
    if (h === 12) return '12p';
    return h > 12 ? (h - 12) + 'p' : h + 'a';
  }

  function fmtIsoFull(iso) {
    var m = String(iso || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    if (!m) return String(iso || '');
    var d = new Date(Date.UTC(Number(m[1].slice(0, 4)), Number(m[1].slice(5, 7)) - 1, Number(m[1].slice(8, 10)), 12));
    var day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    var h = Number(m[2]);
    return day + ' · ' + (h % 12 || 12) + ':' + m[3] + ' ' + (h >= 12 ? 'PM' : 'AM');
  }

  function aqiBandClass(aqi) {
    if (aqi <= 50) return 'good';
    if (aqi <= 100) return 'mod';
    if (aqi <= 150) return 'usg';
    return 'bad';
  }

  function aqiPlainLabel(aqi) {
    if (aqi <= 50) return 'Good';
    if (aqi <= 100) return 'Moderate';
    if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
    if (aqi <= 200) return 'Unhealthy';
    return 'Very Unhealthy / Hazardous';
  }

  function syncQuickPills() {
    document.querySelectorAll('[data-wf-quick]').forEach(function (b) {
      b.setAttribute('aria-pressed', !state.zip && b.getAttribute('data-wf-quick') === state.parkId ? 'true' : 'false');
    });
  }

  function renderSaved() {
    if (!window.FieldStateKit) return;
    var items = window.FieldStateKit.readSaved('wildfire');
    if (!items.length) { els.saved.innerHTML = ''; return; }
    els.saved.innerHTML = items.map(function (it) {
      return '<span class="saved-chip"><button type="button" data-open="' + esc(it.id) + '">' + esc(it.label) + '</button>'
        + '<button type="button" data-rm="' + esc(it.id) + '" aria-label="Remove ' + esc(it.label) + '">&times;</button></span>';
    }).join('');
    els.saved.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        var val = b.getAttribute('data-open');
        if (/^\d{5}$/.test(val)) {
          state.zip = val;
          els.zipInput.value = val;
          syncQuickPills();
          loadCurrent();
        } else {
          selectPark(val);
        }
      });
    });
    els.saved.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', function () {
        var next = window.FieldStateKit.readSaved('wildfire').filter(function (x) { return x.id !== b.getAttribute('data-rm'); });
        window.FieldStateKit.writeSaved('wildfire', next);
        renderSaved();
      });
    });
  }

  function renderHourReadout(d) {
    var hrs = (d.hourly || []).slice(0, 36);
    var pt = hrs[state.activeIdx];
    if (!pt) return;
    var feel = pt.usAqi <= 50
      ? 'Crisp mountain visibility and clean breathing even on steep climbs.'
      : pt.usAqi <= 100
        ? 'Light distant haze possible; comfortable for most hikers, keep an eye on sensitive lungs.'
        : pt.usAqi <= 150
          ? 'Noticeable smoke haze; strenuous uphill climbs pull heavy PM2.5 deep into lungs.'
          : 'Thick smoke plume; skip trail cardio and move plans indoors or to another basin.';
    els.hourReadout.textContent = fmtIsoFull(pt.t) + ' — US AQI ' + pt.usAqi + ' (' + aqiPlainLabel(pt.usAqi) + '), PM2.5 ' + pt.pm25 + ' µg/m³. ' + feel;
  }

  function renderHourStrip(d) {
    var hrs = (d.hourly || []).slice(0, 36);
    var cStart = d.cleanWindow ? d.cleanWindow.start : '';
    var cEnd = d.cleanWindow ? d.cleanWindow.end : '';
    els.hourStrip.innerHTML = hrs.map(function (pt, idx) {
      var cls = aqiBandClass(pt.usAqi);
      var inClean = cStart && cEnd && pt.t >= cStart && pt.t <= cEnd;
      var pressed = idx === state.activeIdx ? 'true' : 'false';
      return '<button type="button" class="wf-hblock ' + cls + (inClean ? ' clean-win' : '') + '" data-wf-hr="' + idx + '" aria-pressed="' + pressed + '" title="' + esc(fmtIsoFull(pt.t) + ': AQI ' + pt.usAqi) + '">'
        + fmtIsoHour(pt.t) + '<span>' + pt.usAqi + '</span></button>';
    }).join('');
    els.hourStrip.querySelectorAll('[data-wf-hr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeIdx = Number(btn.getAttribute('data-wf-hr')) || 0;
        els.hourStrip.querySelectorAll('[data-wf-hr]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-wf-hr')) === state.activeIdx ? 'true' : 'false');
        });
        renderHourReadout(state.data);
      });
    });
  }

  function renderCompass(d) {
    var fires = d.nearbyFires || [];
    var cx = 135, cy = 135, R = 108;
    var rings = [50, 100, 150].map(function (mi) {
      var r = (mi / 150) * R;
      return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r.toFixed(1) + '" fill="none" stroke="#d5ddd8" stroke-width="1.2" stroke-dasharray="' + (mi === 150 ? 'none' : '3 3') + '"/>'
        + '<text x="' + (cx + 4) + '" y="' + (cy - r + 11).toFixed(1) + '" font-size="9.5" fill="#68756e">' + mi + 'mi</text>';
    }).join('');

    var dots = fires.map(function (f) {
      var rad = ((Number(f.bearingDeg || 0) - 90) * Math.PI) / 180;
      var distR = Math.min(R - 4, (Number(f.distMi || 0) / 150) * R);
      var x = cx + Math.cos(rad) * distR;
      var y = cy + Math.sin(rad) * distR;
      var size = f.acres >= 5000 ? 7 : f.acres >= 500 ? 5.5 : 4;
      var fill = f.distMi <= 25 ? '#a22d2d' : '#c86420';
      return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + size + '" fill="' + fill + '" stroke="#fff" stroke-width="1.5"><title>' + esc(f.name + ' (' + f.distMi + ' mi ' + f.bearing + ')') + '</title></circle>';
    }).join('');

    els.compassSvg.innerHTML =
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="#f8faf8"/>'
      + '<line x1="' + (cx - R) + '" y1="' + cy + '" x2="' + (cx + R) + '" y2="' + cy + '" stroke="#e2e8e4" stroke-width="1"/>'
      + '<line x1="' + cx + '" y1="' + (cy - R) + '" x2="' + cx + '" y2="' + (cy + R) + '" stroke="#e2e8e4" stroke-width="1"/>'
      + rings
      + '<text x="' + cx + '" y="18" text-anchor="middle" font-size="11" font-weight="800" fill="#2d3a34">N</text>'
      + '<text x="' + cx + '" y="262" text-anchor="middle" font-size="11" font-weight="800" fill="#5a665f">S</text>'
      + '<text x="15" y="' + (cy + 4) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#5a665f">W</text>'
      + '<text x="255" y="' + (cy + 4) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#5a665f">E</text>'
      + dots
      + '<circle cx="' + cx + '" cy="' + cy + '" r="5" fill="#1f5d47" stroke="#fff" stroke-width="2"/>';

    if (!fires.length) {
      els.fireListWrap.innerHTML = '<div class="wf-calm-box"><strong>No active NIFC wildfires (10+ acres) within 150 miles</strong>The federal WFIGS incident feed shows no mapped active fires inside this 150-mile radius right now. Long-range drift smoke can still travel hundreds of miles, so rely on the 36-hour PM2.5 strip above for air clarity.</div>';
    } else {
      els.fireListWrap.innerHTML = '<div class="table-scroll"><table><thead><tr><th>Active Incident</th><th>Distance &amp; Bearing</th><th>Acres</th><th>Contained</th></tr></thead><tbody>'
        + fires.map(function (f) {
          return '<tr><td><strong>' + esc(f.name) + '</strong>' + (f.state ? ' (' + esc(f.state) + ')' : '') + '</td>'
            + '<td>' + esc(f.distMi) + ' mi ' + esc(f.bearing) + '</td>'
            + '<td>' + esc(Number(f.acres || 0).toLocaleString()) + ' ac</td>'
            + '<td>' + (f.containedPct != null ? esc(f.containedPct + '%') : 'Unreported') + '</td></tr>';
        }).join('')
        + '</tbody></table></div>';
    }
  }

  function render(d) {
    state.data = d;
    state.activeIdx = 0;

    var exStatus = (d.exertionCalls && d.exertionCalls[state.exert]) || d.status || 'GO';
    var uiState = exStatus === 'NO-GO' ? 'stop' : exStatus === 'CAUTION' ? 'verify' : 'go';
    els.card.setAttribute('data-state', uiState);

    if (d.alerts && d.alerts.length) {
      els.alert.hidden = false;
      els.alert.textContent = 'Active NWS Alert: ' + d.alerts.map(function (a) { return a.event; }).join(' · ');
    } else {
      els.alert.hidden = true;
    }

    var exertNames = { strenuous: 'strenuous hikes & climbs', moderate: 'camping & casual walks', sensitive: 'kids & sensitive lungs' };
    els.eyebrow.textContent = d.label + ' · Calibrated for ' + exertNames[state.exert];

    if (exStatus === 'GO') {
      els.plain.textContent = 'Clear air for ' + exertNames[state.exert] + ' right now';
    } else if (exStatus === 'CAUTION') {
      els.plain.textContent = 'Use caution for ' + exertNames[state.exert] + ' — shorten heavy climbs or pick the cleanest window below';
    } else {
      els.plain.textContent = 'Skip ' + exertNames[state.exert] + ' right now — smoke or close fire hazard';
    }
    els.headline.textContent = d.headline;

    var cleanTxt = d.cleanWindow
      ? (fmtIsoHour(d.cleanWindow.start) + ' – ' + fmtIsoHour(d.cleanWindow.end) + ' (avg AQI ' + d.cleanWindow.avgAqi + ')')
      : 'See hourly strip';
    els.sub.textContent = '48-hour peak forecast: US AQI ' + d.maxAqi48 + ' (PM2.5 ' + d.maxPm48 + ' µg/m³). Cleanest 3-hour window: ' + cleanTxt + '.';

    if (window.FieldStateKit) {
      var dl = window.FieldStateKit.recordAndReadDelta('wildfire', state.zip || state.parkId, d.currentAqi, 'AQI');
      if (dl) { els.delta.hidden = false; els.delta.textContent = dl.text; } else { els.delta.hidden = true; }
    }

    var nearestFire = (d.nearbyFires || [])[0];
    els.facts.innerHTML =
      '<div class="fact"><span>Current US AQI</span><strong>' + esc(d.currentAqi) + ' · ' + esc(aqiPlainLabel(d.currentAqi).split(' ')[0]) + '</strong><small>48h peak: AQI ' + esc(d.maxAqi48) + '</small></div>'
      + '<div class="fact"><span>Fine smoke (PM2.5)</span><strong>' + esc(d.currentPm25) + ' µg/m³</strong><small>Ozone: ' + esc(d.currentOzone) + ' µg/m³</small></div>'
      + '<div class="fact"><span>Cleanest 3-hr window</span><strong>' + esc(d.cleanWindow ? (fmtIsoHour(d.cleanWindow.start) + ' – ' + fmtIsoHour(d.cleanWindow.end)) : 'Now') + '</strong><small>Avg AQI ' + esc(d.cleanWindow ? d.cleanWindow.avgAqi : d.currentAqi) + '</small></div>'
      + '<div class="fact"><span>Active fires (&le;150 mi)</span><strong>' + esc(d.nearbyFireCount) + ' incident' + (d.nearbyFireCount === 1 ? '' : 's') + '</strong><small>' + (nearestFire ? ('Nearest: ' + esc(nearestFire.distMi) + ' mi ' + esc(nearestFire.bearing)) : 'None mapped in 150 mi') + '</small></div>';

    els.fresh.textContent = 'Live NIFC WFIGS + Open-Meteo EPA Air Quality · ' + d.label;
    els.npsLink.href = d.npsUrl || 'https://www.fire.airnow.gov/';
    if (els.srcMeta) {
      els.srcMeta.textContent = 'NIFC WFIGS Current Incidents (150-mi radius) + Open-Meteo EPA US AQI & PM2.5 + NWS Fire Alerts';
    }

    var terrainNote = !state.zip && PARK_TERRAIN[state.parkId]
      ? PARK_TERRAIN[state.parkId]
      : 'Local valleys and basins frequently trap fine smoke particles overnight under cool air inversions, then lift briefly in mid-morning sun before afternoon winds shift plume direction.';
    var visNote = d.currentAqi <= 50
      ? 'Expect crisp, open views across ridgelines with no noticeable smoke smell.'
      : d.currentAqi <= 100
        ? 'Expect faint bluish-gray haze on far peaks; most healthy hikers will breathe comfortably.'
        : 'Expect visibly milky horizons and distinct campfire odor; fine PM2.5 enters deep lung tissue rapidly during uphill cardio.';
    els.skyProse.innerHTML = '<strong>What the sky &amp; terrain feel like here:</strong> ' + esc(visNote + ' ' + terrainNote);

    renderHourStrip(d);
    renderHourReadout(d);
    renderCompass(d);
  }

  async function loadCurrent() {
    els.err.hidden = true;
    els.fresh.textContent = state.zip ? ('Loading live smoke & NIFC fires for ZIP ' + state.zip + '…') : 'Loading live park smoke & NIFC active fires…';
    if (els.modeHint) {
      els.modeHint.textContent = state.zip
        ? ('Showing custom U.S. ZIP ' + state.zip + ' — pick any park above to switch back.')
        : 'Showing selected park immediately — no ZIP code needed.';
    }
    try {
      var qs = state.zip
        ? ('domain=wildfire&zip=' + encodeURIComponent(state.zip))
        : ('domain=wildfire&id=' + encodeURIComponent(state.parkId));
      var res = await fetch('/api/fieldstate-live?' + qs, { cache: 'no-store' });
      var json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || ('HTTP ' + res.status));
      render(json);
    } catch (e) {
      els.err.hidden = false;
      els.err.textContent = 'Could not load live smoke/fire feed right now (' + e.message + '). Check AirNow Fire & Smoke Map directly or refresh shortly.';
    }
  }

  function selectPark(id) {
    state.parkId = id;
    state.zip = '';
    els.zipInput.value = '';
    if (els.park.value !== id) els.park.value = id;
    syncQuickPills();
    try {
      var u = new URL(location.href);
      u.searchParams.set('park', id);
      u.searchParams.delete('zip');
      history.replaceState(null, '', u);
    } catch (_) {}
    loadCurrent();
  }

  document.querySelectorAll('[data-wf-quick]').forEach(function (btn) {
    btn.addEventListener('click', function () { selectPark(btn.getAttribute('data-wf-quick')); });
  });
  document.querySelectorAll('[data-wf-exert]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.exert = btn.getAttribute('data-wf-exert');
      document.querySelectorAll('[data-wf-exert]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (state.data) render(state.data);
    });
  });
  els.park.addEventListener('change', function () { selectPark(els.park.value); });
  els.zipForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var z = String(els.zipInput.value || '').trim().replace(/\D/g, '').slice(0, 5);
    if (z.length !== 5) {
      els.err.hidden = false;
      els.err.textContent = 'Enter a 5-digit U.S. ZIP code, or choose any park from the list above (parks need no ZIP).';
      return;
    }
    state.zip = z;
    els.zipInput.value = z;
    syncQuickPills();
    try {
      var u = new URL(location.href);
      u.searchParams.set('zip', z);
      u.searchParams.delete('park');
      history.replaceState(null, '', u);
    } catch (_) {}
    loadCurrent();
  });
  els.refresh.addEventListener('click', function () { loadCurrent(); });
  els.save.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var saveId = state.zip || state.parkId;
    var list = window.FieldStateKit.readSaved('wildfire').filter(function (x) { return x.id !== saveId; });
    list.unshift({ id: saveId, label: state.data.label });
    window.FieldStateKit.writeSaved('wildfire', list.slice(0, 5));
    renderSaved();
  });
  els.ics.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var cw = state.data.cleanWindow;
    var start = cw && cw.start ? new Date(cw.start) : new Date(Date.now() + 3600000);
    window.FieldStateKit.downloadIcs({
      filename: 'clean-air-hike-' + (state.zip || state.parkId) + '.ics',
      title: 'Cleanest Air Window: ' + state.data.label,
      description: 'Forecast cleanest 3-hr avg US AQI ' + (cw ? cw.avgAqi : state.data.currentAqi) + '. Verify current conditions before heading out: ' + location.href,
      location: state.data.label,
      startDate: isNaN(start.getTime()) ? new Date(Date.now() + 3600000) : start,
      durationMinutes: 180,
    });
  });

  var params = new URLSearchParams(location.search);
  var qZip = params.get('zip');
  var qPark = params.get('park');
  if (qZip && /^\d{5}$/.test(qZip)) {
    state.zip = qZip;
    els.zipInput.value = qZip;
  } else if (qPark && Array.from(els.park.options).some(function (o) { return o.value === qPark; })) {
    state.parkId = qPark;
    els.park.value = qPark;
  }
  syncQuickPills();
  renderSaved();
  loadCurrent();
})();
