'use strict';

// The seven-day export has a different representation from the interactive
// LSR service. Both are Iowa Environmental Mesonet products. Never union
// them: corrections and repeat reports can differ between the two.
const BULK = 'https://mesonet.agron.iastate.edu/cgi-bin/request/gis/lsr.py?state=MI&recent=604800&fmt=csv';
const COLUMNS = 'VALID,VALID2,LAT,LON,MAG,WFO,TYPECODE,TYPETEXT,CITY,COUNTY,STATE,SOURCE,REMARK,UGC,UGCNAME,QUALIFIER';
const WEEK = 168 * 3600000;
const KEEP_SECONDS = 105 * 60; // Leave margin before the browser's two-hour cutoff.
const KEY = 'mi-snow:lsr:week:v1';
const number = value => /^-?\d+(?:\.\d+)?$/.test(String(value)) ? Number(value) : NaN;

function checkRow(row, from, through) {
  const time = Date.parse(row.valid);
  if (typeof row.valid !== 'string' || !row.valid.endsWith('Z') || !Number.isFinite(time) || time < from || time > through ||
      !Number.isFinite(number(row.magnitude)) || Number(row.magnitude) < 0 ||
      !Number.isFinite(row.lat) || row.lat < 41 || row.lat > 49 ||
      !Number.isFinite(row.lon) || row.lon < -91 || row.lon > -82 ||
      !String(row.city || '').trim() || !/^[A-Z]{3}$/.test(row.wfo) ||
      (row.state && row.state !== 'MI') || (row.unit && !/^inch$/i.test(row.unit))) {
    throw new Error('Unexpected Michigan snowfall observation');
  }
  // Keep the source fields needed to normalize the report, never full product text.
  const {valid, magnitude, lat, lon, city, county, wfo, qualifier, source, remark, product_id} = row;
  return {valid, magnitude, lat, lon, city, county, wfo, qualifier, source, remark, product_id};
}

function fromGeoJSON(data, from, through) {
  if ((data?.type && data.type !== 'FeatureCollection') || !Array.isArray(data?.features) || data.error)
    throw new Error('Invalid storm report collection');
  // IEM truncates sts to a minute. Validate against the provider's range,
  // then omit the leading partial minute outside our exact rolling window.
  const queryStart = Math.floor(from / 60000) * 60000;
  const rows = [];
  for (const feature of data.features) {
    const p = feature?.properties;
    if (!p || !p.typetext) throw new Error('Unexpected LSR feature');
    // T is a trace, without a numeric depth. Keep the other observations.
    if (String(p.typetext).toUpperCase() !== 'SNOW' || p.magnitude === 'T') continue;
    const row = checkRow(p, queryStart, through);
    if (Date.parse(row.valid) >= from) rows.push(row);
  }
  return rows;
}

// IEM exports GMT as YYYYMMDDHHmm. Reject invalid or normalized dates.
function utc(value) {
  if (!/^\d{12}$/.test(value)) throw new Error('Missing UTC time');
  const s = value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6,8)+'T'+value.slice(8,10)+':'+value.slice(10)+'Z';
  const time = Date.parse(s);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,16)+'Z' !== s) throw new Error('Invalid UTC time');
  return time;
}

function fromBulk(csv, disposition, now) {
  const match = /filename="?lsr_(\d{12})_(\d{12})\.csv"?/i.exec(disposition);
  if (!match) throw new Error('Missing report window');
  const from = utc(match[1]), checked = utc(match[2]);
  if (checked - from !== WEEK || checked > now + 60000 || now - checked > 5 * 60000)
    throw new Error('Wrong report window');
  const lines = csv.trimEnd().split(/\r?\n/);
  if (lines.shift() !== COLUMNS) throw new Error('Unexpected report columns');
  const rows = [];
  for (const line of lines) {
    // This export substitutes underscores for embedded commas. A shifted
    // column or truncated record must not turn into an empty week.
    const fields = line.split(',');
    if (fields.length !== 16 || !fields[7]) throw new Error('Invalid bulk report');
    if (fields[7] !== 'SNOW' || fields[4] === 'T') continue;
    if (fields[10] !== 'MI') throw new Error('Unexpected state');
    const [valid,,lat,lon,magnitude,wfo,,,city,county,,source,remark,,,qualifier] = fields;
    rows.push(checkRow({valid:new Date(utc(valid)).toISOString(), lat:number(lat), lon:number(lon),
      magnitude, wfo, city, county, source, remark, qualifier}, from, checked));
  }
  return {checked, rows, source:'bulk'};
}

async function bulk(headers) {
  const res = await fetch(BULK, {headers:{...headers, Accept:'text/csv,application/octet-stream'},
    signal:AbortSignal.timeout(6000)});
  if (!res.ok) throw new Error('Bulk archive unavailable');
  return fromBulk(await res.text(), res.headers.get('content-disposition'), Date.now());
}

// Cache only public observations. Alerts are always checked separately.
// A cache miss, eviction or stalled write must not break a live response.
async function cached(operation) {
  if (process.env.VERCEL !== '1') return null;
  let timer;
  try {
    const cache = require('@vercel/functions').getCache();
    return await Promise.race([operation(cache), new Promise(resolve => {
      timer = setTimeout(() => resolve(null), 600);
    })]);
  } catch { return null; }
  finally { clearTimeout(timer); }
}

async function week(now, primary, headers, store = cached) {
  let packet;
  try {
    packet = {checked:now, source:'geojson', rows:await primary(now-WEEK, now, 7000)};
  } catch {
    try { packet = await bulk(headers); }
    catch {
      const saved = await store(cache => cache.get(KEY));
      if (!Number.isSafeInteger(saved?.checked) || saved.checked > now ||
          Date.now() - saved.checked >= KEEP_SECONDS * 1000 ||
          !['geojson', 'bulk'].includes(saved.source) || !Array.isArray(saved.rows))
        throw new Error('No recent snow reports available');
      return {checked:saved.checked, source:saved.source, snapshot:true,
        rows:saved.rows.map(row => checkRow(row, saved.checked-WEEK, saved.checked))};
    }
  }
  await store(cache => cache.set(KEY, packet, {ttl:KEEP_SECONDS}));
  return packet;
}

module.exports = {week, fromGeoJSON, fromBulk};
