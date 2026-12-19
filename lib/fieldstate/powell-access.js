'use strict';

const { operatorEvidence } = require('@izworskic/national-outdoor-core/operator/v1');

const sourceUrl = 'https://www.nps.gov/glca/learn/changing-lake-levels.htm';
const authority = 'nps-glca';
const endpoint = 'https://national-outdoor-core.vercel.app/api/breakout-live?id=lake-powell-ramp-status';
const names = new Map([
  ['Wahweap Stateline Auxiliary Launch Ramp', 'stateline-aux'],
  ['Wahweap Main Launch Ramp', 'wahweap-main'],
  ['Bullfrog North Launch Ramp', 'bullfrog-north'],
  ['Antelope Point Public Launch Ramp', 'antelope-public'],
  ['Halls Crossing Launch Ramp', 'halls-crossing'],
]);
const fields = { houseboat: 'houseboats', motor: 'motorized', paddle: 'nonMotorized' };
const codes = new Map([['OPEN','available'], ['CLOSED','closed'], ['AT YOUR OWN RISK','conditional']]);
const maxBytes = 128 * 1024;
const empty = state => ({ authority, sourceUrl, state, pageDate: null, validUntil: null, facilities: {} });

// The existing standalone tool owns the NPS table. Verify its returned column
// order as well as its typed fields so a layout change cannot swap vessels.
const heading = 'Lake Level Effects to Launch Ramps and Services Location Availability Minimum Safe Elevation More Information Houseboats Small Motorized Vessels Non-motorized Vessels';
function parsePowell(data, now = Date.now()) {
  if (!Number.isFinite(now) || data?.ok !== true || data.id !== 'lake-powell-ramp-status' ||
      data.source?.url !== sourceUrl || !Array.isArray(data.ramps) || data.ramps.length < 12 ||
      typeof data.sourceExcerpt !== 'string' || !data.sourceExcerpt.includes(heading)) return empty('invalid');
  const pageDate = data.sourcePublishedDate;
  if (typeof pageDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pageDate)) return empty('undated');
  // Page date only. Limit display to that day and the following two days
  // on the Arizona clock. This is our cutoff, never a per-ramp observation.
  const fromMs = Date.parse(pageDate + 'T00:00:00-07:00');
  if (!Number.isFinite(fromMs) || new Date(fromMs).toISOString().slice(0,10) !== pageDate) return empty('undated');
  const untilMs = fromMs + 72*3600000;
  const packet = { ...empty('invalid'), pageDate, validUntil: new Date(untilMs).toISOString() };
  if (fromMs > now || now >= untilMs) return { ...packet, state: fromMs > now ? 'future' : 'expired' };
  const records = [];
  packet.minimumFt = {};
  for (const row of data.ramps) {
    const facility = names.get(row?.name);
    if (!facility) continue;
    // This is a separate agency operating limit, never a concrete-end survey.
    const minimum = row.minSafe;
    if (Number.isFinite(minimum) && minimum >= 3400 && minimum <= 3800) packet.minimumFt[facility] = minimum;
    for (const [activity,field] of Object.entries(fields)) {
      let status = codes.get(row[field]) || 'unknown';
      if (status === 'available' && (row.thresholdConflict !== false || !packet.minimumFt[facility])) status = 'unknown';
      records.push({ authority, facility, activity, fromMs, untilMs, status });
    }
  }
  let known = 0;
  for (const facility of names.values()) {
    packet.facilities[facility] = {};
    for (const activity of Object.keys(fields)) {
      const { status } = operatorEvidence(records, { authority, facility, activity }, now);
      packet.facilities[facility][activity] = status;
      if (status !== 'unknown') known++;
    }
  }
  packet.state = known === names.size * Object.keys(fields).length ? 'reported' : known ? 'partial' : 'invalid';
  return packet;
}

async function fetchPowell(fetchImpl = global.fetch) {
  if (process.env.POWELL_ACCESS_V1 === 'off') return empty('disabled');
  try {
    const res = await fetchImpl(endpoint, {
      headers: { Accept: 'application/json', 'User-Agent': 'chrisizworski.com/fieldstate-v2 (contact@chrisizworski.com)' },
      redirect: 'error', signal: AbortSignal.timeout(3500),
    });
    if (!res.ok || !/^application\/json\b/i.test(res.headers.get('content-type') || '') ||
        Number(res.headers.get('content-length')) > maxBytes) return empty('unavailable');
    const chunks = [];
    let length = 0;
    for await (const chunk of res.body) {
      length += chunk.length;
      if (length > maxBytes) return empty('invalid');
      chunks.push(chunk);
    }
    return parsePowell(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch {
    return empty('unavailable');
  }
}

module.exports = { sourceUrl, endpoint, parsePowell, fetchPowell };
