(() => {
  'use strict';

  const eng = window.NyThruwayEngine;
  const routeBtns = [...document.querySelectorAll('[data-route-pill]')];
  const axleBtns = [...document.querySelectorAll('[data-axle-pill]')];
  const customWrap = document.getElementById('nytCustomWrap');
  const milesIn = document.getElementById('nytMiles');
  const roundChk = document.getElementById('nytRoundTrip');
  const tripsIn = document.getElementById('nytAnnualTrips');

  const nyEl = document.getElementById('nytEzVal');
  const nonNyEl = document.getElementById('nytNonNyVal');
  const nyBar = document.getElementById('nytNyBar');
  const nonNyBar = document.getElementById('nytNonNyBar');
  const saveEl = document.getElementById('nytSaveVal');
  const noteEl = document.getElementById('nytNote');
  const annualTxt = document.getElementById('nytAnnualVal');
  const legLabel = document.getElementById('nytStripLeg');
  const svgStrip = document.getElementById('nytSvgStrip');

  let activeRoute = 'buffalo-albany';
  let activeAxle = 1;

  const STOPS = [
    { name: 'Buffalo (Ex 50)', x: 52 },
    { name: 'Rochester (Ex 46)', x: 158 },
    { name: 'Syracuse (Ex 36)', x: 268 },
    { name: 'Albany (Ex 24)', x: 382 },
    { name: 'Woodbury (Ex 16)', x: 486 },
    { name: 'Cuomo Br.', x: 568 },
    { name: 'NYC Line', x: 642 },
  ];

  function renderSvgStrip(seg, isCustom) {
    if (!svgStrip) return;
    const ns = 'http://www.w3.org/2000/svg';
    svgStrip.replaceChildren();
    const mk = (tag, attrs) => {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      return el;
    };

    const y = 42;
    svgStrip.append(mk('line', { x1: STOPS[0].x, y1: y, x2: STOPS[STOPS.length - 1].x, y2: y, stroke: '#2c4c6e', 'stroke-width': 8, 'stroke-linecap': 'round' }));
    if (!isCustom && Array.isArray(seg)) {
      const xA = STOPS[seg[0]]?.x ?? 52;
      const xB = STOPS[seg[1]]?.x ?? 382;
      if (seg[0] === seg[1]) {
        svgStrip.append(mk('circle', { cx: xA, cy: y, r: 15, fill: 'rgba(245,158,11,0.32)', stroke: '#fbbf24', 'stroke-width': 2 }));
      } else {
        svgStrip.append(mk('line', { x1: xA, y1: y, x2: xB, y2: y, stroke: '#fbbf24', 'stroke-width': 8, 'stroke-linecap': 'round' }));
      }
    }

    STOPS.forEach((st, idx) => {
      const active = !isCustom && idx >= seg[0] && idx <= seg[1];
      svgStrip.append(mk('circle', { cx: st.x, cy: y, r: active ? 8 : 5.5, fill: active ? '#10b981' : '#64748b', stroke: '#ffffff', 'stroke-width': 2 }));
      const lbl = mk('text', { x: st.x, y: idx % 2 === 0 ? 18 : 74, fill: active ? '#ffffff' : '#94a3b8', 'font-size': '11', 'font-weight': active ? '700' : '400', 'text-anchor': 'middle' });
      lbl.textContent = st.name;
      svgStrip.append(lbl);
    });
  }

  function render() {
    if (!eng) return;
    if (customWrap) customWrap.hidden = activeRoute !== 'custom';
    const res = eng.calculateNyThruway({
      routeId: activeRoute,
      customMiles: milesIn?.value || 100,
      roundTrip: Boolean(roundChk?.checked),
      axleMultiplier: activeAxle,
    });
    const ann = eng.calculateAnnualTagSavings({
      routeId: activeRoute,
      customMiles: milesIn?.value || 100,
      roundTrip: Boolean(roundChk?.checked),
      axleMultiplier: activeAxle,
      tripsPerYear: tripsIn?.value || 10,
    });

    nyEl.textContent = `$${res.nyEzPassUsd.toFixed(2)}`;
    nonNyEl.textContent = `$${res.nonNyRateUsd.toFixed(2)}`;
    const maxFare = Math.max(res.nonNyRateUsd, 0.01);
    if (nyBar) nyBar.style.width = `${Math.round((res.nyEzPassUsd / maxFare) * 100)}%`;
    if (nonNyBar) nonNyBar.style.width = '100%';

    saveEl.textContent = `NY E-ZPass saves $${res.savingsUsd.toFixed(2)} vs. non-NY E-ZPass / Tolls by Mail (${res.miles} mi${res.roundTrip && !res.oneWayCollectionOnly ? ' × 2 round trip' : ''})${res.estimate ? ', estimate' : ''}.`;
    noteEl.textContent = res.note;
    if (legLabel) legLabel.textContent = res.label;
    if (annualTxt) annualTxt.textContent = `${ann.tripsPerYear} trips/yr: NY E-ZPass saves $${ann.annualSavingsUsd.toFixed(2)}/year.`;

    renderSvgStrip(res.seg, activeRoute === 'custom');
  }

  // Reference table & preset pill sublabels: refresh for the visitor's day (including the Jan 1, 2027 step).
  document.querySelectorAll('[data-nyt-row]').forEach((row) => {
    if (!eng) return;
    const res = eng.calculateNyThruway({ routeId: row.getAttribute('data-nyt-row') });
    const ny = row.querySelector('[data-nyt="ny"]');
    const non = row.querySelector('[data-nyt="non"]');
    if (ny) ny.textContent = `$${res.nyEzPassUsd.toFixed(2)}`;
    if (non) non.textContent = `$${res.nonNyRateUsd.toFixed(2)}`;
  });

  document.querySelectorAll('[data-pill-fare]').forEach((el) => {
    if (!eng) return;
    const res = eng.calculateNyThruway({ routeId: el.getAttribute('data-pill-fare') });
    el.textContent = `$${res.nyEzPassUsd.toFixed(2)} vs $${res.nonNyRateUsd.toFixed(2)}`;
  });

  for (const btn of routeBtns) {
    btn.addEventListener('click', () => {
      activeRoute = btn.dataset.routePill;
      for (const b of routeBtns) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      render();
    });
  }

  for (const btn of axleBtns) {
    btn.addEventListener('click', () => {
      activeAxle = Number(btn.dataset.axlePill) || 1;
      for (const b of axleBtns) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      render();
    });
  }

  for (const el of [milesIn, roundChk, tripsIn]) {
    el?.addEventListener('input', render);
    el?.addEventListener('change', render);
  }
  render();
})();
