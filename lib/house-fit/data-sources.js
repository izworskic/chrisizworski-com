'use strict';

const CENSUS_GEOCODER = 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress';
const CENSUS_ACS = 'https://api.census.gov/data/2024/acs/acs5';
const FEMA_NFHL = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query';
const FRED_CSV = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=OBMMIC30YF';
const FRED_WEEKLY_FALLBACK_CSV = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=MORTGAGE30US';
let mortgageCache = null;

async function fetchText(url, { timeoutMs = 6500, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'chrisizworski.com-house-fit/1.0', Accept: 'application/json,text/plain,*/*', ...headers },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.text();
  } finally { clearTimeout(timer); }
}
async function fetchJson(url, options) { return JSON.parse(await fetchText(url, options)); }

async function geocodeAddress(address) {
  const clean = String(address || '').trim();
  if (clean.length < 6) return { status: 'INVALID', matched: false };
  const params = new URLSearchParams({ address: clean, benchmark: 'Public_AR_Current', vintage: 'Current_Current', format: 'json' });
  try {
    const data = await fetchJson(CENSUS_GEOCODER + '?' + params);
    const matches=data?.result?.addressMatches;
    if(!Array.isArray(matches))throw Error('Malformed Census geocoder response');
    if(matches.length!==1)return {status:matches.length?'AMBIGUOUS':'NO_MATCH',matched:false,source:'U.S. Census Geocoder'};
    const match=matches[0];
    if(typeof match.coordinates?.x!=='number'||typeof match.coordinates?.y!=='number'||!Number.isFinite(match.coordinates.x)||!Number.isFinite(match.coordinates.y)||Math.abs(match.coordinates.x)>180||Math.abs(match.coordinates.y)>90||!match.matchedAddress)throw Error('Invalid geocoder coordinates or address');
    if (!match) return { status: 'NO_MATCH', matched: false, source: 'U.S. Census Geocoder' };
    const geos = match.geographies || {};
    const county = geos.Counties?.[0] || null;
    const state = geos.States?.[0] || null;
    const tract = geos['Census Tracts']?.[0] || null;
    return {
      status: 'MATCHED', matched: true, matchedAddress: match.matchedAddress || clean,
      lon: Number(match.coordinates?.x), lat: Number(match.coordinates?.y),
      stateFips: state?.STATE || county?.STATE || tract?.STATE || null,
      countyFips: county?.COUNTY || tract?.COUNTY || null,
      countyName: county?.NAME || null, tract: tract?.TRACT || null,
      source: 'U.S. Census Geocoder',
      sourceUrl: 'https://www.census.gov/programs-surveys/geography/technical-documentation/complete-technical-documentation/census-geocoder.html',
    };
  } catch (error) {
    return { status: 'UNAVAILABLE', matched: false, source: 'U.S. Census Geocoder', error: String(error.message || error) };
  }
}

async function fetchTaxPlanning(addressInfo) {
  if (!addressInfo?.stateFips || !addressInfo?.countyFips) return { status: 'UNAVAILABLE' };
  const params = new URLSearchParams({
    get: 'NAME,B25103_001E,B25077_001E',
    for: 'county:' + addressInfo.countyFips,
    in: 'state:' + addressInfo.stateFips,
  });
  try {
    const data = await fetchJson(CENSUS_ACS + '?' + params);
    if (!Array.isArray(data) || data.length < 2) throw new Error('Unexpected ACS response');
    const values = Object.fromEntries(data[0].map((key, i) => [key, data[1][i]]));
    if(values.state!==addressInfo.stateFips||values.county!==addressInfo.countyFips)throw Error('ACS geography mismatch');
    const medianTax = Number(values.B25103_001E);
    const medianValue = Number(values.B25077_001E);
    if (!(medianTax > 0) || !(medianValue > 0)) throw new Error('ACS tax/value estimate unavailable');
    return {
      status: 'AVAILABLE', medianAnnualTax: medianTax, medianOwnerOccupiedValue: medianValue,
      effectiveRatePct: (medianTax / medianValue) * 100, geography: values.NAME,
      sourceDate: '2024 ACS 5-year', source: 'U.S. Census Bureau American Community Survey',
      sourceUrl: 'https://api.census.gov/data/2024/acs/acs5/groups/B25103.html',
      caveat: 'County medians are a planning proxy, not a parcel tax bill or prediction of post-sale reassessment.',
    };
  } catch (error) {
    return { status: 'UNAVAILABLE', source: 'U.S. Census Bureau American Community Survey', error: String(error.message || error) };
  }
}

