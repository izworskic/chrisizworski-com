((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HddCddEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function dailyDegreeDays(tmaxF, tminF, baseF = 65) {
    const hi = Number(tmaxF);
    const lo = Number(tminF);
    if (!Number.isFinite(hi) || !Number.isFinite(lo)) return { hdd: 0, cdd: 0, avgF: null };
    const avg = (hi + lo) / 2;
    const hdd = Math.round(Math.max(0, baseF - avg) * 10) / 10;
    const cdd = Math.round(Math.max(0, avg - baseF) * 10) / 10;
    return { hdd, cdd, avgF: Math.round(avg * 10) / 10 };
  }

  function estimateWeatherNormalizedCost({
    monthlyBillUsd = 180,
    baseloadUsd = 45,
    actualPeriodHdd = 650,
    comparePeriodHdd = 800,
  } = {}) {
    const bill = Math.max(0, Number(monthlyBillUsd) || 0);
    const base = Math.max(0, Math.min(bill, Number(baseloadUsd) || 0));
    const hddA = Math.max(1, Number(actualPeriodHdd) || 1);
    const hddB = Math.max(0, Number(comparePeriodHdd) || 0);
    const spaceHeatCost = bill - base;
    const costPerHdd = Math.round((spaceHeatCost / hddA) * 1000) / 1000;
    const projectedUsd = Math.round((base + costPerHdd * hddB) * 100) / 100;
    return {
      spaceHeatCostUsd: Math.round(spaceHeatCost * 100) / 100,
      costPerHddUsd: costPerHdd,
      projectedUsd,
    };
  }

  return { dailyDegreeDays, estimateWeatherNormalizedCost };
});
