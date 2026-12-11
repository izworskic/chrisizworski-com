(() => {
  'use strict';

  const eng = window.EzPassCompatibility;
  const tagSel = document.getElementById('ezTag');
  const stateSel = document.getElementById('ezState');
  const box = document.getElementById('ezResultBox');
  const headEl = document.getElementById('ezResultHead');
  const detEl = document.getElementById('ezResultDet');
  const ruleEl = document.getElementById('ezRuleNote');
  const linkEl = document.getElementById('ezStateToolLink');

  function render() {
    if (!eng || !tagSel || !stateSel) return;
    const res = eng.checkCompatibility({
      transponderId: tagSel.value,
      stateCode: stateSel.value,
    });
    box.dataset.status = res.status;
    headEl.textContent = res.headline;
    detEl.textContent = res.detail;
    ruleEl.textContent = res.physicalTagRule;
    if (linkEl) {
      if (res.relatedToolHref) {
        linkEl.hidden = false;
        linkEl.href = res.relatedToolHref;
        linkEl.textContent = `Open ${res.relatedToolLabel} →`;
      } else {
        linkEl.hidden = true;
      }
    }
  }

  tagSel?.addEventListener('change', render);
  stateSel?.addEventListener('change', render);
  render();
})();
