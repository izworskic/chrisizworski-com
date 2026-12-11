((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DewPointEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function computeDewPointF(tempF, rh) {
    const tC = ((Number(tempF) - 32) * 5) / 9;
    const h = Math.min(100, Math.max(1, Number(rh) || 50));
    const a = 17.625;
    const b = 243.04;
    const gamma = Math.log(h / 100) + (a * tC) / (b + tC);
    const dpC = (b * gamma) / (a - gamma);
    return Math.round(((dpC * 9) / 5 + 32) * 10) / 10;
  }

  function classifyComfortBand(dewPointF) {
    const dp = Number(dewPointF);
    if (dp >= 75) return { band: 'MISERABLE', label: 'Oppressive / tropical muggy (75°F+ dew point)' };
    if (dp >= 70) return { band: 'OPPRESSIVE', label: 'Very sticky / oppressive air (70–74°F dew point)' };
    if (dp >= 65) return { band: 'STICKY', label: 'Noticeably humid (65–69°F dew point)' };
    if (dp >= 55) return { band: 'COMFORTABLE', label: 'Comfortable / pleasant (55–64°F dew point)' };
    return { band: 'DRY', label: 'Crisp / dry air (<55°F dew point)' };
  }

  function evaluatePaintHour({ tempF, rh, dewPointF, precipChancePct = 0 } = {}) {
    const t = Number(tempF);
    const h = Number(rh);
    const dp = Number.isFinite(Number(dewPointF)) ? Number(dewPointF) : computeDewPointF(t, h);
    const spread = Math.round((t - dp) * 10) / 10;
    const precip = Number(precipChancePct) || 0;
    const comfort = classifyComfortBand(dp);

    const reasons = [];
    if (t < 50) reasons.push('Air temp below 50°F (slow latex cure)');
    if (t > 85) reasons.push('Air temp above 85°F (flashing / lap marks risk)');
    if (h > 80) reasons.push('RH above 80%');
    if (spread < 5) reasons.push(`Dew-point spread < 5°F (${spread}°F — condensation risk)`);
    if (precip > 25) reasons.push(`Precip chance ${precip}% > 25%`);

    const paintStatus = reasons.length === 0 ? 'GO' : (t >= 45 && t <= 90 && precip <= 30 && spread >= 3 ? 'MARGINAL' : 'NO_GO');
    return {
      dewPointF: dp,
      spreadF: spread,
      comfortBand: comfort.band,
      comfortLabel: comfort.label,
      paintStatus,
      paintReason: reasons.length ? reasons.join('; ') : 'Ideal exterior latex/stain curing conditions.',
    };
  }

  return { computeDewPointF, classifyComfortBand, evaluatePaintHour };
});
