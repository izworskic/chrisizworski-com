(() => {
  'use strict';

  const calc = window.GoldenGateTolls;
  const dirSel = document.getElementById('ggDir');
  const axleSel = document.getElementById('ggAxles');
  const paySel = document.getElementById('ggPayment');
  const carpoolCheck = document.getElementById('ggCarpool');
  const tripsInput = document.getElementById('ggTrips');
  const tollAmountEl = document.getElementById('ggTollAmount');
  const tollNoteEl = document.getElementById('ggTollNote');
  const savingsEl = document.getElementById('ggSavings');
  const saveTripBtn = document.getElementById('ggSaveBtn');
  const saveStatusEl = document.getElementById('ggSaveStatus');

  const signalBadgeEl = document.getElementById('baySignalBadge');
  const weatherSummaryEl = document.getElementById('baySummary');
  const sfMetricsEl = document.getElementById('sfMetrics');
  const sfTimeEl = document.getElementById('sfTime');
  const oakMetricsEl = document.getElementById('oakMetrics');
  const oakTimeEl = document.getElementById('oakTime');
  const alertsBoxEl = document.getElementById('bayAlertsBox');
  const refreshBtn = document.getElementById('ggRefreshBtn');

  const memory = window.CizMemory
    ? window.CizMemory.createSavedList({
        key: 'ciz:golden-gate:trip:v1',
        maxItems: 3,
      })
    : null;

  function renderToll() {
    if (!calc || !dirSel) return;
    const res = calc.calculateToll({
      direction: dirSel.value,
      axles: axleSel.value,
      payment: paySel.value,
      carpool: carpoolCheck.checked,
      crossingsPerMonth: tripsInput.value,
    });
    tollAmountEl.textContent = `$${res.tollDueUsd.toFixed(2)}`;
    tollNoteEl.textContent = res.note;
    if (Number(tripsInput.value) > 0) {
      savingsEl.textContent = `At ${tripsInput.value} southbound crossings/month: FasTrak = $${res.monthlyFastrak.toFixed(2)} vs. Toll Invoice = $${res.monthlyInvoice.toFixed(2)} (saves $${res.monthlySavingsVsInvoice.toFixed(2)}/mo).`;
    } else {
      savingsEl.textContent = `2026 Southbound 2-axle rates: $${res.fastrakUsd.toFixed(2)} FasTrak · $${res.paygUsd.toFixed(2)} Pay-As-You-Go · $${res.invoiceUsd.toFixed(2)} Toll Invoice.`;
    }
  }

  function formatStation(st) {
    if (!st) return { main: 'Unavailable', sub: 'Check 511.org' };
    const vis = st.visibilityMiles !== null ? `${st.visibilityMiles.toFixed(1)} mi vis` : 'vis N/A';
    const wind = st.windMph !== null ? `${st.windMph} mph${st.windGustMph ? ` (gust ${st.windGustMph})` : ''}` : 'wind N/A';
    const temp = st.tempF !== null ? `${st.tempF}°F` : '';
    const obsTime = st.observedAt ? new Date(st.observedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'recent';
    return {
      main: `${vis} · ${wind}`,
      sub: `${temp ? `${temp} · ` : ''}${st.textDescription || 'Observed'} · ${obsTime}`,
    };
  }

  async function loadBayWeather() {
    if (!signalBadgeEl) return;
    signalBadgeEl.textContent = 'Checking Bay Area NWS stations…';
    try {
      const r = await fetch('/api/golden-gate-status', { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const sig = data.baySignal || {};
      signalBadgeEl.dataset.signal = sig.signal || 'UNAVAILABLE';
      signalBadgeEl.textContent = sig.label || 'Bay NWS signal checked';
      weatherSummaryEl.textContent = sig.summary || '';

      const sf = formatStation(data.stations?.sf);
      const oak = formatStation(data.stations?.oak);
      sfMetricsEl.textContent = sf.main;
      sfTimeEl.textContent = sf.sub;
      oakMetricsEl.textContent = oak.main;
      oakTimeEl.textContent = oak.sub;

      if (Array.isArray(data.alerts) && data.alerts.length) {
        alertsBoxEl.innerHTML = '';
        for (const a of data.alerts) {
          const p = document.createElement('p');
          p.style.margin = '4px 0';
          p.style.fontSize = '0.9rem';
          p.innerHTML = `<strong>${String(a.event).replace(/</g, '&lt;')}</strong>: ${String(a.headline || '').replace(/</g, '&lt;')}`;
          alertsBoxEl.appendChild(p);
        }
      } else {
        alertsBoxEl.textContent = 'No active NWS marine/fog alerts on San Francisco Bay (PZZ530). Always verify 511.org for live traffic incidents.';
      }
    } catch {
      signalBadgeEl.dataset.signal = 'UNAVAILABLE';
      signalBadgeEl.textContent = 'Bay NWS stations unavailable — check 511.org';
      weatherSummaryEl.textContent = 'Weather feeds did not return fresh readings. Check 511.org or goldengate.org before crossing.';
    }
  }

  if (memory) {
    const saved = memory.read()[0];
    if (saved && saved.baseline) {
      if (saved.baseline.direction) dirSel.value = saved.baseline.direction;
      if (saved.baseline.axles) axleSel.value = saved.baseline.axles;
      if (saved.baseline.payment) paySel.value = saved.baseline.payment;
      if (saved.baseline.carpool != null) carpoolCheck.checked = Boolean(saved.baseline.carpool);
      if (saved.baseline.trips != null) tripsInput.value = String(saved.baseline.trips);
      if (saveStatusEl) saveStatusEl.textContent = 'Loaded your saved Golden Gate trip profile on this device.';
    }
    if (saveTripBtn) {
      saveTripBtn.addEventListener('click', () => {
        memory.save('default-gg-trip', new Date().toISOString(), {
          direction: dirSel.value,
          axles: axleSel.value,
          payment: paySel.value,
          carpool: carpoolCheck.checked,
          trips: Number(tripsInput.value) || 0,
        });
        if (saveStatusEl) saveStatusEl.textContent = 'Saved your Golden Gate vehicle & payment setup on this device.';
      });
    }
  }

  [dirSel, axleSel, paySel, carpoolCheck, tripsInput].forEach((el) => {
    if (el) el.addEventListener('input', renderToll);
    if (el) el.addEventListener('change', renderToll);
  });
  if (refreshBtn) refreshBtn.addEventListener('click', loadBayWeather);

  renderToll();
  loadBayWeather();
})();
