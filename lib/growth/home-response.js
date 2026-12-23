'use strict';

const { slugs } = require('../../public/assets/home-edition');
const placements = ['cover', 'pick'];
const keys = new Set(placements.flatMap(place => Object.keys(slugs).map(id => place + '.' + id)));
const events = ['home_story_view', 'home_story_open'];
const scope = 'home-visible-choices-v1';
const allow = (fieldName, values) => ({ filter: { fieldName, inListFilter: { values, caseSensitive: true } } });

// One optional private report for the same finalized window as the page report.
// Use GA4's built-in contentId. No new custom dimension, visitor key or query text.
async function collectHomeResponse(window, runReport) {
  try {
    const data = await runReport({
      dateRanges: [{ startDate: window.startDate, endDate: window.endDate }],
      dimensions: [{ name: 'eventName' }, { name: 'contentId' }],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: { andGroup: { expressions: [
        allow('hostName', ['chrisizworski.com', 'www.chrisizworski.com']),
        allow('pagePath', ['/']), allow('eventName', events), allow('contentId', [...keys])
      ] } },
      limit: String(keys.size * 2), keepEmptyRows: false
    });
    const meta = data.metadata || {};
    const rows = data.rows || [];
    if (meta.subjectToThresholding || meta.dataLossFromOtherRow || meta.samplingMetadatas?.length ||
        meta.dataTruncationReasons?.length || meta.schemaRestrictionResponse?.activeMetricRestrictions?.length ||
        data.dimensionHeaders.map(h => h.name).join(',') !== 'eventName,contentId' ||
        data.metricHeaders.length !== 1 || data.metricHeaders[0].name !== 'eventCount' ||
        !Array.isArray(rows) || data.rowCount !== rows.length || rows.length > keys.size * 2) return null;
    const records = {};
    for (const row of rows) {
      const [event, key] = row.dimensionValues.map(x => x.value);
      const value = row.metricValues[0].value;
      if (!keys.has(key) || !events.includes(event) || !/^\d+$/.test(value) || !Number.isSafeInteger(+value)) return null;
      const field = event === events[0] ? 'views' : 'opens';
      const pair = records[key] ||= {};
      if (Object.hasOwn(pair, field)) return null;
      pair[field] = Number(value);
    }
    return { scope, reportWindow: { ...window }, records };
  } catch { return null; }
}

// A sparse or missing row is neutral. Compare within the same placement, pull
// low-volume rates toward the group average and limit influence to four points.
function learn(report, w) {
  const scores = { cover: {}, pick: {} };
  if (report?.scope !== scope || !report.records || report.reportWindow?.startDate !== w.start ||
      report.reportWindow?.endDate !== w.end) return scores;
  for (const place of placements) {
    const sample = [];
    for (const id of Object.keys(slugs)) {
      const { views, opens } = report.records[place + '.' + id] || {};
      if (Number.isSafeInteger(views) && views >= 30 && Number.isSafeInteger(opens) && opens >= 0 && opens <= views)
        sample.push({ id, views, opens });
    }
    const views = sample.reduce((n, s) => n + s.views, 0);
    const opens = sample.reduce((n, s) => n + s.opens, 0);
    if (sample.length < 2 || views < 100 || opens < 5) continue;
    const average = opens / views;
    for (const s of sample) {
      const adjusted = (s.opens + 100 * average) / (s.views + 100);
      scores[place][s.id] = Math.min(4, Math.max(-4, (adjusted / average - 1) * 6));
    }
  }
  return scores;
}

module.exports = { collectHomeResponse, learn };
