'use strict';

const { observationTime } = require('./alerts-and-age');

// USGS instantaneous values. Compare UTC instants, including across changes in
// local offset. A conflicting duplicate is not a usable observation.
function gaugeSeries(data, site, parameter, now = Date.now()) {
  const samples = new Map();
  for (const series of data?.value?.timeSeries || []) {
    if (series.variable?.variableCode?.[0]?.value !== parameter ||
        series.sourceInfo?.siteCode?.[0]?.value !== site) continue;
    for (const group of series.values || []) {
      for (const point of group.value || []) {
        const ms = observationTime(point?.dateTime);
        const raw = point?.value;
        if (ms === null || ms > now || (typeof raw !== 'number' && typeof raw !== 'string') ||
            String(raw).trim() === '') continue;
        const v = Number(raw);
        if (!Number.isFinite(v) || v <= -9999 || (parameter === '00060' && v < 0)) continue;
        if (!samples.has(ms)) samples.set(ms, { ms, t: point.dateTime, v });
        else if (samples.get(ms)?.v !== v) samples.set(ms, null);
      }
    }
  }
  return [...samples.values()].filter(Boolean).sort((a, b) => a.ms - b.ms);
}

module.exports = { gaugeSeries };
