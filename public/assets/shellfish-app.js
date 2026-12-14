(function () {
  'use strict';

  var BAY_NOTES = {
    'newport-yaquina-or': {
      story: 'Yaquina Bay’s public fishing pier sits right beside the deep ocean channel under the Highway 101 bridge. Cold Pacific water floods in on the rising tide, carrying Dungeness crab up onto the sandy flats — and because the current rips hard at mid-tide, the two hours around high slack are when pots stay flat and rings produce.',
      bait: 'Raw chicken drumsticks, turkey necks, or shad carcasses clipped tightly inside a mesh bait cage.',
      soak: 'Pull rings every 12 to 15 minutes during the 90 minutes leading up to high slack; soak weighted traps 30 to 45 minutes.',
      kit: 'Oregon shellfish license, crab gauge (5¾" male Dungeness minimum), heavy rubber gloves, and a five-gallon cooler.',
    },
    'tillamook-garibaldi-or': {
      story: 'Garibaldi’s marina and jetty channel flush fast with five-river runoff. After heavy coastal rain, fresh water pushes Dungeness toward the saltier ocean mouth; dry stretches with high slack water bring crabs back inside the bay.',
      bait: 'Fresh mink or chicken backs wired flat so seals cannot steal the whole bag.',
      soak: 'Time your drop for the last hour of incoming flood through the first 45 minutes of ebb.',
      kit: 'Oregon shellfish license, caliper gauge, clam rake for cockles on minus-tide flats, and boot waders.',
    },
    'coos-bay-or': {
      story: 'Charleston’s docks and the lower Coos Bay channel stay saltier than smaller Oregon estuaries even after autumn storms, making it one of the most reliable cold-water Dungeness piers on the coast.',
      bait: 'Chicken legs, tuna scraps, or squid tied into a bait bag.',
      soak: 'Check folding rings every 15 minutes right across the high-slack turn.',
      kit: 'Oregon shellfish license, 5¾" Dungeness gauge, and rope rated for strong pier tide swing.',
    },
    'puget-sound-wa': {
      story: 'Puget Sound’s twelve-foot tidal swings turn piers and boat channels into moving rivers at mid-tide. Always verify WDFW Marine Area open days and DOH biotoxin maps — Dungeness crab seasons are tightly managed by sub-area.',
      bait: 'Herring, salmon heads, or chicken drumsticks inside a seal-resistant bait jar.',
      soak: 'Drop weighted pots just before slack so lines stay vertical and buoys do not submerge under current.',
      kit: 'WA Catch Record Card, 6¼" Dungeness caliper, rot-cord escape panel, and red/white buoy.',
    },
    'long-beach-wa': {
      story: 'Willapa Bay and Long Beach are famous for approved Pacific razor clam digs during minus tides. Razor clam digs are open ONLY on specific WDFW-approved dates after domoic acid testing clears.',
      bait: 'For bay crabbing, fresh chicken or squid; for razor clams, a sturdy clam gun or narrow spade.',
      soak: 'For clams, arrive 90 minutes before dead low tide as wet surf flats drain and clam dimples appear.',
      kit: 'WA Shellfish license, clam gun, mesh bag, and headlamp if digging approved evening minus tides.',
    },
    'humboldt-bay-ca': {
      story: 'Cold upwelling keeps Humboldt Bay in the sweet spot for Dungeness and red rock crab, while wide mudflats around Clam Beach open for horseneck clams on low minus tides.',
      bait: 'Squid, anchovies, or mackerel wired securely in hoop nets.',
      soak: 'Hoop nets work best on 15-to-20-minute pulls around high slack.',
      kit: 'CA fishing license, crab gauge, and always verify CDPH domoic acid advisories before keeping viscera.',
    },
    'chesapeake-annapolis-md': {
      story: 'Chesapeake blue crabs follow warmth and grass beds. Below 55°F they burrow into channel mud; once bay water clears 64°F in late spring and summer, rising flood water pushes them right into shallow creeks and pier pilings.',
      bait: 'Raw chicken necks tied to cotton twine (handlines) or razor clams on a trotline.',
      soak: 'Pull handlines slowly hand-over-hand the moment the string goes taut; scoop from behind with a long-handled wire dip net.',
      kit: 'MD crabbing rules gauge (5" hard crab minimum), bushel basket with damp burlap, and ice.',
    },
    'delaware-bay-lewes-de': {
      story: 'Broad marsh creeks behind Cape Henlopen and Lewes warm up fast in summer sun. Incoming high slack brings fresh bay water and hungry blue crabs up into bank edges.',
      bait: 'Chicken necks or bunker (menhaden) chunks.',
      soak: 'Work handlines or collapsible traps during the slow two-hour window bridging high water.',
      kit: 'DE recreational license, long-handle crab net, ruler, and insulated cooler.',
    },
    'barnegat-nj': {
      story: 'Barnegat Bay’s back-bay lagoons and sod banks hold steady summer blue crabs once shallow water warms past 65°F. Gentle tidal range keeps currents workable around dock pilings.',
      bait: 'Bunker (menhaden) heads or raw chicken legs.',
      soak: 'Check box traps every 15 minutes during calm slack turns.',
      kit: 'NJ 4½" hard-crab gauge, dip net, and bucket with wet towel to keep crabs cool and shaded.',
    },
    'outer-banks-nc': {
      story: 'Pamlico and Roanoke Sounds are wind-driven as much as tide-driven. Warm summer mornings with gentle flood inflow push blue crabs onto soundside bulkheads and crabbing bridges.',
      bait: 'Raw chicken necks or fresh mullet trimmings.',
      soak: 'Slow steady retrieval on handlines beats jerking; keep a dip net ready below the surface.',
      kit: 'NC 5" carapace gauge, twine, sinkers, and shade for your catch basket.',
    },
    'charleston-sc': {
      story: 'Lowcountry tidal creeks flood deep into Spartina marsh grass twice a day. As incoming water covers the mud banks near high slack, blue crabs move shallow to forage along docks and oyster rakes.',
      bait: 'Raw chicken necks (no seasoning) on weighted handlines or pyramid baskets.',
      soak: 'Fish the final 90 minutes of flood through high slack; bring a clam rake for exposed oyster/clam edges only in approved public grounds.',
      kit: 'SC saltwater license, 5" crab gauge, and thick boots around razor-sharp oyster shells.',
    },
    'tybee-savannah-ga': {
      story: 'Georgia’s wide seven-foot tidal swing moves strong water through coastal marsh creeks. Waiting for the slack window around high tide prevents tangles and brings blue crabs right up to creek banks.',
      bait: 'Raw chicken backs or turkey necks.',
      soak: 'Drop lines 60 minutes before high tide and pull smoothly every few minutes.',
      kit: 'GA saltwater license, dip net, 5" minimum gauge, and bug spray for calm marsh evenings.',
    },
    'galveston-tx': {
      story: 'Galveston’s bayous and Rollover Pass have a gentle diurnal tide, so water temperature and wind direction steer blue crab movement more than huge vertical drops.',
      bait: 'Raw chicken legs or mullet on throw-lines and fold-up box traps.',
      soak: 'Check lines every 5 to 10 minutes in warm summer water; crabs strip bait quickly.',
      kit: 'TX saltwater license, 5" crab gauge, tongs, and iced cooler.',
    },
    'casco-bay-me': {
      story: 'Maine’s rocky coves and cold mudflats swing nearly ten feet each tide. Soft-shell clams dig best on daylight low flats (check town shellfish permits and DMR red-tide maps first), while Jonah and green crabs work piers around high slack.',
      bait: 'Salted herring or mackerel scraps for traps; a short-handled clam hoe for mudflats.',
      soak: 'Dig flats starting 90 minutes before dead low water; watch incoming Atlantic flood.',
      kit: 'Local town shellfish permit (required for clams in Maine), boots, and DMR closure check.',
    },
  };

  var state = { spotId: 'newport-yaquina-or', mode: 'crab', data: null, activeIdx: 0 };
  var els = {
    card: document.getElementById('sfLiveCard'),
    spot: document.getElementById('sfSpot'),
    eyebrow: document.getElementById('sfEyebrow'),
    plain: document.getElementById('sfPlain'),
    headline: document.getElementById('sfHeadline'),
    sub: document.getElementById('sfSub'),
    delta: document.getElementById('sfDelta'),
    facts: document.getElementById('sfFacts'),
    fresh: document.getElementById('sfFresh'),
    err: document.getElementById('sfErr'),
    save: document.getElementById('sfSave'),
    ics: document.getElementById('sfIcs'),
    bioLink: document.getElementById('sfBioLink'),
    refresh: document.getElementById('sfRefresh'),
    saved: document.getElementById('sfSaved'),
    hourStrip: document.getElementById('sfHourStrip'),
    hourReadout: document.getElementById('sfHourReadout'),
    velSvg: document.getElementById('sfVelSvg'),
    slackGrid: document.getElementById('sfSlackGrid'),
    bayStory: document.getElementById('sfBayStory'),
    dockBait: document.getElementById('sfDockBait'),
    dockSoak: document.getElementById('sfDockSoak'),
    dockKit: document.getElementById('sfDockKit'),
    tempVal: document.getElementById('sfTempVal'),
    tempPin: document.getElementById('sfTempPin'),
    tempLabels: document.getElementById('sfTempLabels'),
    srcMeta: document.getElementById('sfSrcMeta'),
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
    document.querySelectorAll('[data-sf-quick]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-sf-quick') === state.spotId ? 'true' : 'false');
    });
  }

  function renderSaved() {
    if (!window.FieldStateKit) return;
    var items = window.FieldStateKit.readSaved('shellfish');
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
        var next = window.FieldStateKit.readSaved('shellfish').filter(function (x) { return x.id !== b.getAttribute('data-rm'); });
        window.FieldStateKit.writeSaved('shellfish', next);
        renderSaved();
      });
    });
  }

  function renderHourReadout(d) {
    var pt = (d.curve || [])[state.activeIdx];
    if (!pt) return;
    var flow = pt.isSlack ? 'Calm slack water — ideal to drop crab rings or pots'
      : pt.absRate >= (d.slackThreshFtHr * 2.4) ? 'Strong running current — expect heavy line drag'
        : 'Moderate moving tide';
    var dir = pt.rateFtHr > 0.05 ? 'flooding in' : pt.rateFtHr < -0.05 ? 'ebbing out' : 'turning';
    var clamTxt = pt.clamExposed ? ' · Clam flats uncovered in daylight!' : '';
    els.hourReadout.textContent = fmtDayLabel(pt.date) + ' · ' + fmtHourFull(pt.hour) + ' — '
      + pt.adjFt.toFixed(1) + ' ft (' + dir + ' at ' + (pt.rateFtHr >= 0 ? '+' : '') + pt.rateFtHr.toFixed(2) + ' ft/hr). ' + flow + clamTxt;
  }

  function renderVelSvg(d) {
    var curve = d.curve || [];
    if (!curve.length) return;
    var W = 680, H = 200, pL = 44, pR = 16, pT = 18, pB = 30;
    var vals = curve.map(function (c) { return c.adjFt; }).concat([d.clamFlatFt]);
    var minV = Math.min.apply(null, vals) - 0.6;
    var maxV = Math.max.apply(null, vals) + 0.6;
    var span = Math.max(2, maxV - minV);
    function xOf(i) { return pL + (i / Math.max(1, curve.length - 1)) * (W - pL - pR); }
    function yOf(v) { return pT + (1 - (v - minV) / span) * (H - pT - pB); }

    var bands = '';
    curve.forEach(function (c, i) {
      var highlight = state.mode === 'clam' ? c.clamExposed : c.isSlack;
      if (highlight) {
        var x1 = xOf(i);
        var x2 = i < curve.length - 1 ? xOf(i + 1) : W - pR;
        var fill = state.mode === 'clam' ? '#9a5319' : '#1f5d47';
        bands += '<rect x="' + x1.toFixed(1) + '" y="' + pT + '" width="' + Math.max(5, x2 - x1).toFixed(1) + '" height="' + (H - pT - pB) + '" fill="' + fill + '" opacity="0.16"/>';
      }
    });

    var pathD = curve.map(function (c, i) { return (i ? 'L' : 'M') + xOf(i).toFixed(1) + ',' + yOf(c.adjFt).toFixed(1); }).join(' ');
    var yClam = yOf(d.clamFlatFt);
    var cur = curve[state.activeIdx] || curve[0];
    var cx = xOf(state.activeIdx), cy = yOf(cur.adjFt);

    var ticks = [0, 12, 24, 36, 47].filter(function (i) { return i < curve.length; }).map(function (i) {
      return '<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#5a665f" font-weight="600">' + (i === 0 ? 'Now' : fmtHourShort(curve[i].hour)) + '</text>';
    }).join('');
    var yLbls = [maxV - 0.3, (maxV + minV) / 2, minV + 0.3].map(function (v) {
      return '<text x="' + (pL - 6) + '" y="' + (yOf(v) + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#5a665f">' + v.toFixed(1) + 'ft</text>';
    }).join('');

    els.velSvg.innerHTML =
      '<rect x="' + pL + '" y="' + pT + '" width="' + (W - pL - pR) + '" height="' + (H - pT - pB) + '" fill="#ffffff" stroke="#e2e7e4"/>'
      + bands
      + (state.mode === 'clam'
        ? '<line x1="' + pL + '" y1="' + yClam.toFixed(1) + '" x2="' + (W - pR) + '" y2="' + yClam.toFixed(1) + '" stroke="#9a5319" stroke-width="1.5" stroke-dasharray="5 4"/>'
          + '<text x="' + (W - pR - 4) + '" y="' + Math.max(pT + 12, yClam - 5).toFixed(1) + '" text-anchor="end" font-size="11" font-weight="700" fill="#9a5319">Clam flats uncover below ' + d.clamFlatFt.toFixed(1) + ' ft</text>'
        : '')
      + '<path d="' + pathD + '" fill="none" stroke="#1d4f62" stroke-width="3" stroke-linejoin="round"/>'
      + '<line x1="' + cx.toFixed(1) + '" y1="' + pT + '" x2="' + cx.toFixed(1) + '" y2="' + (H - pB) + '" stroke="#17211d" stroke-width="1.3" stroke-dasharray="3 3"/>'
      + '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="5.5" fill="#17211d" stroke="#fff" stroke-width="2"/>'
      + yLbls + ticks;
  }

  function renderHourStrip(d) {
    var curve = d.curve || [];
    els.hourStrip.innerHTML = curve.map(function (pt, idx) {
      var cls = state.mode === 'clam' && pt.clamExposed ? 'clam'
        : pt.isSlack ? 'slack'
          : pt.absRate >= (d.slackThreshFtHr * 2.4) ? 'ripping'
            : 'moving';
      var pressed = idx === state.activeIdx ? 'true' : 'false';
      var lbl = pt.isSlack ? 'SLK' : (pt.rateFtHr >= 0 ? '+' : '') + pt.rateFtHr.toFixed(1);
      return '<button type="button" class="sf-hblock ' + cls + '" data-sf-hr="' + idx + '" aria-pressed="' + pressed + '">'
        + fmtHourShort(pt.hour) + '<span>' + lbl + '</span></button>';
    }).join('');
    els.hourStrip.querySelectorAll('[data-sf-hr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.activeIdx = Number(btn.getAttribute('data-sf-hr')) || 0;
        els.hourStrip.querySelectorAll('[data-sf-hr]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-sf-hr')) === state.activeIdx ? 'true' : 'false');
        });
        renderHourReadout(state.data);
        renderVelSvg(state.data);
      });
    });
  }

  function render(d) {
    state.data = d;
    var curve = d.curve || [];
    var targetIdx = state.mode === 'clam'
      ? curve.findIndex(function (c) { return c.clamExposed; })
      : curve.findIndex(function (c) { return c.isSlack; });
    state.activeIdx = targetIdx >= 0 ? targetIdx : 0;

    var cold = d.waterTempF != null && d.waterTempF < d.warmMinF;
    var nowPt = curve[0] || { isSlack: false, rateFtHr: 0 };
    var uiState = cold ? 'verify' : 'go';
    els.card.setAttribute('data-state', uiState);

    els.eyebrow.textContent = d.name + ' · ' + d.target + ' · NOAA ' + d.station;
    if (state.mode === 'clam') {
      var clamCount = curve.filter(function (c) { return c.clamExposed; }).length;
      els.plain.textContent = clamCount > 0
        ? ('Daylight clam flats uncover during ' + clamCount + ' hour' + (clamCount === 1 ? '' : 's') + ' over the next 48 hours')
        : 'No daylight minus-tide clam flat window in the next 48 hours';
    } else if (cold) {
      els.plain.textContent = 'Water is cool for this species right now — slack turns still matter, but expect slower foraging';
    } else if (nowPt.isSlack) {
      els.plain.textContent = 'Slack water right now — ideal time to drop crab pots or handlines';
    } else {
      els.plain.textContent = 'Current is moving right now — plan your drop around the next slack turn below';
    }
    els.headline.textContent = d.headline;
    els.sub.textContent = d.tempTier + '. Slack threshold for this bay is under ' + Number(d.slackThreshFtHr || 0.25).toFixed(2) + ' ft/hr of vertical tide change.';

    if (window.FieldStateKit) {
      var dl = window.FieldStateKit.recordAndReadDelta('shellfish', d.spotId, d.currentRateFtHr, 'ft/hr');
      if (dl) { els.delta.hidden = false; els.delta.textContent = dl.text; } else { els.delta.hidden = true; }
    }

    var nextSlack = (d.slackWindows || [])[0];
    var rateNum = Number(d.currentRateFtHr || 0);
    var rateTag = Math.abs(rateNum) <= (d.slackThreshFtHr || 0.25) ? 'Calm slack water' : Math.abs(rateNum) >= (d.slackThreshFtHr || 0.25) * 2.4 ? 'Strong moving current' : 'Building tide';
    els.facts.innerHTML =
      '<div class="fact"><span>Current tide rate</span><strong>' + esc((rateNum >= 0 ? '+' : '') + rateNum.toFixed(2) + ' ft/hr') + '</strong><small>' + esc(rateTag) + '</small></div>'
      + '<div class="fact"><span>Next slack window</span><strong>' + esc(nextSlack ? nextSlack.window : 'See table') + '</strong><small>' + esc(nextSlack ? (nextSlack.type === 'H' ? 'High slack (prime crabbing)' : 'Low slack (clamming + crab)') : '') + '</small></div>'
      + '<div class="fact"><span>Live bay water temp</span><strong>' + esc(d.waterTempF != null ? d.waterTempF.toFixed(1) + '°F' : 'Sensor offline') + '</strong><small>Prime above ' + esc(d.primeMinF + '°F') + '</small></div>'
      + '<div class="fact"><span>Clam flats uncover</span><strong>Below ' + esc((d.clamFlatFt >= 0 ? '+' : '') + d.clamFlatFt.toFixed(1) + ' ft') + '</strong><small>Daylight ' + esc((d.sunrise || '—') + ' – ' + (d.sunset || '—')) + '</small></div>';

    els.fresh.textContent = 'Live NOAA CO-OPS observation: ' + (d.observedAt || 'current') + ' (station ' + d.station + ')';
    els.bioLink.href = d.biotoxinUrl || 'https://www.fda.gov/';
    if (els.srcMeta) {
      els.srcMeta.textContent = 'NOAA CO-OPS station ' + d.station + ' · live tide height, derivative velocity & buoy temperature (' + (d.observedAt || 'live') + ')';
    }

    renderHourStrip(d);
    renderHourReadout(d);
    renderVelSvg(d);

    var wins = (d.slackWindows || []).slice(0, 6);
    els.slackGrid.innerHTML = wins.map(function (w) {
      var feat = (state.mode === 'crab' && w.type === 'H') || (state.mode === 'clam' && w.type === 'L');
      return '<div class="sf-slack-card' + (feat ? ' featured' : '') + '">'
        + '<div class="sf-slack-k">' + esc(w.kind) + '</div>'
        + '<div class="sf-slack-win">' + esc(w.window) + '</div>'
        + '<div class="sf-slack-meta">' + esc(fmtDayLabel(w.date) + ' · Turn at ' + w.peakTime + ' (' + (w.adjFt >= 0 ? '+' : '') + w.adjFt.toFixed(1) + ' ft)') + '</div></div>';
    }).join('');

    var bn = BAY_NOTES[d.spotId] || {
      story: 'Target the two-hour slack window around each tide turn so bait stays settled on the bottom instead of tumbling in channel current.',
      bait: 'Raw chicken legs, squid, or fresh fish trimmings in a secured bait cage.',
      soak: 'Check folding rings every 15 minutes near slack tide.',
      kit: 'State shellfish license, legal carapace gauge, gloves, and official biotoxin check.',
    };
    els.bayStory.innerHTML = '<strong>How ' + esc(d.name) + ' fishes:</strong> ' + esc(bn.story);
    els.dockBait.textContent = bn.bait;
    els.dockSoak.textContent = bn.soak;
    els.dockKit.textContent = bn.kit;

    if (d.waterTempF != null) {
      els.tempVal.textContent = d.waterTempF.toFixed(1) + '°F — ' + d.tempTier;
      var lowB = d.warmMinF - 8;
      var highB = d.primeMinF + 10;
      var pct = Math.max(4, Math.min(96, ((d.waterTempF - lowB) / Math.max(10, highB - lowB)) * 100));
      els.tempPin.style.display = 'block';
      els.tempPin.style.left = pct.toFixed(1) + '%';
    } else {
      els.tempVal.textContent = 'Buoy water-temperature sensor offline at this NOAA station';
      els.tempPin.style.display = 'none';
    }
    els.tempLabels.innerHTML = '<span>Sluggish below ' + d.warmMinF + '°F</span><span>Active ' + d.warmMinF + '–' + d.primeMinF + '°F</span><span>Prime above ' + d.primeMinF + '°F</span>';
  }

  async function loadSpot(id) {
    els.err.hidden = true;
    els.fresh.textContent = 'Fetching live NOAA estuary tide & temperature data…';
    try {
      var res = await fetch('/api/fieldstate-live?domain=shellfish&id=' + encodeURIComponent(id), { cache: 'no-store' });
      var json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || ('HTTP ' + res.status));
      render(json);
    } catch (e) {
      els.err.hidden = false;
      els.err.textContent = 'Could not reach NOAA CO-OPS right now (' + e.message + '). Please try refreshing in a moment.';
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

  document.querySelectorAll('[data-sf-quick]').forEach(function (btn) {
    btn.addEventListener('click', function () { selectSpot(btn.getAttribute('data-sf-quick')); });
  });
  document.querySelectorAll('[data-sf-mode]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.mode = btn.getAttribute('data-sf-mode');
      document.querySelectorAll('[data-sf-mode]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (state.data) render(state.data);
    });
  });
  els.spot.addEventListener('change', function () { selectSpot(els.spot.value); });
  els.refresh.addEventListener('click', function () { loadSpot(state.spotId); });
  els.save.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var list = window.FieldStateKit.readSaved('shellfish').filter(function (x) { return x.id !== state.data.spotId; });
    list.unshift({ id: state.data.spotId, label: state.data.name });
    window.FieldStateKit.writeSaved('shellfish', list.slice(0, 5));
    renderSaved();
  });
  els.ics.addEventListener('click', function () {
    if (!state.data || !window.FieldStateKit) return;
    var w = (state.data.slackWindows || [])[0];
    var start = w && w.peakT ? new Date(w.peakT.replace(' ', 'T') + ':00') : new Date(Date.now() + 3600000);
    if (!isNaN(start.getTime())) start = new Date(start.getTime() - 3600000);
    window.FieldStateKit.downloadIcs({
      filename: 'crabbing-slack-' + state.data.spotId + '.ics',
      title: 'Slack Tide Window: ' + state.data.name,
      description: state.data.headline + '. Check official state biotoxin closures before keeping shellfish. ' + location.href,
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
