(() => {
  'use strict';

  const eng = window.I70CorridorEngine;
  const driveSel = document.getElementById('i70Drive');
  const tireSel = document.getElementById('i70Tire');
  const treadSel = document.getElementById('i70Tread');
  const lawSel = document.getElementById('i70Law');
  const chainsCheck = document.getElementById('i70Chains');
  const tractionBox = document.getElementById('tractionVerdict');
  const tractionHead = document.getElementById('tractionHeadline');
  const tractionDet = document.getElementById('tractionDetail');

  const feetInput = document.getElementById('tunnelFeet');
  const inchesInput = document.getElementById('tunnelInches');
  const hazmatCheck = document.getElementById('tunnelHazmat');
  const tunnelBox = document.getElementById('tunnelVerdict');
  const tunnelHead = document.getElementById('tunnelHeadline');
  const tunnelDet = document.getElementById('tunnelDetail');

  const signalBadgeEl = document.getElementById('i70SignalBadge');
  const weatherSummaryEl = document.getElementById('i70Summary');
  const kccuMetricsEl = document.getElementById('kccuMetrics');
  const kccuTimeEl = document.getElementById('kccuTime');
  const klxvMetricsEl = document.getElementById('klxvMetrics');
  const klxvTimeEl = document.getElementById('klxvTime');
  const tunnelFcEl = document.getElementById('tunnelFc');
  const vailFcEl = document.getElementById('vailFc');
  const alertsBoxEl = document.getElementById('i70AlertsBox');
  const refreshBtn = document.getElementById('i70RefreshBtn');

  function renderTraction() {
    if (!eng || !driveSel) return;
    const res = eng.evaluateTractionLaw({
      drivetrain: driveSel.value,
      tireType: tireSel.value,
      treadDepth: treadSel.value,
      activeLaw: lawSel.value,
      carryingChainsOrAtd: chainsCheck.checked,
    });
    tractionBox.dataset.status = res.status;
    tractionHead.textContent = res.headline;
    tractionDet.textContent = res.fineStandard
      ? `${res.detail} CDOT lists the penalty for noncompliance as a $${res.fineBase} fine plus a $${res.fineSurcharge} surcharge ($${res.fineStandard} total).`
      : res.detail;
  }

  function renderTunnel() {
    if (!eng || !feetInput) return;
    const res = eng.evaluateTunnelClearance({
      feet: feetInput.value,
      inches: inchesInput.value,
      hazmat: hazmatCheck.checked,
    });
    tunnelBox.dataset.status = res.allowedInTunnel ? 'COMPLIANT' : 'BYPASS';
    tunnelHead.textContent = res.headline;
    tunnelDet.textContent = res.reason;
  }

  function formatStation(st) {
    if (!st) return { main: 'Unavailable', sub: 'Check COtrip.org' };
    const temp = st.tempF !== null ? `${st.tempF}°F` : 'temp N/A';
    const vis = st.visibilityMiles !== null ? `${st.visibilityMiles.toFixed(1)} mi vis` : 'vis N/A';
    const wind = st.windMph !== null ? `${st.windMph} mph${st.windGustMph ? ` (gust ${st.windGustMph})` : ''}` : 'wind calm/N/A';
    const obsTime = st.observedAt ? new Date(st.observedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'recent';
    return {
      main: `${temp} · ${vis}`,
      sub: `${wind} · ${st.textDescription || 'Observed'} · ${obsTime}`,
    };
  }

  async function loadCorridorStatus() {
    if (!signalBadgeEl) return;
    signalBadgeEl.textContent = 'Checking Colorado NWS stations…';
    try {
      const r = await fetch('/api/i70-corridor-status', { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const sig = data.weatherSignal || {};
      signalBadgeEl.dataset.signal = sig.signal || 'UNAVAILABLE';
      signalBadgeEl.textContent = sig.label || 'Corridor weather checked';
      weatherSummaryEl.textContent = sig.summary || '';

      const kccu = formatStation(data.stations?.kccu);
      const klxv = formatStation(data.stations?.klxv);
      kccuMetricsEl.textContent = kccu.main;
      kccuTimeEl.textContent = kccu.sub;
      klxvMetricsEl.textContent = klxv.main;
      klxvTimeEl.textContent = klxv.sub;

      if (tunnelFcEl) {
        const tf = data.forecasts?.tunnel;
        tunnelFcEl.textContent = tf ? `${tf.name}: ${tf.tempF}°F, ${tf.shortForecast} (${tf.windSpeed})` : 'Forecast unavailable';
      }
      if (vailFcEl) {
        const vf = data.forecasts?.vail;
        vailFcEl.textContent = vf ? `${vf.name}: ${vf.tempF}°F, ${vf.shortForecast} (${vf.windSpeed})` : 'Forecast unavailable';
      }

      if (Array.isArray(data.alerts) && data.alerts.length) {
        alertsBoxEl.replaceChildren();
        for (const a of data.alerts) {
          const p = document.createElement('p');
          p.style.margin = '4px 0';
          p.style.fontSize = '0.9rem';
          const strong = document.createElement('strong');
          strong.textContent = `${a.event}: `;
          p.append(strong, document.createTextNode(a.headline || 'Active high-country NWS notice'));
          alertsBoxEl.appendChild(p);
        }
      } else {
        alertsBoxEl.textContent = 'No active NWS winter/wind warnings on high-country zones COZ034/35/39/40. Always verify COtrip.org for live CDOT lane closures.';
      }
    } catch {
      signalBadgeEl.dataset.signal = 'UNAVAILABLE';
      signalBadgeEl.textContent = 'Colorado NWS feeds unavailable — check COtrip.org';
      weatherSummaryEl.textContent = 'Weather feeds did not return fresh readings. Check COtrip.org before driving the I-70 mountain corridor.';
    }
  }

  for (const el of [driveSel, tireSel, treadSel, lawSel, chainsCheck]) {
    el?.addEventListener('change', renderTraction);
  }
  for (const el of [feetInput, inchesInput, hazmatCheck]) {
    el?.addEventListener('input', renderTunnel);
    el?.addEventListener('change', renderTunnel);
  }
  refreshBtn?.addEventListener('click', loadCorridorStatus);

  renderTraction();
  renderTunnel();
  loadCorridorStatus();
})();
