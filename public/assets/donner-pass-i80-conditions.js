(() => {
  'use strict';

  const eng = window.DonnerPassEngine;
  const lvlSel = document.getElementById('dpLevel');
  const driveSel = document.getElementById('dpDrive');
  const tireSel = document.getElementById('dpSnowTires');
  const treadSel = document.getElementById('dpTread');
  const trailerCheck = document.getElementById('dpTrailer');
  const carryCheck = document.getElementById('dpCarryChains');
  const verdictBox = document.getElementById('dpVerdictBox');
  const verdictHead = document.getElementById('dpVerdictHead');
  const verdictDet = document.getElementById('dpVerdictDet');

  const signalBadgeEl = document.getElementById('dpSignalBadge');
  const summaryEl = document.getElementById('dpSummary');
  const kbluMetricsEl = document.getElementById('kbluMetrics');
  const kbluTimeEl = document.getElementById('kbluTime');
  const ktvlMetricsEl = document.getElementById('ktvlMetrics');
  const ktvlTimeEl = document.getElementById('ktvlTime');
  const donnerFcEl = document.getElementById('donnerFc');
  const echoFcEl = document.getElementById('echoFc');
  const alertsBoxEl = document.getElementById('dpAlertsBox');
  const refreshBtn = document.getElementById('dpRefreshBtn');

  function renderChainDecision() {
    if (!eng || !lvlSel) return;
    const res = eng.evaluateCaltransChainControl({
      level: lvlSel.value,
      drivetrain: driveSel.value,
      snowTires: tireSel.value,
      treadDepth: treadSel.value,
      towingTrailer: trailerCheck.checked,
      carryingChains: carryCheck.checked,
    });
    verdictBox.dataset.status = res.status;
    verdictHead.textContent = res.headline;
    verdictDet.textContent = res.detail;
  }

  function formatStation(st) {
    if (!st) return { main: 'Unavailable', sub: 'Check QuickMap' };
    const temp = st.tempF !== null ? `${st.tempF}°F` : 'temp N/A';
    const vis = st.visibilityMiles !== null ? `${st.visibilityMiles.toFixed(1)} mi vis` : 'vis N/A';
    const wind = st.windMph !== null ? `${st.windMph} mph${st.windGustMph ? ` (gust ${st.windGustMph})` : ''}` : 'wind calm/N/A';
    const obsTime = st.observedAt ? new Date(st.observedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'recent';
    return {
      main: `${temp} · ${vis}`,
      sub: `${wind} · ${st.textDescription || 'Observed'} · ${obsTime}`,
    };
  }

  async function loadSierraStatus() {
    if (!signalBadgeEl) return;
    signalBadgeEl.textContent = 'Checking Sierra Nevada NWS stations…';
    try {
      const r = await fetch('/api/donner-pass-status', { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const sig = data.weatherSignal || {};
      signalBadgeEl.dataset.signal = sig.signal || 'UNAVAILABLE';
      signalBadgeEl.textContent = sig.label || 'Sierra NWS checked';
      summaryEl.textContent = sig.summary || '';

      const kblu = formatStation(data.stations?.kblu);
      const ktvl = formatStation(data.stations?.ktvl);
      kbluMetricsEl.textContent = kblu.main;
      kbluTimeEl.textContent = kblu.sub;
      ktvlMetricsEl.textContent = ktvl.main;
      ktvlTimeEl.textContent = ktvl.sub;

      if (donnerFcEl) {
        const df = data.forecasts?.donner;
        donnerFcEl.textContent = df ? `${df.name}: ${df.tempF}°F, ${df.shortForecast} (${df.windSpeed})` : 'Forecast unavailable';
      }
      if (echoFcEl) {
        const ef = data.forecasts?.echo;
        echoFcEl.textContent = ef ? `${ef.name}: ${ef.tempF}°F, ${ef.shortForecast} (${ef.windSpeed})` : 'Forecast unavailable';
      }

      if (Array.isArray(data.alerts) && data.alerts.length) {
        alertsBoxEl.replaceChildren();
        for (const a of data.alerts) {
          const p = document.createElement('p');
          p.style.margin = '4px 0';
          p.style.fontSize = '0.9rem';
          const strong = document.createElement('strong');
          strong.textContent = `${a.event}: `;
          p.append(strong, document.createTextNode(a.headline || 'Active Sierra NWS notice'));
          alertsBoxEl.appendChild(p);
        }
      } else {
        alertsBoxEl.textContent = 'No active NWS winter/wind warnings on zones CAZ133/CAZ136/NVZ002. Always check Caltrans QuickMap for active R1/R2 chain controls.';
      }
    } catch {
      signalBadgeEl.dataset.signal = 'UNAVAILABLE';
      signalBadgeEl.textContent = 'Sierra NWS feeds unavailable — check QuickMap';
      summaryEl.textContent = 'Weather feeds did not return fresh readings. Check Caltrans QuickMap or 1-800-427-7623.';
    }
  }

  for (const el of [lvlSel, driveSel, tireSel, treadSel, trailerCheck, carryCheck]) {
    el?.addEventListener('change', renderChainDecision);
  }
  refreshBtn?.addEventListener('click', loadSierraStatus);

  renderChainDecision();
  loadSierraStatus();
})();
