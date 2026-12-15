(() => {
  'use strict';
  const eng = window.LawnLimeEngine;
  const curIn = document.getElementById('llCur');
  const tgtIn = document.getElementById('llTarget');
  const texSel = document.getElementById('llTexture');
  const sqftIn = document.getElementById('llSqft');

  const amEl = document.getElementById('llAmVal');
  const rateEl = document.getElementById('llRateVal');
  const totEl = document.getElementById('llTotalVal');
  const splitBox = document.getElementById('llSplitBox');
  const noteEl = document.getElementById('llNote');

  function render() {
    if (!eng || !curIn) return;
    const res = eng.calculateSoilPhAmendment({
      currentPh: curIn.value,
      targetPh: tgtIn.value,
      soilTexture: texSel.value,
      lawnSqft: sqftIn.value,
    });
    amEl.textContent = res.amendment;
    rateEl.textContent = `${res.lbsPer1k} lbs / 1k sq ft`;
    totEl.textContent = `${res.totalLbs.toLocaleString()} lbs (${res.bags40lb} × 40-lb bags)`;
    if (splitBox) splitBox.className = `metric-box ${res.needsSplit ? 'warn' : 'win'}`;
    noteEl.textContent = res.note;
  }

  for (const el of [curIn, tgtIn, texSel, sqftIn]) {
    el?.addEventListener('change', render);
    el?.addEventListener('input', render);
  }
  render();
})();
