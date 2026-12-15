(() => {
  'use strict';

  const form = document.getElementById('hiForm');
  const placeInput = document.getElementById('hiPlace');
  const locateBtn = document.getElementById('hiLocate');
  const statusEl = document.getElementById('hiStatus');
  const savedBox = document.getElementById('savedSpotsBox');

  const resultSection = document.getElementById('hiResult');
  const titleEl = document.getElementById('hiResultTitle');
  const feelsEl = document.getElementById('hiFeelsVal');
  const asphaltEl = document.getElementById('hiAsphaltVal');
  const peakEl = document.getElementById('hiPeakVal');
  const bannerEl = document.getElementById('hiBanner');
  const bannerHeadEl = document.getElementById('hiBannerHead');
  const bannerDetEl = document.getElementById('hiBannerDet');
  const hoursBody = document.getElementById('hiHoursBody');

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

  function renderResult(label, data) {
    resultSection.hidden = false;
    titleEl.textContent = label || 'Your U.S. location';
    const cur = data.current || {};
    feelsEl.textContent = cur.feelsLikeF !== undefined ? `${cur.feelsLikeF}°F` : '—';
    asphaltEl.textContent = cur.asphaltF !== undefined ? `${cur.asphaltF}°F est.` : '—';
    peakEl.textContent = data.peakHeatHour ? `${data.peakHeatHour.tempF}°F (${data.peakHeatHour.feelsLikeF}°F feels)` : '—';

    bannerEl.dataset.level = cur.level || 'SAFE';
    bannerHeadEl.textContent = cur.headline || 'Outdoor check loaded';
    bannerDetEl.textContent = cur.dogPawNote || '';

    if (hoursBody && Array.isArray(data.hours)) {
      hoursBody.replaceChildren();
      for (const h of data.hours) {
        const tm = new Date(h.startTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const tr = document.createElement('tr');
        tr.innerHTML = `<th scope="row">${tm}</th><td>${h.tempF}°F / ${h.rh}% RH / ${h.windMph} mph</td><td><strong>${h.feelsLikeF}°F</strong></td><td>${h.asphaltF}°F</td><td>${h.shortForecast}</td>`;
        hoursBody.appendChild(tr);
      }
    }
  }

  async function lookupCoords(label, lat, lon) {
    statusEl.textContent = `Checking live NWS Heat Index, Wind Chill & pavement forecast for ${label}…`;
    try {
      const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
      const res = await fetch(`/api/heat-index-safety?${q.toString()}`, { headers: { Accept: 'application/json' } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Heat safety lookup failed');
      statusEl.textContent = '';
      renderResult(label, body);
      if (memory) {
        memory.save(label.toLowerCase(), new Date().toISOString(), { label, lat: Number(lat), lon: Number(lon) });
        renderSaved();
      }
    } catch (err) {
      statusEl.textContent = err.message || 'NWS hourly safety forecast is temporarily unavailable.';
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
