(() => {
  'use strict';
  const eng = window.GeneratorSizingEngine;
  const listEl = document.getElementById('gnAppList');
  const headIn = document.getElementById('gnHeadroom');
  const runEl = document.getElementById('gnRunVal');
  const surgeEl = document.getElementById('gnSurgeVal');
  const recEl = document.getElementById('gnRecVal');
  const noteEl = document.getElementById('gnNoteVal');

  function buildChecks() {
    if (!eng || !listEl) return;
    listEl.replaceChildren();
    for (const a of eng.APPLIANCES) {
      const label = document.createElement('label');
      label.className = 'check-row';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = a.id;
      cb.checked = a.defaultOn;
      cb.addEventListener('change', render);
      const span = document.createElement('span');
      span.textContent = `${a.label} (${a.runW}W run${a.surgeW ? ` / +${a.surgeW}W surge` : ''})`;
      label.append(cb, span);
      listEl.appendChild(label);
    }
  }

  function render() {
    if (!eng || !listEl) return;
    const picked = [...listEl.querySelectorAll('input:checked')].map((c) => c.value);
    const res = eng.calculateGeneratorSizing(picked, { headroomPct: headIn?.value || 20 });
    runEl.textContent = `${res.runningWatts.toLocaleString()} W`;
    surgeEl.textContent = `${res.totalPeakWatts.toLocaleString()} W peak`;
    recEl.textContent = `${res.recommendedRunningWatts.toLocaleString()}W run / ${res.recommendedStartingWatts.toLocaleString()}W start (${res.recommendedKw} kW+)`;
    noteEl.textContent = `Recommended inlet: ${res.inletAmps}. Est. fuel burn (~50% load): ~${res.gasGallons24h} gal gas / 24h.`;
  }

  headIn?.addEventListener('input', render);
  buildChecks();
  render();
})();
