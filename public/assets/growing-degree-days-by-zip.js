(() => {
  'use strict';

  const form = document.getElementById('gddForm');
  const placeInput = document.getElementById('gddPlace');
  const locateBtn = document.getElementById('gddLocate');
  const statusEl = document.getElementById('gddStatus');
  const savedBox = document.getElementById('savedSpotsBox');

  const resultSection = document.getElementById('gddResult');
  const titleEl = document.getElementById('gddResultTitle');
  const ytdEl = document.getElementById('gddYtdVal');
  const projEl = document.getElementById('gddProjVal');
  const obsDaysEl = document.getElementById('gddObsDays');
  const msGrid = document.getElementById('gddMilestones');
  const daysBody = document.getElementById('gddDaysBody');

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
    titleEl.textContent = `${label || 'Your U.S. location'} (${data.location?.year || 2026} Base 50°F)`;
    ytdEl.textContent = `${data.ytdGdd50}`;
    projEl.textContent = `${data.projected7dGdd50}`;
    obsDaysEl.textContent = `${data.observedDaysCount} days`;

    msGrid.replaceChildren();
    for (const m of (data.milestones || [])) {
      const card = document.createElement('article');
      card.className = 'ms-card';
      const pill = document.createElement('span');
      pill.className = 'ms-pill';
      pill.dataset.status = m.status;
      pill.textContent = `${m.status.replace('_', ' ')} (${m.minGdd}–${m.maxGdd})`;
      const h3 = document.createElement('h3');
      h3.textContent = m.name;
      const p = document.createElement('p');
      p.textContent = m.tip;
      card.append(pill, h3, p);
      msGrid.appendChild(card);
    }

    if (daysBody && Array.isArray(data.recentDays)) {
      daysBody.replaceChildren();
      for (const r of data.recentDays) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<th scope="row">${r.date}</th><td>${r.kind === 'observed' ? 'NOAA ACIS observed' : 'NWS forecast'}</td><td>${r.hi}°F / ${r.lo}°F</td><td><strong>+${r.gdd50} GDD50</strong></td>`;
        daysBody.appendChild(tr);
      }
    }
  }

  async function lookupCoords(label, lat, lon) {
    statusEl.textContent = `Computing ${label} year-to-date Base 50°F GDD from NOAA ACIS & NWS…`;
    try {
      const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
      const res = await fetch(`/api/gdd-timing?${q.toString()}`, { headers: { Accept: 'application/json' } });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'GDD lookup failed');
      statusEl.textContent = '';
      renderResult(label, body);
      if (memory) {
        memory.save(label.toLowerCase(), new Date().toISOString(), { label, lat: Number(lat), lon: Number(lon) });
        renderSaved();
      }
    } catch (err) {
      statusEl.textContent = err.message || 'GDD data is temporarily unavailable.';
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
