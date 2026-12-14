// Pure math for the Google Trends demand check (scripts/trends-demand.mjs).
// Google Trends returns relative interest (0 to 100) inside each request, never
// search counts. A term with a published monthly volume (an anchor) in the same
// request turns those indexes into estimated searches. Small terms are measured
// against smaller bridge terms, each calibrated against the one above it, so a
// term is always compared with something of similar size. No network here.

export const PRECISE_INDEX = 10; // below this the integer index is too coarse to trust
export const OWNER_DAILY_BAR = 10000; // owner value function: 10,000+ searches a day, repeated
const DAYS_PER_MONTH = 30.4;

// Google prefixes JSON with ")]}'" to stop script inclusion.
export function stripXssi(text) {
  const s = String(text);
  const i = s.indexOf('{');
  if (i < 0) throw new Error('TRENDS_NOT_JSON');
  return JSON.parse(s.slice(i));
}

// Mean of a weekly series, keeping fractions (Google's own averages are rounded integers).
export function meanOf(values) {
  const v = (values || []).filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

// Searches per index point implied by each anchor, and the median as the scale.
export function scaleFromAnchors(anchors, averages) {
  const implied = anchors.map((a, i) => ({term: a.term, perPoint: averages[i] > 0 ? a.monthlySearches / averages[i] : null}))
    .filter((x) => x.perPoint);
  if (!implied.length) throw new Error('NO_ANCHOR_SIGNAL');
  const sorted = implied.map((x) => x.perPoint).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const spread = sorted.length > 1 ? sorted[sorted.length - 1] / sorted[0] : 1;
  return {perPoint: median, implied, spread};
}

// Volume of term B from term A's volume and both indexes in one request.
export function chainVolume(volumeA, indexA, indexB) {
  if (!(indexA > 0)) return null;
  return volumeA * indexB / indexA;
}

// Weekly series summary: average, peak week, and how steady the demand is.
export function summarizeSeries(values) {
  const v = values.filter((x) => Number.isFinite(x));
  if (!v.length) return {avg: 0, peak: 0, peakIndex: -1, steadyShare: 0};
  const avg = v.reduce((a, b) => a + b, 0) / v.length;
  let peak = -Infinity, peakIndex = -1;
  v.forEach((x, i) => { if (x > peak) { peak = x; peakIndex = i; } });
  const steadyShare = peak > 0 ? v.filter((x) => x >= peak * 0.25).length / v.length : 0;
  return {avg, peak, peakIndex, steadyShare};
}

// Turn a measured term into the numbers the owner's gate needs.
export function estimate({monthlyAvg, series, precise}) {
  const s = summarizeSeries(series);
  const peakFactor = s.avg > 0 ? s.peak / s.avg : 1;
  const dailyAvg = monthlyAvg / DAYS_PER_MONTH;
  const peakDaily = dailyAvg * peakFactor;
  return {
    monthlyAvg: Math.round(monthlyAvg),
    dailyAvg: Math.round(dailyAvg),
    peakDaily: Math.round(peakDaily),
    peakFactor: Math.round(peakFactor * 10) / 10,
    steadyShare: Math.round(s.steadyShare * 100) / 100,
    precise: !!precise,
    meetsBarAtPeak: peakDaily >= OWNER_DAILY_BAR,
    meetsBarAllYear: dailyAvg >= OWNER_DAILY_BAR
  };
}

// Which ladder rung to try next for a candidate measured against `rung`.
// Returns 'done', 'down' (candidate too small for this rung) or 'up' (rung too small).
// A steady query is well measured when both means clear PRECISE_INDEX. A spiky query is
// well measured when its own peak week is large and the rung is still visible (mean 5+),
// because its average is then carried by well-quantized spike weeks.
export function nextMove(candidateIndex, rungIndex, hasLower, candidatePeak = candidateIndex) {
  if (candidateIndex >= PRECISE_INDEX && rungIndex >= PRECISE_INDEX) return 'done';
  if (candidatePeak >= 25 && rungIndex >= 5) return 'done';
  if (candidatePeak < 25 && hasLower) return 'down';
  if (rungIndex < 5) return 'up';
  return 'done';
}

// Plain-language verdict for one term.
export function verdict(e) {
  if (e.meetsBarAllYear) return 'meets 10k/day all year';
  if (e.meetsBarAtPeak) return 'meets 10k/day at peak only';
  return 'below 10k/day';
}
