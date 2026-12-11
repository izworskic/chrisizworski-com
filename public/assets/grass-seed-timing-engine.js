((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrassSeedTiming = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const GRASS_PROFILES = {
    'tall-fescue': {
      id: 'tall-fescue',
      name: 'Tall Fescue',
      season: 'cool',
      minSoilF: 50,
      idealMinF: 55,
      idealMaxF: 68,
      tooHotF: 78,
      germinationDays: '7–14 days',
      seedingDepth: '1/4 to 1/2 inch',
      wateringTip: 'Keep top 1/2 inch consistently damp (2–3 brief mistings per day) until first mow.',
    },
    'perennial-ryegrass': {
      id: 'perennial-ryegrass',
      name: 'Perennial Ryegrass',
      season: 'cool',
      minSoilF: 50,
      idealMinF: 55,
      idealMaxF: 68,
      tooHotF: 78,
      germinationDays: '5–10 days',
      seedingDepth: '1/4 inch',
      wateringTip: 'Fastest cool-season sprout; avoid drying out crust between day 3 and day 8.',
    },
    'kentucky-bluegrass': {
      id: 'kentucky-bluegrass',
      name: 'Kentucky Bluegrass',
      season: 'cool',
      minSoilF: 50,
      idealMinF: 55,
      idealMaxF: 70,
      tooHotF: 78,
      germinationDays: '14–28 days',
      seedingDepth: '1/8 to 1/4 inch',
      wateringTip: 'Slowest cool-season germinator; maintain light surface moisture for 3–4 full weeks.',
    },
    'fine-fescue': {
      id: 'fine-fescue',
      name: 'Fine Fescue (Creeping Red / Chewings)',
      season: 'cool',
      minSoilF: 50,
      idealMinF: 54,
      idealMaxF: 66,
      tooHotF: 76,
      germinationDays: '7–14 days',
      seedingDepth: '1/4 inch',
      wateringTip: 'Performs well in light shade; avoid over-watering once seedlings hit 1.5 inches.',
    },
    bermuda: {
      id: 'bermuda',
      name: 'Bermudagrass',
      season: 'warm',
      minSoilF: 65,
      idealMinF: 68,
      idealMaxF: 85,
      tooHotF: 95,
      germinationDays: '10–21 days',
      seedingDepth: '1/8 inch (press firmly)',
      wateringTip: 'Wait until soil stays >= 65°F; requires warm days and full sun for rapid establishment.',
    },
    zoysia: {
      id: 'zoysia',
      name: 'Zoysiagrass',
      season: 'warm',
      minSoilF: 65,
      idealMinF: 68,
      idealMaxF: 85,
      tooHotF: 95,
      germinationDays: '14–28 days',
      seedingDepth: '1/8 to 1/4 inch',
      wateringTip: 'Seed only after frost risk is gone and 5-day soil stays at or above 65°F–68°F.',
    },
  };

  function evaluatePreEmergentConflict(preEmergentApplied = 'none') {
    if (preEmergentApplied === 'prodiamine_pendimethalin') {
      return {
        blocksSeeding: true,
        severity: 'BLOCKED',
        headline: 'Pre-emergent conflict (Prodiamine / Pendimethalin)',
        detail: 'Standard crabgrass preventers create a chemical barrier that stops grass seed roots for roughly 8 to 16 weeks depending on rate. Wait for the label interval to expire or wait for fall overseeding.',
      };
    }
    if (preEmergentApplied === 'dithiopyr') {
      return {
        blocksSeeding: true,
        severity: 'BLOCKED',
        headline: 'Pre-emergent conflict (Dithiopyr / Dimension)',
        detail: 'Dithiopyr blocks new grass seed germination for roughly 8 to 12 weeks. Verify the exact label re-seeding interval before spreading expensive seed.',
      };
    }
    if (preEmergentApplied === 'mesotrione') {
      return {
        blocksSeeding: false,
        severity: 'SAFE_WITH_LABEL',
        headline: 'Seeding-compatible pre-emergent (Mesotrione / Tenacity)',
        detail: 'Mesotrione can typically be applied at seeding time for cool-season grasses (tall fescue, perennial ryegrass, Kentucky bluegrass). Check label exemptions for fine fescue, Bermuda, and Zoysia.',
      };
    }
    return {
      blocksSeeding: false,
      severity: 'NONE',
      headline: 'No pre-emergent chemical barrier reported',
      detail: 'No spring crabgrass barrier applied; soil temperature and moisture control germination timing.',
    };
  }

  function evaluateGrassSeedTiming({
    grassId = 'tall-fescue',
    current5DayAvgF = null,
    projected5DayAvgF = null,
    preEmergentApplied = 'none',
  } = {}) {
    const grass = GRASS_PROFILES[grassId] || GRASS_PROFILES['tall-fescue'];
    const cur = typeof current5DayAvgF === 'number' && Number.isFinite(current5DayAvgF) ? current5DayAvgF : null;
    const proj = typeof projected5DayAvgF === 'number' && Number.isFinite(projected5DayAvgF) ? projected5DayAvgF : cur;
    const preEmergentConflict = evaluatePreEmergentConflict(preEmergentApplied);

    let status = 'TOO_COLD';
    let headline = `Wait — soil too cold for ${grass.name}`;
    let detail = '';

    if (cur === null) {
      status = 'PREPARE';
      headline = `Look up a U.S. ZIP code for ${grass.name}`;
      detail = `${grass.name} germinates best at ${grass.idealMinF}°F–${grass.idealMaxF}°F (${grass.germinationDays}).`;
    } else if (cur >= grass.tooHotF) {
      status = 'TOO_HOT';
      headline = `Heat stress risk for ${grass.name} (${cur}°F soil)`;
      detail = `5-day average soil temperature (${cur}°F) is at or above ${grass.tooHotF}°F. Seedlings face high heat/disease pressure; consider waiting for late-summer/early-fall cooling.`;
    } else if (cur >= grass.idealMinF) {
      status = 'PLANT_NOW';
      headline = `Prime germination window for ${grass.name} (${cur}°F soil)`;
      detail = `Your 5-day soil average (${cur}°F) is inside the ${grass.idealMinF}°F–${grass.idealMaxF}°F target range. Expected sprout time: ${grass.germinationDays}.`;
    } else if (cur >= grass.minSoilF || (proj !== null && proj >= grass.minSoilF)) {
      status = 'PREPARE';
      headline = `Soil warming toward ${grass.name} window (${cur}°F -> ${proj}°F)`;
      detail = `${grass.name} starts emerging around ${grass.minSoilF}°F and germinates fastest at ${grass.idealMinF}°F–${grass.idealMaxF}°F. Prep seedbed now and watch moisture.`;
    } else {
      status = 'TOO_COLD';
      headline = `Too cold for ${grass.name} (${cur}°F soil)`;
      detail = `${grass.name} seed stays dormant until 5-day soil reaches at least ${grass.minSoilF}°F (ideal ${grass.idealMinF}°F–${grass.idealMaxF}°F). Spreading too early risks washout or bird loss.`;
    }

    return {
      grass,
      status,
      headline,
      detail,
      germinationDays: grass.germinationDays,
      wateringTip: grass.wateringTip,
      preEmergentConflict,
    };
  }

  return {
    GRASS_PROFILES,
    evaluatePreEmergentConflict,
    evaluateGrassSeedTiming,
  };
});
