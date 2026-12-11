((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FrozenPipeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function computeWindChillF(tempF, windMph) {
    if (tempF > 50 || windMph < 3) return Math.round(tempF);
    const wc = 35.74 + 0.6215 * tempF - 35.75 * (windMph ** 0.16) + 0.4275 * tempF * (windMph ** 0.16);
    return Math.round(wc);
  }

  function summarizeFreezeWindow(hours = []) {
    let minTempF = Infinity;
    let minWindChillF = Infinity;
    let hoursAtOrBelow32 = 0;
    let hoursAtOrBelow28 = 0;
    let hoursAtOrBelow20 = 0;
    let curRun28 = 0;
    let maxConsecutiveBelow28 = 0;

    for (const h of hours) {
      const t = Number(h.tempF);
      const wc = Number.isFinite(h.windChillF) ? Number(h.windChillF) : t;
      if (!Number.isFinite(t)) continue;
      if (t < minTempF) minTempF = t;
      if (wc < minWindChillF) minWindChillF = wc;
      if (t <= 32) hoursAtOrBelow32 += 1;
      if (t <= 28) {
        hoursAtOrBelow28 += 1;
        curRun28 += 1;
        if (curRun28 > maxConsecutiveBelow28) maxConsecutiveBelow28 = curRun28;
      } else {
        curRun28 = 0;
      }
      if (t <= 20) hoursAtOrBelow20 += 1;
    }

    return {
      minTempF: Number.isFinite(minTempF) ? Math.round(minTempF) : null,
      minWindChillF: Number.isFinite(minWindChillF) ? Math.round(minWindChillF) : null,
      hoursAtOrBelow32,
      hoursAtOrBelow28,
      hoursAtOrBelow20,
      maxConsecutiveBelow28,
    };
  }

  function classifyPipeRisk(summary, { exposure = 'exterior-wall', thermostatF = 66 } = {}) {
    const minT = summary?.minTempF;
    const h28 = summary?.hoursAtOrBelow28 || 0;
    const h20 = summary?.hoursAtOrBelow20 || 0;
    const run28 = summary?.maxConsecutiveBelow28 || 0;
    const therm = Math.min(80, Math.max(45, Number(thermostatF) || 66));

    const exposureOffset =
      exposure === 'crawlspace' ? -6 :
      exposure === 'exterior-wall' ? -4 :
      exposure === 'garage' ? -5 : 0;
    const thermPenalty = therm < 60 ? (60 - therm) * 0.5 : 0;
    const effectiveMin = (minT !== null ? minT : 40) + exposureOffset - thermPenalty;

    if (minT === null) {
      return { level: 'LOW', headline: 'No temperature data available', action: 'Check local NWS forecast.' };
    }
    if (effectiveMin <= 10 || h20 >= 6 || run28 >= 10) {
      return {
        level: 'SEVERE_FREEZE',
        headline: 'Severe pipe-burst risk — drip faucets & heat crawlspaces',
        action: 'Run a slow pencil-thin drip on cold/hot faucets connected to vulnerable walls, open vanity doors, disconnect garden hoses, and keep heat at 65°F+.',
      };
    }
    if (effectiveMin <= 22 || run28 >= 4 || h28 >= 5) {
      return {
        level: 'DRIP_FAUCETS',
        headline: 'Pipe freeze alert — drip vulnerable faucets overnight',
        action: 'Open under-sink cabinet doors on exterior walls, set a slow drip on exposed lines overnight, and cover exterior spigots.',
      };
    }
    if (minT <= 32 || (summary?.hoursAtOrBelow32 || 0) > 0) {
      return {
        level: 'WATCH',
        headline: 'Light freeze ahead — disconnect exterior hoses',
        action: 'Shut off exterior sillcocks and disconnect garden hoses; interior heated plumbing remains low risk.',
      };
    }
    return {
      level: 'LOW',
      headline: 'Low pipe freeze risk over the next 72 hours',
      action: 'Air temperatures stay above freezing thresholds; standard home heating protects supply lines.',
    };
  }

  return { computeWindChillF, summarizeFreezeWindow, classifyPipeRisk };
});
