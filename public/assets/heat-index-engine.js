((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HeatIndexEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  function computeHeatIndexF(tempF, rh) {
    const T = Number(tempF);
    const R = Number(rh);
    if (!Number.isFinite(T) || !Number.isFinite(R)) return null;
    if (T < 80) return Math.round(T);

    // Simple Steadman approximation first; use full Rothfusz regression if average >= 80
    const simple = 0.5 * (T + 61.0 + (T - 68.0) * 1.2 + R * 0.094);
    if ((simple + T) / 2 < 80) return Math.round(simple);

    let hi = -42.379
      + 2.04901523 * T
      + 10.14333127 * R
      - 0.22475541 * T * R
      - 0.00683783 * T * T
      - 0.05481717 * R * R
      + 0.00122874 * T * T * R
      + 0.00085282 * T * R * R
      - 0.00000199 * T * T * R * R;

    if (R < 13 && T >= 80 && T <= 112) {
      hi -= ((13 - R) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    } else if (R > 85 && T >= 80 && T <= 87) {
      hi += ((R - 85) / 10) * ((87 - T) / 5);
    }
    return Math.round(hi);
  }

  function computeWindChillF(tempF, windMph) {
    const T = Number(tempF);
    const V = Number(windMph);
    if (!Number.isFinite(T) || !Number.isFinite(V)) return null;
    if (T > 50 || V < 3) return Math.round(T);
    const wc = 35.74 + 0.6215 * T - 35.75 * Math.pow(V, 0.16) + 0.4275 * T * Math.pow(V, 0.16);
    return Math.round(wc);
  }

  function estimateAsphaltTempF(airTempF, sunny = true) {
    const T = Number(airTempF);
    if (!Number.isFinite(T)) return null;
    if (!sunny) return Math.round(T + 5);
    if (T < 60) return Math.round(T + 15);
    if (T >= 77 && T < 86) return Math.round(125 + (T - 77) * 1.1);
    if (T >= 86) return Math.round(135 + (T - 86) * 1.4);
    return Math.round(T + 42);
  }

  function classifyOutdoorSafety({ tempF = 70, rh = 50, windMph = 5, sunny = true } = {}) {
    const T = Number(tempF);
    const asphaltF = estimateAsphaltTempF(T, sunny);

    if (T >= 80) {
      const feelsLikeF = computeHeatIndexF(T, rh);
      let level = 'CAUTION';
      let headline = `Heat Index ${feelsLikeF}°F (Caution)`;
      if (feelsLikeF >= 103) {
        level = 'DANGER';
        headline = `Heat Index ${feelsLikeF}°F (Danger — limit heavy exertion)`;
      } else if (feelsLikeF >= 90) {
        level = 'EXTREME_CAUTION';
        headline = `Heat Index ${feelsLikeF}°F (Extreme Caution)`;
      }
      const dogPawNote = asphaltF >= 125
        ? `Sunlit asphalt est. ${asphaltF}°F — can burn dog paws within 60 seconds; walk on grass or before 8 AM.`
        : `Sunlit asphalt est. ${asphaltF}°F — test pavement with the back of your hand for 7 seconds before walking dogs.`;
      return {
        mode: 'HEAT_INDEX',
        feelsLikeF,
        asphaltF,
        level,
        headline,
        dogPawNote,
      };
    }

    if (T <= 50 && Number(windMph) >= 3) {
      const feelsLikeF = computeWindChillF(T, windMph);
      const level = feelsLikeF <= 0 ? 'DANGER' : feelsLikeF <= 25 ? 'COLD_RISK' : 'CAUTION';
      const headline = feelsLikeF <= 0
        ? `Wind Chill ${feelsLikeF}°F (High frostbite risk — limit skin exposure)`
        : `Wind Chill ${feelsLikeF}°F (${windMph} mph wind)`;
      return {
        mode: 'WIND_CHILL',
        feelsLikeF,
        asphaltF,
        level,
        headline,
        dogPawNote: T <= 32
          ? 'Below freezing — rinse paws after walks if sidewalks have de-icing salt or chemical ice melt.'
          : 'Comfortable pavement temperature for walking.',
      };
    }

    return {
      mode: 'COMFORTABLE',
      feelsLikeF: Math.round(T),
      asphaltF,
      level: 'SAFE',
      headline: `Feels like ${Math.round(T)}°F — comfortable outdoor conditions`,
      dogPawNote: asphaltF >= 125
        ? `Even mild ${Math.round(T)}°F air can push sunlit blacktop to ~${asphaltF}°F; prefer shaded paths or grass.`
        : 'Pavement temperature is safe for normal outdoor activity.',
    };
  }

  return {
    computeHeatIndexF,
    computeWindChillF,
    estimateAsphaltTempF,
    classifyOutdoorSafety,
  };
});
