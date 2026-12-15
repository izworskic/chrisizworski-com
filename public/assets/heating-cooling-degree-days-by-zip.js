(() => {
  'use strict';

  const eng = window.HddCddEngine;
  const billIn = document.getElementById('hcBill');
  const baseIn = document.getElementById('hcBase');
  const cmpIn = document.getElementById('hcCompareHdd');
  const normOut = document.getElementById('hcNormOut');

  const statusEl = document.getElementById('hcStatus');
  const resultEl = document.getElementById('hcResult');
  const titleEl = document.getElementById('hcResultTitle');
  const hddEl = document.getElementById('hcYtdHdd');
  const cddEl = document.getElementById('hcYtdCdd');
  const last30El = document.getElementById('hcLast30');
  const daysBody = document.getElementById('hcDaysBody');

  let last30Hdd = 650;

  function renderCost() {
    if (!eng || !billIn) return;
    const res = eng.estimateWeatherNormalizedCost({
      monthlyBillUsd: billIn.value,
      baseloadUsd: baseIn.value,
      actualPeriodHdd: last30Hdd,
      comparePeriodHdd: cmpIn.value,
    });
    normOut.textContent = `Space-heat cost: $${res.costPerHddUsd.toFixed(3)} per HDD (projected bill at ${cmpIn.value} HDD: $${res.projectedUsd.toFixed(2)}).`;
  }

  for (const el of [billIn, baseIn, cmpIn]) {
    el?.addEventListener('change', renderCost);
    el?.addEventListener('input', renderCost);
  }
  renderCost();

  window.CizZipSpots?.bind({
    storageKey: 'ciz:hdd-cdd:spots:v1',
    form: document.getElementById('hcForm'),
    placeInput: document.getElementById('hcPlace'),
    locateBtn: document.getElementById('hcLocate'),
    statusEl,
    savedBox: document.getElementById('savedSpotsBox'),
    onResolve: async (label, lat, lon) => {
      statusEl.textContent = `Loading NOAA ACIS + NWS Heating/Cooling Degree Days for ${label}…`;
      try {
        const q = new URLSearchParams({ lat: Number(lat).toFixed(2), lon: Number(lon).toFixed(2) });
        const r = await fetch(`/api/hdd-cdd-by-zip?${q.toString()}`, { headers: { Accept: 'application/json' } });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Degree-day lookup failed');
        resultEl.hidden = false;
        titleEl.textContent = `${label || 'Your U.S. location'} (${body.location?.year || 2026} Base 65°F)`;
        hddEl.textContent = `${body.ytdHdd65} HDD`;
        cddEl.textContent = `${body.ytdCdd65} CDD`;
        last30El.textContent = `${body.last30Hdd65} HDD / +${body.fc7Hdd65} 7d`;
        last30Hdd = Math.max(1, body.last30Hdd65 || 650);
        renderCost();
        statusEl.textContent = '';

        daysBody.replaceChildren();
        for (const d of body.recentDays || []) {
          const tr = document.createElement('tr');
          const cells = [d.date, `${d.hi}°F / ${d.lo}°F`, `${d.hdd} HDD`, `${d.cdd} CDD`, d.kind === 'forecast' ? 'NWS 7d Forecast' : 'NOAA Observed'];
          cells.forEach((txt, i) => {
            const c = document.createElement(i === 0 ? 'th' : 'td');
            if (i === 0) c.scope = 'row';
            c.textContent = txt;
            tr.appendChild(c);
          });
          daysBody.appendChild(tr);
        }
        return true;
      } catch (err) {
        statusEl.textContent = err.message || 'NOAA ACIS degree-day service unavailable.';
        return false;
      }
    },
  });
})();
