(() => {
  'use strict';

  const calc = window.BayAreaTolls;
  const bridgeSel = document.getElementById('baBridge');
  const dirSel = document.getElementById('baDir');
  const axleSel = document.getElementById('baAxles');
  const paySel = document.getElementById('baPayment');
  const occInput = document.getElementById('baOcc');
  const tripsInput = document.getElementById('baTrips');
  const commuteCheck = document.getElementById('baCommuteHours');
  const flexCheck = document.getElementById('baFlexTag');

  const tollAmountEl = document.getElementById('baTollAmount');
  const tollNoteEl = document.getElementById('baTollNote');
  const hovWarnEl = document.getElementById('baHovWarn');
  const monthlyEl = document.getElementById('baMonthly');

  const signalBadgeEl = document.getElementById('baySignalBadge');
  const weatherSummaryEl = document.getElementById('baySummary');
  const sfMetricsEl = document.getElementById('sfMetrics');
  const sfTimeEl = document.getElementById('sfTime');
  const oakMetricsEl = document.getElementById('oakMetrics');
  const oakTimeEl = document.getElementById('oakTime');
  const alertsBoxEl = document.getElementById('bayAlertsBox');
  const refreshBtn = document.getElementById('baRefreshBtn');

  // Axle option labels show the multi-axle FasTrak rate in force today.
  function syncAxleLabels() {
    if (!calc || !axleSel || typeof calc.ratesOn !== 'function') return;
    const rates = calc.ratesOn();
    for (const opt of axleSel.options) {
      const row = rates.find((r) => r.axles === opt.value);
      if (row && row.axles !== '2') opt.textContent = `${row.axles} axles ($${row.byPayment.fastrak.toFixed(2)})`;
    }
  }

  function syncDirectionLabels() {
    if (!calc || !bridgeSel || !dirSel) return;
    const br = calc.BRIDGES.find((b) => b.id === bridgeSel.value) || calc.BRIDGES[0];
    dirSel.options[0].textContent = `${br.tolledLabel} — Tolled`;
    dirSel.options[1].textContent = `${br.freeLabel} — $0 Free`;
  }

  function renderToll() {
    if (!calc || !bridgeSel) return;
    syncDirectionLabels();
    const res = calc.calculateBataToll({
      bridgeId: bridgeSel.value,
      direction: dirSel.value,
      axles: axleSel.value,
      payment: paySel.value,
      occupants: occInput.value,
      commuteHours: commuteCheck.checked,
      hasFlexTag: flexCheck.checked,
      crossingsPerMonth: tripsInput.value,
    });
    tollAmountEl.textContent = `$${res.tollDueUsd.toFixed(2)}`;
    tollNoteEl.textContent = res.note;
    if (hovWarnEl) {
      hovWarnEl.hidden = !res.hov2Warning;
      if (res.hov2Warning) {
        const full = `$${res.regularUsd.toFixed(2)}`;
        const hov = `$${Number(res.carpoolUsd).toFixed(2)}`;
        hovWarnEl.textContent = res.bridge.formerlyHov2
          ? `Since the January 2026 BATA policy change, 2-person carpools on San Mateo and Dumbarton pay ${full} (3+ occupants are required for ${hov}).`
          : `2-person vehicles do not qualify for the ${hov} HOV 3+ carpool rate.`;
      }
    }
    if (Number(tripsInput.value) > 0 && res.direction === 'tolled') {
      const saveTxt = res.monthlyCarpoolSavings > 0
        ? ` (saves $${res.monthlyCarpoolSavings.toFixed(2)}/mo with HOV 3+)`
        : '';
      monthlyEl.textContent = `At ${tripsInput.value} tolled crossings/month: $${res.monthlyCost.toFixed(2)}/mo${saveTxt}.`;
    } else if (res.direction === 'free') {
      monthlyEl.textContent = `One-way tolling: ${res.bridge.freeLabel} is $0.`;
    } else {
      monthlyEl.textContent = `Regular 2-axle rate: $${res.regularUsd.toFixed(2)} · HOV 3+ commute carpool: $${res.carpoolUsd ? res.carpoolUsd.toFixed(2) : 'N/A'}.`;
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
        alertsBoxEl.replaceChildren();
        for (const a of data.alerts) {
          const p = document.createElement('p');
          p.style.margin = '4px 0';
          p.style.fontSize = '0.9rem';
          const strong = document.createElement('strong');
          strong.textContent = `${a.event}: `;
          p.append(strong, document.createTextNode(a.headline || 'Active Bay marine advisory'));
          alertsBoxEl.appendChild(p);
        }
      } else {
        alertsBoxEl.textContent = 'No active NWS marine/fog alerts on San Francisco Bay (PZZ530). Always verify 511.org for live bridge traffic incidents.';
      }
    } catch {
      signalBadgeEl.dataset.signal = 'UNAVAILABLE';
      signalBadgeEl.textContent = 'Bay NWS stations unavailable — check 511.org';
      weatherSummaryEl.textContent = 'Weather feeds did not return fresh readings. Check 511.org before crossing.';
    }
  }

  for (const el of [bridgeSel, dirSel, axleSel, paySel, occInput, tripsInput, commuteCheck, flexCheck]) {
    el?.addEventListener('change', renderToll);
    el?.addEventListener('input', renderToll);
  }
  refreshBtn?.addEventListener('click', loadBayWeather);

  syncAxleLabels();
  renderToll();
  loadBayWeather();
})();
