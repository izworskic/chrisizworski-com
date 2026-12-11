(() => {
  'use strict';

  const eng = window.SnoqualmiePassEngine;
  const lvlSel = document.getElementById('sqLevel');
  const driveSel = document.getElementById('sqDrive');
  const tiresCheck = document.getElementById('sqTires');
  const trailerCheck = document.getElementById('sqTrailer');
  const carryCheck = document.getElementById('sqCarryChains');
  const verdictBox = document.getElementById('sqVerdictBox');
  const verdictHead = document.getElementById('sqVerdictHead');
  const verdictDet = document.getElementById('sqVerdictDet');

  const signalBadgeEl = document.getElementById('sqSignalBadge');
  const summaryEl = document.getElementById('sqSummary');
  const ksmpMetricsEl = document.getElementById('ksmpMetrics');
  const ksmpTimeEl = document.getElementById('ksmpTime');
  const kelnMetricsEl = document.getElementById('kelnMetrics');
  const kelnTimeEl = document.getElementById('kelnTime');
  const snoqFcEl = document.getElementById('snoqFc');
  const stevFcEl = document.getElementById('stevFc');
  const alertsBoxEl = document.getElementById('sqAlertsBox');
  const refreshBtn = document.getElementById('sqRefreshBtn');

  function renderWsdot() {
    if (!eng || !lvlSel) return;
    const res = eng.evaluateWsdotTraction({
      level: lvlSel.value,
      drivetrain: driveSel.value,
      approvedTractionTires: tiresCheck.checked,
      towingTrailer: trailerCheck.checked,
      carryingChains: carryCheck.checked,
    });
    verdictBox.dataset.status = res.status;
    verdictHead.textContent = res.headline;
    verdictDet.textContent = res.detail;
  }

  function formatStation(st) {
    if (!st) return { main: 'Unavailable', sub: 'Check WSDOT' };
    const temp = st.tempF !== null ? `${st.tempF}°F` : 'temp N/A';
    const vis = st.visibilityMiles !== null ? `${st.visibilityMiles.toFixed(1)} mi vis` : 'vis N/A';
    const wind = st.windMph !== null ? `${st.windMph} mph${st.windGustMph ? ` (gust ${st.windGustMph})` : ''}` : 'wind calm/N/A';
    const obsTime = st.observedAt ? new Date(st.observedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'recent';
    return {
      main: `${temp} · ${vis}`,
      sub: `${wind} · ${st.textDescription || 'Observed'} · ${obsTime}`,
    };
  }

  async function loadCascadeStatus() {
    if (!signalBadgeEl) return;
    signalBadgeEl.textContent = 'Checking Cascade NWS stations…';
    try {
      const r = await fetch('/api/snoqualmie-pass-status', { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const sig = data.weatherSignal || {};
      signalBadgeEl.dataset.signal = sig.signal || 'UNAVAILABLE';
      signalBadgeEl.textContent = sig.label || 'Cascade NWS checked';
      summaryEl.textContent = sig.summary || '';

      const ksmp = formatStation(data.stations?.ksmp);
      const keln = formatStation(data.stations?.keln);
      ksmpMetricsEl.textContent = ksmp.main;
      ksmpTimeEl.textContent = ksmp.sub;
      kelnMetricsEl.textContent = keln.main;
      kelnTimeEl.textContent = keln.sub;

      if (snoqFcEl) {
        const sf = data.forecasts?.snoqualmie;
        snoqFcEl.textContent = sf ? `${sf.name}: ${sf.tempF}°F, ${sf.shortForecast} (${sf.windSpeed})` : 'Forecast unavailable';
      }
      if (stevFcEl) {
        const vf = data.forecasts?.stevens;
        stevFcEl.textContent = vf ? `${vf.name}: ${vf.tempF}°F, ${vf.shortForecast} (${vf.windSpeed})` : 'Forecast unavailable';
      }

      if (Array.isArray(data.alerts) && data.alerts.length) {
        alertsBoxEl.replaceChildren();
        for (const a of data.alerts) {
          const p = document.createElement('p');
          p.style.margin = '4px 0';
          p.style.fontSize = '0.9rem';
          const strong = document.createElement('strong');
          strong.textContent = `${a.event}: `;
          p.append(strong, document.createTextNode(a.headline || 'Active Cascade NWS notice'));
          alertsBoxEl.appendChild(p);
        }
      } else {
        alertsBoxEl.textContent = 'No active NWS winter/wind warnings on zones WAZ303/WAZ302. Always verify WSDOT Mountain Passes for live avalanche holds or chain checkpoints.';
      }
    } catch {
      signalBadgeEl.dataset.signal = 'UNAVAILABLE';
      signalBadgeEl.textContent = 'Cascade NWS feeds unavailable — check WSDOT';
      summaryEl.textContent = 'Weather feeds did not return fresh readings. Check WSDOT Mountain Passes before departing.';
    }
  }

  for (const el of [lvlSel, driveSel, tiresCheck, trailerCheck, carryCheck]) {
    el?.addEventListener('change', renderWsdot);
  }
  refreshBtn?.addEventListener('click', loadCascadeStatus);

  renderWsdot();
  loadCascadeStatus();
})();
