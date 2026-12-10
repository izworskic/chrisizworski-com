(() => {
  'use strict';

  const eng = window.GrassSeedTiming;
  const form = document.getElementById('seedForm');
  const placeInput = document.getElementById('seedPlace');
  const grassSel = document.getElementById('seedGrass');
  const preSel = document.getElementById('seedPreEmergent');
  const locateBtn = document.getElementById('seedLocate');
  const statusEl = document.getElementById('seedStatus');
  const savedBox = document.getElementById('savedSpotsBox');

  const resultSection = document.getElementById('seedResult');
  const titleEl = document.getElementById('seedResultTitle');
  const avg5El = document.getElementById('seedAvg5');
  const proj5El = document.getElementById('seedProj5');
  const germDaysEl = document.getElementById('seedGermDays');
  const bannerEl = document.getElementById('seedBanner');
  const bannerHeadEl = document.getElementById('seedBannerHead');
  const bannerDetEl = document.getElementById('seedBannerDet');
  const waterTipEl = document.getElementById('seedWaterTip');
  const conflictBoxEl = document.getElementById('seedConflictBox');
  const trendBody = document.getElementById('seedTrendBody');

  let lastData = null;
  let lastLabel = '';

  const memory = window.CizMemory
    ? window.CizMemory.createSavedList({
        key: 'ciz:soil-temp:spots:v1',
        maxItems: 5,
      })
    : null;

  function renderSaved() {
    if (!memory || !savedBox) return;
    const list = memory.read();
    savedBox.replaceChildren();
    for (const item of list) {
      const chip = document.createElement('span');
      chip.className = 'saved-chip';
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.textContent = item.baseline?.label || item.id;
      loadBtn.addEventListener('click', () => {
        if (item.baseline?.lat && item.baseline?.lon) {
          placeInput.value = item.baseline.label || '';
          lookupCoords(item.baseline.label, item.baseline.lat, item.baseline.lon);
        }
      });
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.setAttribute('aria-label', `Remove ${item.baseline?.label || item.id}`);
      rmBtn.textContent = '×';
      rmBtn.addEventListener('click', () => {
        memory.forget(item.id);
        renderSaved();
      });
      chip.append(loadBtn, rmBtn);
      savedBox.appendChild(chip);
    }
  }

  function renderVerdict() {
    if (!eng || !lastData) return;
    resultSection.hidden = false;
    titleEl.textContent = lastLabel || 'Your U.S. location';
    avg5El.textContent = lastData.current5DayAvgF !== null ? `${lastData.current5DayAvgF}°F` : '—';
    proj5El.textContent = lastData.projected5DayAvgF !== null ? `${lastData.projected5DayAvgF}°F` : '—';

    const v = eng.evaluateGrassSeedTiming({
      grassId: grassSel.value,
      current5DayAvgF: lastData.current5DayAvgF,
      projected5DayAvgF: lastData.projected5DayAvgF,
      preEmergentApplied: preSel.value,
    });

    germDaysEl.textContent = v.germinationDays;
    bannerEl.dataset.status = v.status;
    bannerHeadEl.textContent = v.headline;
    bannerDetEl.textContent = v.detail;
    waterTipEl.textContent = `Planting depth: ${v.grass.seedingDepth}. Watering tip: ${v.wateringTip}`;

    conflictBoxEl.dataset.severity = v.preEmergentConflict.severity;
    conflictBoxEl.textContent = `${v.preEmergentConflict.headline}: ${v.preEmergentConflict.detail}`;

    if (trendBody && Array.isArray(lastData.series)) {
      trendBody.replaceChildren();
      for (const row of lastData.series) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<th scope="row">${row.date}</th><td>${row.kind === 'observed' ? 'NOAA ACIS observed air' : 'NWS forecast air'}</td><td>${row.airHiF}°F / ${row.airLoF}°F</td><td><strong>${row.soilEstF}°F</strong></td>`;
        trendBody.appendChild(tr);
      }
    }
  }

  async function lookupCoords(label, lat, lon) {
    statusEl.textContent = `Checking NOAA ACIS & NWS soil temperatures for ${label}…`;
    try {
      const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
      const res = await fetch(`/api/soil-temp-timing?${q.toString()}`, { headers: { Accept: 'application/json' } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Grass seed lookup failed');
      statusEl.textContent = '';
      lastData = body;
      lastLabel = label;
      renderVerdict();
      if (memory) {
        memory.save(label.toLowerCase(), new Date().toISOString(), { label, lat: Number(lat), lon: Number(lon) });
        renderSaved();
      }
    } catch (err) {
      statusEl.textContent = err.message || 'Temperature data is temporarily unavailable.';
    }
  }

  async function geocodeAndLookup(q) {
    statusEl.textContent = `Finding ${q}…`;
    try {
      const r = await fetch(`/api/national-geocode?q=${encodeURIComponent(q)}`);
      const b = await r.json();
      if (!r.ok || !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) {
        throw new Error('Could not match that U.S. city or ZIP code.');
      }
      const label = b.place
        ? `${b.place}${b.stateCode ? `, ${b.stateCode}` : ''}`
        : b.postcode
        ? `${b.postcode}${b.stateCode ? `, ${b.stateCode}` : ''}`
        : b.displayName || q;
      await lookupCoords(label, b.latitude, b.longitude);
    } catch (err) {
      statusEl.textContent = err.message || 'Location lookup failed. Try "Columbus, OH" or a 5-digit U.S. ZIP code.';
    }
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = (placeInput.value || '').trim();
    if (!q) return;
    try { history.replaceState(null, '', `?q=${encodeURIComponent(q)}`); } catch (_) {}
    geocodeAndLookup(q);
  });

  grassSel?.addEventListener('change', renderVerdict);
  preSel?.addEventListener('change', renderVerdict);

  if (locateBtn && navigator.geolocation) {
    locateBtn.addEventListener('click', () => {
      statusEl.textContent = 'Requesting approximate location…';
      navigator.geolocation.getCurrentPosition(
        (pos) => lookupCoords('Your location', pos.coords.latitude, pos.coords.longitude),
        () => { statusEl.textContent = 'Location permission declined. Enter a U.S. city or ZIP code instead.'; },
        { timeout: 10000, maximumAge: 600000 }
      );
    });
  } else if (locateBtn) {
    locateBtn.hidden = true;
  }

  renderSaved();
  const q0 = (new URLSearchParams(window.location.search).get('q') || '').trim();
  if (q0) {
    placeInput.value = q0;
    geocodeAndLookup(q0);
  } else if (memory && memory.read().length) {
    const first = memory.read()[0];
    if (first.baseline?.lat && first.baseline?.lon) {
      placeInput.value = first.baseline.label || '';
      lookupCoords(first.baseline.label, first.baseline.lat, first.baseline.lon);
    }
  }
})();
