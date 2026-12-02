import { pacificDate, shiftDate, rowToMetric } from './search-console.mjs';
import { getGoogleAccessToken } from './google-auth.mjs';

// Awareness only: never feed these observations into certified growth comparisons.
export async function collectPreliminaryGsc({ env = process.env, fetchImpl = fetch, now = new Date(), accessToken } = {}) {
  const today = pacificDate(now);
  const startDate = shiftDate(today, -6);
  const siteUrl = env.GSC_SITE_URL || 'sc-domain:chrisizworski.com';
  const token = accessToken || await getGoogleAccessToken({ env, fetchImpl });
  const endpoint = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(siteUrl) + '/searchAnalytics/query';
  const request = async (dimensions) => {
    const rowLimit = dimensions.length === 1 ? 7 : 1000;
    const res = await fetchImpl(endpoint, {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ startDate, endDate: today, dimensions, dataState: 'all', rowLimit }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error('preliminary-gsc-' + res.status);
    return res.json();
  };
  const [daily, pageResult] = await Promise.all([request(['date']), request(['date','page']).catch(() => null)]);
  const cutoff = daily.metadata?.first_incomplete_date;
  const validCutoff = typeof cutoff === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cutoff) && cutoff >= startDate && cutoff <= today ? cutoff : null;
  const byDate = new Map((daily.rows || []).map(r => [r.keys?.[0], rowToMetric(r, 'date')]));
  const days = Array.from({length:7}, (_,i) => {
    const date = shiftDate(startDate,i), metrics = byDate.get(date);
    return { date, status: !metrics ? 'unavailable' : date === today ? 'partial-current-day' : validCutoff ? (date >= validCutoff ? 'preliminary' : 'final') : 'completeness-unconfirmed', metrics: metrics || null };
  });
  let pageRows = null, pageCoverage = 'unavailable';
  try {
    const pages = pageResult;
    if (Array.isArray(pages?.rows)) {
      pageRows = pages.rows.slice(0,1000).filter(r => r.keys?.length === 2 && byDate.has(r.keys[0])).map(r => ({
        date: r.keys[0], page: r.keys[1], status: days.find(d => d.date === r.keys[0])?.status || 'completeness-unconfirmed',
        clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position,
      }));
      pageCoverage = 'top-rows-only-not-exhaustive';
    }
  } catch {}
  return { generatedAt: now.toISOString(), siteUrl, purpose: 'awareness-only', timezone: 'America/Los_Angeles', firstIncompleteDate: validCutoff, days, pageCoverage, pageRows };
}
