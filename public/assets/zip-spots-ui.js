((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CizZipSpots = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function bind({ storageKey, form, placeInput, locateBtn, statusEl, savedBox, onResolve }) {
    const memory = typeof window !== 'undefined' && window.CizMemory
      ? window.CizMemory.createSavedList({ key: storageKey, maxItems: 5 })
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
            if (placeInput) placeInput.value = item.baseline.label || '';
            runLookup(item.baseline.label, item.baseline.lat, item.baseline.lon);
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

    async function runLookup(label, lat, lon) {
      const ok = await onResolve(label, lat, lon);
      if (ok && memory) {
        memory.save(String(label || `${lat},${lon}`).toLowerCase(), new Date().toISOString(), {
          label,
          lat: Number(lat),
          lon: Number(lon),
        });
        renderSaved();
      }
    }

    async function geocodeAndLookup(q) {
      if (statusEl) statusEl.textContent = `Finding ${q}…`;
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
        await runLookup(label, b.latitude, b.longitude);
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message || 'Location lookup failed. Try "Columbus, OH" or a 5-digit U.S. ZIP code.';
      }
    }

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = (placeInput?.value || '').trim();
      if (!q) return;
      try { history.replaceState(null, '', `?q=${encodeURIComponent(q)}`); } catch (_) {}
      geocodeAndLookup(q);
    });

    if (locateBtn && typeof navigator !== 'undefined' && navigator.geolocation) {
      locateBtn.addEventListener('click', () => {
        if (statusEl) statusEl.textContent = 'Requesting approximate location…';
        navigator.geolocation.getCurrentPosition(
          (pos) => runLookup('Your location', pos.coords.latitude, pos.coords.longitude),
          () => {
            if (statusEl) statusEl.textContent = 'Location permission declined. Enter a U.S. city or ZIP code instead.';
          },
          { timeout: 10000, maximumAge: 600000 }
        );
      });
    } else if (locateBtn) {
      locateBtn.hidden = true;
    }

    renderSaved();
    const q0 = (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('q') || '' : '').trim();
    if (q0) {
      if (placeInput) placeInput.value = q0;
      geocodeAndLookup(q0);
    } else if (memory && memory.read().length) {
      const first = memory.read()[0];
      if (first.baseline?.lat && first.baseline?.lon) {
        if (placeInput) placeInput.value = first.baseline.label || '';
        runLookup(first.baseline.label, first.baseline.lat, first.baseline.lon);
      }
    }

    return { geocodeAndLookup, runLookup };
  }

  return { bind };
});
