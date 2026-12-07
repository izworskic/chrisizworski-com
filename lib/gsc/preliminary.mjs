import { pacificDate, shiftDate, rowToMetric } from './search-console.mjs';
import { getGoogleAccessToken } from './google-auth.mjs';

// Awareness only: never feed these observations into certified growth comparisons.
export async function collectPreliminaryGsc({ env = process.env, fetchImpl = fetch, now = new Date(), accessToken } = {}) {
  const today = pacificDate(now);
  const startDate = shiftDate(today, -6);
  const siteUrl = env.GSC_SITE_URL || 'sc-domain:chrisizworski.com';
  const token = accessToken || await getGoogleAccessToken({ env, fetchImpl });
  const endpoint = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(siteUrl) + '/searchAnalytics/query';
  const dates = Array.from({length:7}, (_,i) => shiftDate(startDate,i));
  const request = async (dimensions, date = null) => {
    const rowLimit = date ? 140 : 7;
    const res = await fetchImpl(endpoint, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ startDate: date || startDate, endDate: date || today, dimensions, dataState: 'all', rowLimit }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error('preliminary-gsc-' + res.status);
    return res.json();
  };
  const [daily, ...pageResults] = await Promise.all([request(['date']), ...dates.map(date => request(['date','page'], date).catch(() => null))]);
  const cutoff = daily.metadata?.first_incomplete_date;
  const validCutoff = typeof cutoff === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cutoff) && cutoff >= startDate && cutoff <= today ? cutoff : null;
  const byDate = new Map((daily.rows || []).map(r => [r.keys?.[0], rowToMetric(r, 'date')]));
  const days = Array.from({length:7}, (_,i) => {
    const date = shiftDate(startDate,i), metrics = byDate.get(date);
    return { date, status: !metrics ? 'unavailable' : date === today ? 'partial-current-day' : validCutoff ? (date >= validCutoff ? 'preliminary' : 'final') : 'completeness-unconfirmed', metrics: metrics || null };
  });
  const pageDays = dates.map((date,i) => ({ date, status: !pageResults[i] ? 'unavailable' : 'top-rows-only-not-exhaustive' }));
  const pageRows = pageResults.some(Boolean) ? pageResults.flatMap((result,i) => {
    const date = dates[i];
    return (Array.isArray(result?.rows) ? result.rows : []).slice(0,140)
      .filter(r => r.keys?.length === 2 && r.keys[0] === date && byDate.has(date))
      .map(r => ({ date, page:r.keys[1], status:days[i].status, clicks:r.clicks, impressions:r.impressions, ctr:r.ctr, position:r.position }));
  }) : null;
  const pageCoverage = pageRows === null ? 'unavailable' : pageResults.every(Boolean) ? 'per-day-top-rows-not-exhaustive' : 'partial-days-top-rows-not-exhaustive';
  return { generatedAt: now.toISOString(), siteUrl, purpose: 'awareness-only', timezone: 'America/Los_Angeles', firstIncompleteDate: validCutoff, days, pageCoverage, pageDays, pageRows };
}
