(() => {
  'use strict';

  const form = document.getElementById('soilForm');
  const placeInput = document.getElementById('soilPlace');
  const locateBtn = document.getElementById('soilLocate');
  const statusEl = document.getElementById('soilStatus');
  const resultSection = document.getElementById('soilResult');
  const placeTitleEl = document.getElementById('resultPlaceTitle');
  const avg5El = document.getElementById('avg5Val');
  const proj5El = document.getElementById('proj5Val');
  const latestEl = document.getElementById('latestVal');
  const modelNoteEl = document.getElementById('modelNote');
  const verdictsBox = document.getElementById('verdictsGrid');
  const trendBody = document.getElementById('trendBody');
  const savedBox = document.getElementById('savedSpotsBox');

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

  function addVerdictCard(label, item) {
    if (!item) return;
    const card = document.createElement('article');
    card.className = 'verdict-card';
    const pill = document.createElement('span');
    pill.className = 'verdict-pill';
    pill.dataset.tone = item.status || 'WAIT';
    pill.textContent = label;
    const h3 = document.createElement('h3');
    h3.textContent = item.headline;
    const p = document.createElement('p');
    p.textContent = item.detail;
    card.append(pill, h3, p);
    verdictsBox.appendChild(card);
  }

  function renderResult(label, data) {
    resultSection.hidden = false;
    placeTitleEl.textContent = label || 'Your U.S. location';
    avg5El.textContent = data.current5DayAvgF !== null ? `${data.current5DayAvgF}°F` : '—';
    proj5El.textContent = data.projected5DayAvgF !== null ? `${data.projected5DayAvgF}°F` : '—';
    latestEl.textContent = data.latestSoilEstF !== null ? `${data.latestSoilEstF}°F` : '—';
    modelNoteEl.textContent = data.modelNote || '';

    verdictsBox.replaceChildren();
    const d = data.decisions || {};
    addVerdictCard('Crabgrass Pre-Emergent', d.crabgrass);
    addVerdictCard('Cool-Season Vegetables', d.coolVeg);
    addVerdictCard('Cool-Season Grass Seed', d.coolGrass);
    addVerdictCard('Warm-Season Vegetables', d.warmVeg);
    addVerdictCard('Warm-Season Turf', d.warmGrass);

    if (trendBody && Array.isArray(data.series)) {
      trendBody.replaceChildren();
      for (const row of data.series) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<th scope="row">${row.date}</th><td>${row.kind === 'observed' ? 'NOAA ACIS observed air' : 'NWS forecast air'}</td><td>${row.airHiF}°F / ${row.airLoF}°F</td><td><strong>${row.soilEstF}°F</strong></td>`;
        trendBody.appendChild(tr);
      }
    }
  }

  async function lookupCoords(label, lat, lon) {
    statusEl.textContent = `Checking NOAA ACIS & NWS temperatures for ${label}…`;
    try {
      const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
      const res = await fetch(`/api/soil-temp-timing?${q.toString()}`, { headers: { Accept: 'application/json' } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Soil timing lookup failed');
      statusEl.textContent = '';
      renderResult(label, body);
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

  if (form && placeInput) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = (placeInput.value || '').trim();
      if (!q) return;
      try { history.replaceState(null, '', `?q=${encodeURIComponent(q)}`); } catch (_) {}
      geocodeAndLookup(q);
    });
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
