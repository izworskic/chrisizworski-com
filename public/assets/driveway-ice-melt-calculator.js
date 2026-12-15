(() => {
  'use strict';
  const eng = window.IceMeltEngine;
  const sqftIn = document.getElementById('imSqft');
  const tempIn = document.getElementById('imTemp');
  const compSel = document.getElementById('imCompound');
  const sevSel = document.getElementById('imSeverity');

  const lbsEl = document.getElementById('imLbsVal');
  const bagsEl = document.getElementById('imBagsVal');
  const warnBox = document.getElementById('imWarnBox');
  const warnEl = document.getElementById('imWarnVal');
  const safetyEl = document.getElementById('imSafetyNote');

  function render() {
    if (!eng || !sqftIn) return;
    const res = eng.calculateIceMelt({
      sqft: sqftIn.value,
      tempF: tempIn.value,
      compoundId: compSel.value,
      severityId: sevSel.value,
    });
    lbsEl.textContent = `${res.totalLbs} lbs`;
    bagsEl.textContent = `${res.bags50} × 50-lb (${res.bags25} × 25-lb)`;
    if (warnBox) warnBox.className = `metric-box ${res.effective ? 'win' : 'bad'}`;
    warnEl.textContent = res.warning;
    safetyEl.textContent = `Concrete: ${res.concreteSafety} Pets: ${res.petSafety}`;
  }

  for (const el of [sqftIn, tempIn, compSel, sevSel]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
