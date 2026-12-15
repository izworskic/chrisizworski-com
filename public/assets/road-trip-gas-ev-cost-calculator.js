(() => {
  'use strict';
  const eng = window.RoadTripCostEngine;
  const ids = ['rtMiles', 'rtMpg', 'rtGasPrice', 'rtEvEff', 'rtHomePct', 'rtHomeRate', 'rtFastRate', 'rtTolls', 'rtRiders', 'rtRoundTrip', 'rtWinter'];
  const el = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));

  const gasEl = document.getElementById('rtGasVal');
  const evEl = document.getElementById('rtEvVal');
  const diffEl = document.getElementById('rtDiffVal');
  const splitEl = document.getElementById('rtSplitVal');

  function render() {
    if (!eng || !el.rtMiles) return;
    const res = eng.calculateRoadTripCost({
      oneWayMiles: el.rtMiles.value,
      roundTrip: el.rtRoundTrip.checked,
      mpg: el.rtMpg.value,
      gasPriceUsd: el.rtGasPrice.value,
      evMiPerKwh: el.rtEvEff.value,
      homeChargePct: el.rtHomePct.value,
      homeRateUsd: el.rtHomeRate.value,
      fastChargeRateUsd: el.rtFastRate.value,
      winterPenalty: el.rtWinter.checked,
      oneWayTollsUsd: el.rtTolls.value,
      riders: el.rtRiders.value,
    });
    gasEl.textContent = `$${res.gasTotalUsd.toFixed(2)} (${res.gasFuelUsd.toFixed(2)} fuel)`;
    evEl.textContent = `$${res.evTotalUsd.toFixed(2)} (${res.evChargeUsd.toFixed(2)} charge)`;
    diffEl.textContent = res.energySavingsEvUsd >= 0
      ? `EV saves $${res.energySavingsEvUsd.toFixed(2)} on energy across ${res.totalMiles.toLocaleString()} mi (plus $${res.tollsTotalUsd.toFixed(2)} tolls).`
      : `Gas is $${Math.abs(res.energySavingsEvUsd).toFixed(2)} cheaper on energy across ${res.totalMiles.toLocaleString()} mi (plus $${res.tollsTotalUsd.toFixed(2)} tolls).`;
    splitEl.textContent = `Per traveler (${el.rtRiders.value}): $${res.gasPerPersonUsd.toFixed(2)} (Gas) vs $${res.evPerPersonUsd.toFixed(2)} (EV).`;
  }

  for (const node of Object.values(el)) {
    node?.addEventListener('change', render);
    node?.addEventListener('input', render);
  }
  render();
})();
