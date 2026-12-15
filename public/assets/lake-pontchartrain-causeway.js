(() => {
  'use strict';

  const tolls = window.CausewayTolls;
  const tierSel = document.getElementById('tollTier');
  const dirSel = document.getElementById('crossingDir');
  const paySel = document.getElementById('paymentMethod');
  const tripsInput = document.getElementById('monthlyTrips');
  const tollAmountEl = document.getElementById('tollAmount');
  const tollNoteEl = document.getElementById('tollNote');
  const savingsEl = document.getElementById('commuterSavings');
  const saveCommuteBtn = document.getElementById('saveCommuteBtn');
  const commuteStatusEl = document.getElementById('commuteStatus');

  const signalBadgeEl = document.getElementById('weatherSignalBadge');
  const weatherSummaryEl = document.getElementById('weatherSummary');
  const northMetricsEl = document.getElementById('northMetrics');
  const northTimeEl = document.getElementById('northTime');
  const southMetricsEl = document.getElementById('southMetrics');
  const southTimeEl = document.getElementById('southTime');
  const alertsBoxEl = document.getElementById('alertsBox');
  const refreshBtn = document.getElementById('refreshWeatherBtn');

  const memory = window.CizMemory
    ? window.CizMemory.createSavedList({
        key: 'ciz:causeway:commute:v1',
        maxItems: 3,
      })
    : null;

  function renderToll() {
    if (!tolls || !tierSel) return;
    const res = tolls.calculateToll({
      tierId: tierSel.value,
      direction: dirSel.value,
      payment: paySel.value,
      roundTripsPerMonth: tripsInput.value,
    });
    tollAmountEl.textContent = `$${res.tollDueUsd.toFixed(2)}`;
    tollNoteEl.textContent = res.note;
    if (Number(tripsInput.value) > 0) {
      savingsEl.textContent = `At ${tripsInput.value} crossings/month: Toll Tag = $${res.monthlyTagCost.toFixed(2)} vs. Cash = $${res.monthlyCashCost.toFixed(2)} (saves $${res.monthlySavings.toFixed(2)}/mo).`;
    } else {
      savingsEl.textContent = `Standard 1-way southbound: $${res.tagRateUsd.toFixed(2)} Toll Tag vs. $${res.cashRateUsd.toFixed(2)} Cash ($${res.cardRateUsd.toFixed(2)} Credit Card).`;
    }
  }

  function formatStation(st) {
    if (!st) return { main: 'Station unavailable', sub: 'Check thecauseway.us' };
    const vis = st.visibilityMiles !== null ? `${st.visibilityMiles.toFixed(1)} mi vis` : 'vis N/A';
    const wind = st.windMph !== null ? `${st.windMph} mph${st.windGustMph ? ` (gust ${st.windGustMph})` : ''}` : 'wind N/A';
    const temp = st.tempF !== null ? `${st.tempF}°F` : '';
    const obsTime = st.observedAt ? new Date(st.observedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'recent';
    return {
      main: `${vis} · ${wind}`,
      sub: `${temp ? `${temp} · ` : ''}${st.textDescription || 'Observed'} · ${obsTime}`,
    };
  }

  async function loadWeather() {
    if (!signalBadgeEl) return;
    signalBadgeEl.textContent = 'Checking NWS shore stations…';
    try {
      const r = await fetch('/api/causeway-status', { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const sig = data.crossingSignal || {};
      signalBadgeEl.dataset.signal = sig.signal || 'UNAVAILABLE';
      signalBadgeEl.textContent = sig.label || 'NWS signal checked';
      weatherSummaryEl.textContent = sig.summary || '';

      const n = formatStation(data.stations?.north);
      const s = formatStation(data.stations?.south);
      northMetricsEl.textContent = n.main;
      northTimeEl.textContent = n.sub;
      southMetricsEl.textContent = s.main;
      southTimeEl.textContent = s.sub;

      if (Array.isArray(data.alerts) && data.alerts.length) {
        alertsBoxEl.innerHTML = '';
        for (const a of data.alerts) {
          const p = document.createElement('p');
          p.style.margin = '6px 0';
          p.style.fontSize = '0.9rem';
          p.innerHTML = `<strong>${String(a.event).replace(/</g, '&lt;')}</strong>: ${String(a.headline || '').replace(/</g, '&lt;')}`;
          alertsBoxEl.appendChild(p);
        }
      } else {
        alertsBoxEl.textContent = 'No active NWS marine/fog alerts on Lake Pontchartrain (GMZ531). Always check thecauseway.us for accidents or moving maintenance.';
      }
    } catch {
      signalBadgeEl.dataset.signal = 'UNAVAILABLE';
      signalBadgeEl.textContent = 'Live NWS feed unavailable — check thecauseway.us';
      weatherSummaryEl.textContent = 'Weather feeds failed to load. Confirm open lanes and convoy status directly at thecauseway.us/traffic or 1610 AM.';
      northMetricsEl.textContent = 'Unavailable';
      southMetricsEl.textContent = 'Unavailable';
    }
  }

  if (memory) {
    const saved = memory.read()[0];
    if (saved && saved.baseline) {
      if (saved.baseline.tierId) tierSel.value = saved.baseline.tierId;
      if (saved.baseline.direction) dirSel.value = saved.baseline.direction;
      if (saved.baseline.payment) paySel.value = saved.baseline.payment;
      if (saved.baseline.trips != null) tripsInput.value = String(saved.baseline.trips);
      if (commuteStatusEl) commuteStatusEl.textContent = 'Loaded your saved Causeway commute settings on this device.';
    }
    if (saveCommuteBtn) {
      saveCommuteBtn.addEventListener('click', () => {
        memory.save('default-commute', new Date().toISOString(), {
          tierId: tierSel.value,
          direction: dirSel.value,
          payment: paySel.value,
          trips: Number(tripsInput.value) || 0,
        });
        if (commuteStatusEl) commuteStatusEl.textContent = 'Saved your Causeway vehicle, direction, and monthly trip profile on this device.';
      });
    }
  }

  [tierSel, dirSel, paySel, tripsInput].forEach((el) => {
    if (el) el.addEventListener('input', renderToll);
    if (el) el.addEventListener('change', renderToll);
  });
  if (refreshBtn) refreshBtn.addEventListener('click', loadWeather);

  renderToll();
  loadWeather();
})();
