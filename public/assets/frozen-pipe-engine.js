((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FrozenPipeEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const SAMPLE_COLD_SNAP_HOURS = [
    { startTime: '2026-12-11T22:00:00Z', tempF: 33, windMph: 8, windChillF: 25, shortForecast: 'Mostly Cloudy' },
    { startTime: '2026-12-12T00:00:00Z', tempF: 29, windMph: 10, windChillF: 20, shortForecast: 'Clear' },
    { startTime: '2026-12-12T02:00:00Z', tempF: 24, windMph: 12, windChillF: 13, shortForecast: 'Clear Cold' },
    { startTime: '2026-12-12T04:00:00Z', tempF: 19, windMph: 14, windChillF: 6, shortForecast: 'Frigid' },
    { startTime: '2026-12-12T06:00:00Z', tempF: 14, windMph: 15, windChillF: -1, shortForecast: 'Arctic Dip' },
    { startTime: '2026-12-12T08:00:00Z', tempF: 15, windMph: 13, windChillF: 2, shortForecast: 'Clear Cold' },
    { startTime: '2026-12-12T10:00:00Z', tempF: 21, windMph: 11, windChillF: 9, shortForecast: 'Sunny' },
    { startTime: '2026-12-12T12:00:00Z', tempF: 27, windMph: 10, windChillF: 18, shortForecast: 'Partly Sunny' },
    { startTime: '2026-12-12T14:00:00Z', tempF: 31, windMph: 9, windChillF: 23, shortForecast: 'Partly Cloudy' },
    { startTime: '2026-12-12T16:00:00Z', tempF: 34, windMph: 8, windChillF: 27, shortForecast: 'Clearing' },
    { startTime: '2026-12-12T18:00:00Z', tempF: 28, windMph: 10, windChillF: 19, shortForecast: 'Cold Breeze' },
    { startTime: '2026-12-12T20:00:00Z', tempF: 24, windMph: 11, windChillF: 14, shortForecast: 'Clear' },
  ];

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

  function buildActionChecklist(summary, risk, { exposure = 'exterior-wall', thermostatF = 66 } = {}) {
    const therm = Number(thermostatF) || 66;
    const items = [];
    if (risk.level === 'SEVERE_FREEZE' || risk.level === 'DRIP_FAUCETS') {
      items.push({
        priority: 'urgent',
        text: 'Open sink vanity and cabinet doors on exterior walls to circulate warm indoor air.',
      });
      items.push({
        priority: 'urgent',
        text: 'Run a slow, continuous trickle (warm + cold slightly open) on faucets served by uninsulated runs.',
      });
    }
    if (exposure === 'crawlspace' && risk.level !== 'LOW') {
      items.push({
        priority: 'urgent',
        text: 'Close crawlspace vents and seal rim-joist gaps; verify pipe heat tape on unheated pier runs.',
      });
    } else if (exposure === 'garage' && risk.level !== 'LOW') {
      items.push({
        priority: 'urgent',
        text: 'Keep garage bay doors closed tight overnight and insulate garage/attic supply bends.',
      });
    }
    if (summary?.hoursAtOrBelow32 > 0) {
      items.push({
        priority: risk.level === 'LOW' ? 'normal' : 'urgent',
        text: 'Disconnect outdoor garden hoses, drain splitters, and shut interior sillcock valves off.',
      });
    }
    if (therm < 60 && risk.level !== 'LOW') {
      items.push({
        priority: 'urgent',
        text: `Raise thermostat from ${therm}°F toward 62–65°F tonight so wall-cavity temperatures stay above freezing.`,
      });
    }
    if (!items.length) {
      items.push({ priority: 'normal', text: 'No special freeze drip required — standard heating covers this forecast.' });
    }
    return items;
  }

  return {
    SAMPLE_COLD_SNAP_HOURS,
    computeWindChillF,
    summarizeFreezeWindow,
    classifyPipeRisk,
    buildActionChecklist,
  };
});