async function fetchFloodZone(addressInfo) {
  const lat = addressInfo?.lat, lon = addressInfo?.lon;
  if (addressInfo?.matched!==true||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) return { status: 'UNAVAILABLE' };
  const params = new URLSearchParams({
    geometry: lon + ',' + lat, geometryType: 'esriGeometryPoint', inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects', outFields: 'FLD_ZONE,SFHA_TF,ZONE_SUBTY,STATIC_BFE',
    returnGeometry: 'false', f: 'json',
  });
  try {
    const data = await fetchJson(FEMA_NFHL + '?' + params, { timeoutMs: 8000 });
    return parseFloodResponse(data);
  } catch (error) {
    return { status: 'UNAVAILABLE', source: 'FEMA National Flood Hazard Layer', error: String(error.message || error) };
  }
}

function parseFloodResponse(data){
    if(data?.error||!Array.isArray(data?.features)||data.exceededTransferLimit===true)throw Error('Malformed or incomplete FEMA response');
    const candidates=data.features.map(f=>f?.attributes);
    if(candidates.some(a=>!a||typeof a.FLD_ZONE!=='string'||!a.FLD_ZONE.trim()||!['T','F'].includes(String(a.SFHA_TF||'').toUpperCase())))throw Error('Unresolved FEMA zone or hazard classification');
    if(candidates.length>1&&new Set(candidates.map(a=>a.FLD_ZONE+'|'+a.SFHA_TF)).size>1)throw Error('Conflicting FEMA classifications');
    const attrs=candidates[0];
    if (!attrs) return {
      status: 'NO_FEATURE', sfha: false, source: 'FEMA National Flood Hazard Layer',
      sourceUrl: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',
      note: 'No NFHL flood-hazard polygon was returned for this point. Verify with FEMA Map Service Center before relying on this result.',
    };
    const zone = attrs.FLD_ZONE || 'Unknown';
    const sfha = String(attrs.SFHA_TF || '').toUpperCase() === 'T' || /^(A|V)/i.test(zone);
    const bfe=attrs.STATIC_BFE==null||String(attrs.STATIC_BFE).trim()===''?NaN:Number(attrs.STATIC_BFE);
    return {
      status: 'AVAILABLE', zone, subtype: attrs.ZONE_SUBTY || null, sfha,
      staticBfe: Number.isFinite(bfe) && bfe > -9000 ? bfe : null,
      source: 'FEMA National Flood Hazard Layer',
      sourceUrl: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',
      note: sfha
        ? 'This point is in a FEMA Special Flood Hazard Area. A lender may require flood insurance; this service does not provide an insurance premium.'
        : 'FEMA flood-zone information is supporting context, not a property survey or insurance quote.',
    };
}

async function latestFredObservation(url, timeoutMs = 2500) {
  const csv = await fetchText(url, { timeoutMs, headers: { Accept: 'text/csv,text/plain,*/*' } });
  return parseFredObservation(csv,url.includes('OBMMIC30YF')?'OBMMIC30YF':'MORTGAGE30US',Date.now());
}

