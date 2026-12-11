(() => {
  'use strict';
  const eng = window.TowingCalcEngine;
  const ids = ['twMaxTow', 'twPayload', 'twPax', 'twCargo', 'twHitch', 'twTrailer', 'twPct'];
  const el = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));

  const tongueEl = document.getElementById('twTongueVal');
  const remPayEl = document.getElementById('twRemPayVal');
  const remTowEl = document.getElementById('twRemTowVal');
  const payBox = document.getElementById('twPayBox');
  const verdictEl = document.getElementById('twVerdictVal');
  const typeEl = document.getElementById('twType');

  function render() {
    if (!eng || !el.twMaxTow) return;
    const res = eng.calculateTowingSafety({
      maxTowLbs: el.twMaxTow.value,
      doorPayloadLbs: el.twPayload.value,
      passengersLbs: el.twPax.value,
      cargoLbs: el.twCargo.value,
      hitchLbs: el.twHitch.value,
      loadedTrailerLbs: el.twTrailer.value,
      tonguePct: el.twPct.value,
      trailerType: typeEl ? typeEl.value : 'bumper',
    });
    tongueEl.textContent = `${res.tongueWeightLbs.toLocaleString()} lbs`;
    remPayEl.textContent = `${res.remainingPayloadLbs.toLocaleString()} lbs (${res.totalPayloadUsedLbs.toLocaleString()} used)`;
    remTowEl.textContent = `${res.remainingTowLbs.toLocaleString()} lbs`;
    if (payBox) payBox.className = `metric-box ${res.verdict === 'OVER_LIMIT' ? 'bad' : res.verdict === 'MARGINAL' ? 'warn' : 'win'}`;
    verdictEl.textContent = `${res.verdict.replace('_', ' ')}: ${res.summary}`;
  }

  for (const node of [...Object.values(el), typeEl]) {
    node?.addEventListener('change', render);
    node?.addEventListener('input', render);
  }
  render();
})();
