((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LawnWateringEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const SPRINKLER_TYPES = {
    fixed_spray: { id: 'fixed_spray', name: 'In-Ground Fixed Spray Pop-Up', rateInHr: 1.5 },
    gear_rotor: { id: 'gear_rotor', name: 'In-Ground Gear-Driven Rotor', rateInHr: 0.5 },
    rotary_nozzle: { id: 'rotary_nozzle', name: 'High-Efficiency Rotary Nozzle (MP Rotator)', rateInHr: 0.4 },
    oscillating: { id: 'oscillating', name: 'Hose-End Oscillating Sprinkler', rateInHr: 0.35 },
    impact: { id: 'impact', name: 'Impulse / Impact Sprinkler', rateInHr: 0.45 },
  };

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function calculateLawnWatering({
    sprinklerType = 'gear_rotor',
    soilType = 'loam', // 'clay', 'loam', 'sandy'
    grassMode = 'cool_established', // 'cool_established', 'warm_established', 'new_seed'
    forecastRainInches = 0,
    avgHighF = 75,
    peakHighF = 80,
  } = {}) {
    const sprinkler = SPRINKLER_TYPES[sprinklerType] || SPRINKLER_TYPES.gear_rotor;
    const rain = Math.max(0, Number(forecastRainInches) || 0);
    const avgH = typeof avgHighF === 'number' && Number.isFinite(avgHighF) ? avgHighF : 72;
    const peakH = typeof peakHighF === 'number' && Number.isFinite(peakHighF) ? peakHighF : avgH;

    if (grassMode === 'new_seed') {
      const heavyRainSkip = rain >= 0.75;
      const minsPerMist = Math.max(4, Math.min(18, Math.round((0.08 / sprinkler.rateInHr) * 60)));
      return {
        sprinkler,
        soilType,
        grassMode,
        forecastRainInches: round2(rain),
        weeklyTargetInches: null,
        netIrrigationInches: null,
        totalWeeklyMinutes: heavyRainSkip ? 0 : minsPerMist * 14,
        sessionsPerWeek: heavyRainSkip ? 0 : 14,
        minutesPerSession: heavyRainSkip ? 0 : minsPerMist,
        cycleAndSoak: false,
        verdict: heavyRainSkip ? 'SKIP_RAIN' : 'NEW_SEED_MIST',
        headline: heavyRainSkip
          ? `Pause regular watering — ${round2(rain)}" NWS rain expected`
          : `Light surface misting: ${minsPerMist} min per zone, 2x daily`,
        detail: heavyRainSkip
          ? 'Significant 7-day rainfall is forecast; check top 1/4 inch soil moisture and mist briefly only on dry windy afternoons.'
          : `New grass seed needs top 1/4" to 1/2" kept damp rather than deep soaking. With ${sprinkler.name} (${sprinkler.rateInHr}"/hr), run ~${minsPerMist} minutes morning and early afternoon.`,
      };
    }

    const isWarm = grassMode === 'warm_established';
    const dormantCutoff = isWarm ? 55 : 50;
    if (avgH < dormantCutoff && peakH < dormantCutoff + 5) {
      return {
        sprinkler,
        soilType,
        grassMode,
        forecastRainInches: round2(rain),
        weeklyTargetInches: 0,
        netIrrigationInches: 0,
        totalWeeklyMinutes: 0,
        sessionsPerWeek: 0,
        minutesPerSession: 0,
        cycleAndSoak: false,
        verdict: 'DORMANT_COOL',
        headline: 'Turn sprinklers OFF — cool/dormant weather',
        detail: `7-day NWS average high (${Math.round(avgH)}°F) is below ${dormantCutoff}°F active growth range. Turf evapotranspiration is minimal and regular irrigation risks disease or freeze damage.`,
      };
    }

    let weeklyTarget = isWarm ? 0.85 : 1.0;
    if (!isWarm && avgH >= 85) weeklyTarget += 0.25;
    if (isWarm && avgH >= 90) weeklyTarget += 0.25;
    weeklyTarget = round2(weeklyTarget);

    const netInches = Math.max(0, round2(weeklyTarget - rain));
    if (netInches < 0.15) {
      return {
        sprinkler,
        soilType,
        grassMode,
        forecastRainInches: round2(rain),
        weeklyTargetInches: weeklyTarget,
        netIrrigationInches: 0,
        totalWeeklyMinutes: 0,
        sessionsPerWeek: 0,
        minutesPerSession: 0,
        cycleAndSoak: false,
        verdict: 'SKIP_RAIN',
        headline: `Skip sprinklers this week (${round2(rain)}" NWS rain covers ${weeklyTarget}" need)`,
        detail: `Forecast rain meets or nearly meets your weekly ${weeklyTarget}" turf moisture target. Re-check if forecast thunderstorms miss your neighborhood.`,
      };
    }

    const totalWeeklyMinutes = Math.round((netInches / sprinkler.rateInHr) * 60);
    const sessionsPerWeek = soilType === 'sandy' ? 3 : 2;
    const minutesPerSession = Math.max(5, Math.round(totalWeeklyMinutes / sessionsPerWeek));
    const cycleAndSoak = soilType === 'clay' && minutesPerSession > 15;
    const cycleMinutes = cycleAndSoak ? Math.ceil(minutesPerSession / 2) : minutesPerSession;

    return {
      sprinkler,
      soilType,
      grassMode,
      forecastRainInches: round2(rain),
      weeklyTargetInches: weeklyTarget,
      netIrrigationInches: netInches,
      totalWeeklyMinutes,
      sessionsPerWeek,
      minutesPerSession,
      cycleAndSoak,
      cycleMinutes,
      verdict: 'WATER_NOW',
      headline: cycleAndSoak
        ? `Run ${minutesPerSession} min/zone (${sessionsPerWeek}x/week) split as 2 × ${cycleMinutes} min cycles`
        : `Run ${minutesPerSession} min per zone, ${sessionsPerWeek}x per week`,
      detail: `Target ${weeklyTarget}"/wk minus ${round2(rain)}" NWS forecast rain = ${netInches}" needed (${totalWeeklyMinutes} total min/week with ${sprinkler.name} at ${sprinkler.rateInHr}"/hr).${cycleAndSoak ? ' Clay soil runoff warning: split each watering into two ' + cycleMinutes + '-minute cycles with a 30-minute soak pause between.' : ' Water between 5:00 AM and 9:00 AM to minimize evaporation and fungal stress.'}`,
    };
  }

  return {
    SPRINKLER_TYPES,
    calculateLawnWatering,
  };
});
