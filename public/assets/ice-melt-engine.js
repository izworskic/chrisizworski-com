((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IceMeltEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const COMPOUNDS = {
    'calcium-chloride': {
      name: 'Calcium Chloride (CaCl2)',
      minTempF: -25,
      baseLbsPer1k: 4.5,
      concreteSafety: 'Moderate — exothermic; remove slush after melting so concrete does not pit.',
      petSafety: 'Use caution — wipe paws after walking.',
    },
    'magnesium-chloride': {
      name: 'Magnesium Chloride (MgCl2)',
      minTempF: -13,
      baseLbsPer1k: 5.0,
      concreteSafety: 'Good — gentler on cured air-entrained concrete than rock salt.',
      petSafety: 'More paw-friendly than NaCl or CaCl2.',
    },
    'rock-salt': {
      name: 'Rock Salt (Sodium Chloride)',
      minTempF: 15,
      baseLbsPer1k: 6.0,
      concreteSafety: 'Harsh — corrosive to rebar/cars and accelerates freeze-thaw spalling.',
      petSafety: 'Irritating to paw pads and toxic if ingested in volume.',
    },
    'potassium-chloride': {
      name: 'Potassium Chloride (KCl)',
      minTempF: 12,
      baseLbsPer1k: 6.5,
      concreteSafety: 'Good — milder on cured concrete and nearby turf.',
      petSafety: 'Lower irritation than rock salt; sweep excess.',
    },
    'pet-safe-cma': {
      name: 'CMA / Pet-Safe Urea Blend',
      minTempF: 15,
      baseLbsPer1k: 7.5,
      concreteSafety: 'Safest — low corrosion and minimal concrete spalling risk.',
      petSafety: 'Pet-safer formulation (non-chloride); still wipe paws after treatment.',
    },
  };

  const SEVERITY = {
    light: { label: 'Light glaze / black ice', mult: 1.0 },
    moderate: { label: 'Moderate ice / packed slush', mult: 1.45 },
    heavy: { label: 'Heavy glaze / refreeze storm', mult: 2.0 },
  };

  function calculateIceMelt({
    sqft = 800,
    tempF = 18,
    compoundId = 'magnesium-chloride',
    severityId = 'moderate',
  } = {}) {
    const comp = COMPOUNDS[compoundId] || COMPOUNDS['magnesium-chloride'];
    const sev = SEVERITY[severityId] || SEVERITY.moderate;
    const area = Math.min(50000, Math.max(50, Number(sqft) || 800));
    const temp = Number.isFinite(Number(tempF)) ? Number(tempF) : 18;

    const lbsPer1k = Math.round(comp.baseLbsPer1k * sev.mult * 10) / 10;
    const totalLbs = Math.round((area / 1000) * lbsPer1k * 10) / 10;
    const bags25 = Math.ceil(totalLbs / 25);
    const bags50 = Math.ceil(totalLbs / 50);

    const effective = temp >= comp.minTempF;
    const recommendedFallback = !effective
      ? temp >= -13 ? 'magnesium-chloride' : 'calcium-chloride'
      : null;

    return {
      sqft: area,
      tempF: temp,
      compoundId,
      compoundName: comp.name,
      minTempF: comp.minTempF,
      effective,
      recommendedFallback,
      lbsPer1k,
      totalLbs,
      bags25,
      bags50,
      concreteSafety: comp.concreteSafety,
      petSafety: comp.petSafety,
      warning: effective
        ? `${comp.name} remains active at ${temp}°F (rated down to ${comp.minTempF}°F).`
        : `Too cold for ${comp.name} (stalls below ${comp.minTempF}°F). Switch to ${COMPOUNDS[recommendedFallback].name} for ${temp}°F pavement.`,
    };
  }

  return { COMPOUNDS, SEVERITY, calculateIceMelt };
});
