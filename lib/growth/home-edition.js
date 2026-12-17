'use strict';

const { choices, clock, edition } = require('../../public/assets/home-edition');
const { learn } = require('./home-response');
const day = 86400000;
const count = x => Number.isSafeInteger(x) && x >= 0;
const money = x => Number.isFinite(x) && x >= 0;
const unit = x => Math.max(0, Math.min(1, x));
const scale = (x, ceiling) => unit(Math.log1p(x) / Math.log1p(ceiling));

// A result is usable only for an exact canonical, with one unambiguous row.
function index(source) {
  const rows = new Map();
  for (const r of Array.isArray(source?.records) ? source.records : []) {
    if (typeof r?.page === 'string') rows.set(r.page, rows.has(r.page) ? null : r);
  }
  return rows;
}

function search(row, prev) {
  if (!count(row?.impressions) || row.impressions < 100 || !count(row.clicks) || row.clicks > row.impressions) return 0;
  const demand = 6 * scale(row.clicks, 500) + 5 * scale(row.impressions, 20000);
  // Missing from the prior capped export does not mean zero impressions.
  const growth = count(prev?.impressions) && prev.impressions >= 100
    ? 5 * unit((row.impressions - prev.impressions) / prev.impressions) : 0;
  const opportunity = row.position >= 2 && row.position <= 12 && Number.isFinite(row.position)
    ? 4 * unit(1 - row.clicks / row.impressions / 0.05) * unit(row.impressions / 1000) : 0;
  return demand + growth + opportunity;
}

function engagement(row) {
  if (!count(row?.sessions) || row.sessions < 30 || !count(row.views) || !row.views) return 0;
  const reach = 4 * scale(row.sessions, 1000);
  const returns = count(row.activeUsers) && row.activeUsers >= 30 && count(row.returningUsers) &&
    row.returningUsers <= row.activeUsers ? 3 * unit(row.returningUsers / row.activeUsers * 2) : 0;
  const next = count(row.ownedToolHandoffs) ? 3 * unit(row.ownedToolHandoffs / row.sessions * 4) : 0;
  return reach + returns + next;
}

function commercial(ads, ad, ga) {
  if (!ads?.siteComplete || ads.currency !== 'USD' || !money(ads.total) ||
      !count(ads.totalPageviews) || ads.totalPageviews < 1000) return 0;
  const siteYield = ads.total / ads.totalPageviews;
  if (!siteYield) return 0;
  // Only a complete URL breakdown with enough observations can contribute page yield.
  if (ads.sitewide === false && ads.partialAttribution === false &&
      count(ad?.adPageviews) && ad.adPageviews >= 200 && money(ad.earnings)) {
    return 10 * unit((ad.earnings / ad.adPageviews) / (2 * siteYield));
  }
  // Site-only reports can adjust the importance of *observed onward use* across
  // the portfolio. No division of site earnings among tools, no invented RPM.
  if (!count(ga?.sessions) || ga.sessions < 50 || !count(ga.ownedToolHandoffs)) return 0;
  return 4 * unit(siteYield / 0.01) * unit(ga.ownedToolHandoffs / ga.sessions * 4);
}

// Both surfaces use one validated snapshot and identical per-page evidence.
// The scores and the lookup function stay server-side.
function audience(snapshot, now) {
  const age = now - Date.parse(snapshot?.generatedAt);
  const w = snapshot?.window || {};
  const end = Date.parse(w.end);
  if (!(age >= 0 && age < 26 * 3600000 && now > end && now - end < 6 * day &&
      end - Date.parse(w.start) === 27 * day)) return null;
  const ok = name => snapshot.status?.[name]?.state === 'ok';
  const sources = snapshot.sources || {};
  const aligned = source => source?.reportWindow?.startDate === w.start && source.reportWindow.endDate === w.end;
  const previous = Date.parse(w.prevEnd) === Date.parse(w.start) - day &&
    Date.parse(w.prevEnd) - Date.parse(w.prevStart) === 27 * day;
  const gsc = index(ok('gsc') && sources.gsc);
  const prev = index(ok('gsc') && previous && sources.previous);
  const analytics = ok('ga4') && aligned(sources.ga4) && sources.ga4.partialExport === false && sources.ga4;
  const ga = index(analytics);
  const metrics = sources.ga4?.commercialMetrics;
  const handoffs = aligned(metrics) && metrics.scope === 'shipping-owned-destination-ids-v1' &&
    metrics.status?.handoffs?.state === 'ok';
  const ads = ok('adsense') && w.adSenseComplete === true && aligned(sources.adsense) && sources.adsense;
  const ad = index(snapshot.status?.adsense?.pageAttribution === 'available' && ads);
  function score(url) {
    const row = ga.get(url) && { ...ga.get(url) };
    if (row && !handoffs) row.ownedToolHandoffs = null;
    return search(gsc.get(url), prev.get(url)) + engagement(row) + commercial(ads, ad.get(url), row);
  }
  return { score, feedback: learn(analytics?.homeResponse, w) };
}

function rankedEdition(now, evidence) {
  if (!evidence) return edition(now);
  const bonus = {};
  for (const c of choices(clock(now))) {
    bonus[c.id] = evidence.score('https://chrisizworski.com/' + c.slug + '/');
  }
  return edition(now, bonus, evidence.feedback);
}

function forHome(snapshot, now) {
  return rankedEdition(now, audience(snapshot, now));
}

module.exports = { forHome, audience, rankedEdition };
