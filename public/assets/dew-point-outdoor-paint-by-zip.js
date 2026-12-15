(() => {
  'use strict';
  const statusEl = document.getElementById('dpStatus');
  const resultEl = document.getElementById('dpResult');
  const titleEl = document.getElementById('dpResultTitle');
  const dpEl = document.getElementById('dpNowVal');
  const spreadEl = document.getElementById('dpSpreadVal');
  const goCntEl = document.getElementById('dpGoCntVal');
  const bannerEl = document.getElementById('dpBanner');
  const bannerHeadEl = document.getElementById('dpBannerHead');
  const bannerDetEl = document.getElementById('dpBannerDet');
  const hoursBody = document.getElementById('dpHoursBody');

  window.CizZipSpots?.bind({
    storageKey: 'ciz:dew-point:spots:v1',
    form: document.getElementById('dpForm'),
    placeInput: document.getElementById('dpPlace'),
    locateBtn: document.getElementById('dpLocate'),
    statusEl,
    savedBox: document.getElementById('savedSpotsBox'),
    onResolve: async (label, lat, lon) => {
      statusEl.textContent = `Checking live 48-hour NWS dew point & exterior paint windows for ${label}…`;
      try {
        const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
        const r = await fetch(`/api/dew-point-window?${q.toString()}`, { headers: { Accept: 'application/json' } });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Dew point forecast failed');

        resultEl.hidden = false;
        const cur = body.current || {};
        titleEl.textContent = `${label || 'Your U.S. location'} — NWS Dew Point & Paint Windows`;
        dpEl.textContent = cur.dewPointF !== undefined ? `${cur.dewPointF}°F` : '—';
        spreadEl.textContent = cur.spreadF !== undefined ? `+${cur.spreadF}°F spread` : '—';
        goCntEl.textContent = `${body.goHoursCount || 0} GO hours (48h)`;

        if (bannerEl) bannerEl.dataset.level = cur.paintStatus || 'MARGINAL';
        bannerHeadEl.textContent = `${cur.comfortLabel || 'Live dew point'} · Paint window: ${cur.paintStatus || 'CHECK'}`;
        bannerDetEl.textContent = cur.paintReason || '';
        statusEl.textContent = '';

        hoursBody.replaceChildren();
        for (const h of body.hours || []) {
          const tr = document.createElement('tr');
          const when = new Date(h.startTime).toLocaleTimeString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
          const cells = [when, `${h.tempF}°F / ${h.rh}% RH`, `${h.dewPointF}°F`, `${h.spreadF}°F`, `${h.paintStatus}: ${h.paintReason}`];
          cells.forEach((txt, i) => {
            const c = document.createElement(i === 0 ? 'th' : 'td');
            if (i === 0) c.scope = 'row';
            c.textContent = txt;
            tr.appendChild(c);
          });
          hoursBody.appendChild(tr);
        }
        return true;
      } catch (err) {
        statusEl.textContent = err.message || 'NWS dew point forecast unavailable.';
        return false;
      }
    },
  });
})();