function parseFredObservation(csv,series,now=Date.now()){
 const lines=String(csv).trim().split(/\r?\n/),header=lines.shift()?.split(',')||[];
 if(header[1]!==series)throw Error('FRED series mismatch');
 const limit=series==='OBMMIC30YF'?7:14,dates=new Map(),conflicts=new Set(),today=new Date(now).toISOString().slice(0,10);
 for(const line of lines){const [date,raw]=line.split(',');const t=Date.parse(date+'T00:00:00Z'),rate=raw?.trim()?Number(raw):NaN;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date||date>today||now-t>limit*86400000||!Number.isFinite(rate)||rate<=0||rate>25)continue;
  if(dates.has(date)&&dates.get(date)!==rate)conflicts.add(date);else dates.set(date,rate);
 }
 const date=[...dates.keys()].filter(d=>!conflicts.has(d)).sort().at(-1);if(!date)throw Error('No fresh valid FRED observation');
 return {observationDate:date,ratePct:dates.get(date)};
}

async function fetchCurrentMortgageRate() {
  const now = Date.now();
  if (mortgageCache && now - mortgageCache.cachedAt < 21600000) return mortgageCache.value;

  try {
    const latest = await latestFredObservation(FRED_CSV, 2500);
    const value = {
      status: 'AVAILABLE',
      ratePct: latest.ratePct,
      observationDate: latest.observationDate,
      frequency: 'DAILY',
      series: 'OBMMIC30YF',
      provenance: 'MARKET SOURCED',
      source: 'Optimal Blue OBMMI via FRED',
      sourceUrl: 'https://fred.stlouisfed.org/series/OBMMIC30YF',
      note: 'Latest available U.S. 30-year fixed conforming mortgage index. The index is the daily average of applicable rate locks in the Optimal Blue pricing engine.',
    };
    mortgageCache = { cachedAt: now, value };
    return value;
  } catch (dailyError) {
    try {
      const latest = await latestFredObservation(FRED_WEEKLY_FALLBACK_CSV, 1800);
      const value = {
        status: 'FALLBACK',
        ratePct: latest.ratePct,
        observationDate: latest.observationDate,
        frequency: 'WEEKLY',
        series: 'MORTGAGE30US',
        provenance: 'BENCHMARK SOURCED',
        source: 'Freddie Mac PMMS via FRED',
        sourceUrl: 'https://fred.stlouisfed.org/series/MORTGAGE30US',
        note: 'Daily mortgage index was temporarily unavailable, so the latest Freddie Mac weekly benchmark is being used.',
        dailyError: String(dailyError.message || dailyError),
      };
      mortgageCache = { cachedAt: now, value };
      return value;
    } catch (weeklyError) {
      return {
        status: 'UNAVAILABLE',
        ratePct: 7.458,
        observationDate: '2026-10-05',
        frequency: 'DAILY_SNAPSHOT',
        series: 'OBMMIC30YF',
        provenance: 'MARKET SNAPSHOT',
        source: 'Saved October 5, 2026 Optimal Blue OBMMI value via FRED',
        note: 'Live mortgage-rate sources are temporarily unavailable, so a dated saved daily conforming value is being used. Replace it with a lender quote if available.',
        error: String(weeklyError.message || weeklyError),
      };
    }
  }
}

async function enrichHouse(address) {
  const mortgageRatePromise = fetchCurrentMortgageRate();
  const addressInfo = await geocodeAddress(address);
  let tax = { status: 'UNAVAILABLE' }, flood = { status: 'UNAVAILABLE' };
  if (addressInfo.matched) [tax, flood] = await Promise.all([fetchTaxPlanning(addressInfo), fetchFloodZone(addressInfo)]);
  return { address: addressInfo, tax, flood, mortgageRate: await mortgageRatePromise };
}

module.exports = { CENSUS_GEOCODER, CENSUS_ACS, FEMA_NFHL, FRED_CSV, FRED_WEEKLY_FALLBACK_CSV, geocodeAddress, fetchTaxPlanning, fetchFloodZone, fetchCurrentMortgageRate, enrichHouse, parseFredObservation, parseFloodResponse };
