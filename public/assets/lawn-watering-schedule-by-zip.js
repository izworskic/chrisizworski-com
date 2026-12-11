(() => {
  'use strict';

  const eng = window.LawnWateringEngine;
  const form = document.getElementById('lwForm');
  const placeInput = document.getElementById('lwPlace');
  const sprinklerSel = document.getElementById('lwSprinkler');
  const soilSel = document.getElementById('lwSoil');
  const grassSel = document.getElementById('lwGrass');
  const locateBtn = document.getElementById('lwLocate');
  const statusEl = document.getElementById('lwStatus');
  const savedBox = document.getElementById('savedSpotsBox');

  const resultSection = document.getElementById('lwResult');
  const titleEl = document.getElementById('lwResultTitle');
  const rainValEl = document.getElementById('lwRainVal');
  const highValEl = document.getElementById('lwHighVal');
  const netValEl = document.getElementById('lwNetVal');
  const bannerEl = document.getElementById('lwBanner');
  const bannerHeadEl = document.getElementById('lwBannerHead');
  const bannerDetEl = document.getElementById('lwBannerDet');
  const daysBody = document.getElementById('lwDaysBody');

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

  function renderSchedule() {
    if (!eng || !lastData) return;
    resultSection.hidden = false;
    titleEl.textContent = lastLabel || 'Your U.S. location';

    const calc = eng.calculateLawnWatering({
      sprinklerType: sprinklerSel.value,
      soilType: soilSel.value,
      grassMode: grassSel.value,
      forecastRainInches: lastData.rain7DayInches,
      avgHighF: lastData.avgHighF,
      peakHighF: lastData.peakHighF,
    });

    rainValEl.textContent = `${lastData.rain7DayInches.toFixed(2)}"`;
    highValEl.textContent = lastData.avgHighF !== null ? `${lastData.avgHighF}°F avg (${lastData.peakHighF}°F peak)` : '—';
    netValEl.textContent = calc.netIrrigationInches !== null ? `${calc.netIrrigationInches.toFixed(2)}"` : 'Mist mode';

    bannerEl.dataset.verdict = calc.verdict;
    bannerHeadEl.textContent = calc.headline;
    bannerDetEl.textContent = calc.detail;

    if (daysBody && Array.isArray(lastData.days)) {
      daysBody.replaceChildren();
      for (const d of lastData.days) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<th scope="row">${d.date}</th><td>${d.highF !== null ? `${d.highF}°F` : '—'}</td><td>${d.rainInches.toFixed(2)}"</td>`;
        daysBody.appendChild(tr);
      }
    }
  }

  async function lookupCoords(label, lat, lon) {
    statusEl.textContent = `Checking 7-day NWS rainfall & heat forecast for ${label}…`;
    try {
      const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
      const res = await fetch(`/api/lawn-watering-forecast?${q.toString()}`, { headers: { Accept: 'application/json' } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'NWS rainfall lookup failed');
      statusEl.textContent = '';
      lastData = body;
      lastLabel = label;
      renderSchedule();
      if (memory) {
        memory.save(label.toLowerCase(), new Date().toISOString(), { label, lat: Number(lat), lon: Number(lon) });
        renderSaved();
      }
    } catch (err) {
      statusEl.textContent = err.message || 'NWS forecast is temporarily unavailable.';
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

  for (const el of [sprinklerSel, soilSel, grassSel]) {
    el?.addEventListener('change', renderSchedule);
  }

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
