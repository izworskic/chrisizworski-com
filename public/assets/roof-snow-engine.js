((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RoofSnowEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const DENSITIES = {
    powder: { label: 'Fresh light powder (~5 lb/ft³)', lbPerCuFt: 5 },
    settled: { label: 'Settled mid-winter pack (~15 lb/ft³)', lbPerCuFt: 15 },
    wet: { label: 'Heavy wet snow / slush (~21 lb/ft³)', lbPerCuFt: 21 },
    ice: { label: 'Compacted ice crust (~57 lb/ft³)', lbPerCuFt: 57 },
  };

  function calculateRoofSnowLoad({
    depthInches = 14,
    densityId = 'settled',
    roofSqft = 1800,
    pitch = 'medium',
  } = {}) {
    const d = DENSITIES[densityId] || DENSITIES.settled;
    const inches = Math.min(180, Math.max(0, Number(depthInches) || 0));
    const sqft = Math.min(20000, Math.max(200, Number(roofSqft) || 1800));
    const psf = Math.round(((inches / 12) * d.lbPerCuFt) * 10) / 10;
    const totalLbs = Math.round(psf * sqft);
    const totalTons = Math.round((totalLbs / 2000) * 100) / 100;

    let riskBand = 'LOW';
    let advice = 'Light snow load; normal roof framing handles this comfortably unless wet rain soaks deep snowpack.';
    if (psf >= 30) {
      riskBand = 'HIGH_DAM_RISK';
      advice = 'Heavy structural load (30+ psf). Inspect eaves with a roof rake from the ground and watch for sagging rafters or sticking doors.';
    } else if (psf >= 20) {
      riskBand = 'CAUTION';
      advice = '20+ psf is at or near the design snow load of many older and low-slope roofs (local building codes set it, often 20 to 60+ psf). Rake the lower eaves from the ground before rain or refreezing adds weight.';
    }

    const pitchNote =
      pitch === 'flat' ? 'Low-slope/flat roofs do not shed snow naturally and hold meltwater behind ice dams.' :
      pitch === 'steep' ? 'Steeper pitches shed snow faster but can release heavy roof avalanches onto walkways.' :
      'Moderate pitch holds snowpack long enough for attic heat escape to trigger eave ice dams.';

    return {
      depthInches: inches,
      densityLabel: d.label,
      psf,
      totalLbs,
      totalTons,
      riskBand,
      advice: `${advice} ${pitchNote}`,
    };
  }

  function analyzeFreezeThawPeriods(dailyPeriods = []) {
    const days = [];
    for (let i = 0; i < dailyPeriods.length; i += 2) {
      const a = dailyPeriods[i];
      const b = dailyPeriods[i + 1];
      if (!a) break;
      const hi = Math.max(a.temperature ?? -99, b?.temperature ?? -99);
      const lo = Math.min(a.temperature ?? 999, b?.temperature ?? 999);
      const combinedText = `${a.shortForecast || ''} ${b?.shortForecast || ''}`;
      const rainOnSnow = /rain|sleet|freezing rain|mix/i.test(combinedText);
      const freezeThaw = hi > 32 && lo <= 26;
      days.push({
        name: a.name || `Day ${days.length + 1}`,
        hi,
        lo,
        rainOnSnow,
        freezeThaw,
        shortForecast: a.shortForecast || '',
      });
    }
    const freezeThawCount = days.filter((d) => d.freezeThaw).length;
    const rainDays = days.filter((d) => d.rainOnSnow).length;
    const level = rainDays > 0 && freezeThawCount >= 2 ? 'HIGH_DAM_RISK' : freezeThawCount >= 2 ? 'CAUTION' : 'LOW';
    const summary =
      level === 'HIGH_DAM_RISK'
        ? `${freezeThawCount} freeze-thaw cycles plus liquid precip ahead — high risk of eave ice dams and sudden roof-load weight spikes.`
        : level === 'CAUTION'
        ? `${freezeThawCount} freeze-thaw day/night swings in the 7-day NWS forecast can grow ice dams along poorly insulated eaves.`
        : 'Few daytime-melt / nighttime-refreeze swings over the next 7 days.';

    return { days: days.slice(0, 7), freezeThawCount, rainDays, level, summary };
  }

  return { DENSITIES, calculateRoofSnowLoad, analyzeFreezeThawPeriods };
});
