#!/usr/bin/env node
// Offline, run by hand: builds data/snow-day/normal-snow.json, the normal seasonal
// snowfall at long-record NOAA stations that the Snow Day Calculator uses to set
// each area's closing threshold. Source: ACIS (NOAA Regional Climate Centers),
// seasons July 1995 to June 2025, a season counted only when no more than 10 days
// are missing. Not part of the site build.
import { writeFile } from 'node:fs/promises';

const SIDS = `DTW GRR LAN FNT MBS TVC MQT APN HTL CMX AZO MKG PLN ANJ IMT IWD ESC
CLE CAK TOL CMH DAY CVG YNG MFD IND FWA SBN EVV ORD MDW RFD PIA SPI MLI
MKE MSN GRB LSE AUW EAU MSP DLH RST STC INL HIB DSM CID DBQ ALO SUX STL MCI SGF COU
BUF ROC SYR ALB BGM ART ELM JFK LGA ISP GFL PIT ERI ABE AVP MDT IPT PHL
BOS ORH PVD BDL BTV CON PWM BGR CAR MPV EWR ACY ILG BWI IAD DCA RIC ORF ROA LYH
CRW EKN BKW SDF LEX BNA TYS TRI MEM CHA CLT RDU GSO AVL GSP CAE ATL BHM HSV JAN
DFW AMA LBB OKC TUL LIT ICT TOP DDC GLD OMA LNK GRI LBF FSD ABR RAP BIS FAR GFK MOT
DEN COS PUB GJT ALS SLC BOI PIH CYS LAR CPR SHR BIL GTF HLN MSO RNO ELY FLG ABQ LAS
SEA PDX GEG YKM PSC MFR ANC FAI JNU SAV JAX IAH MSY`.split(/\s+/).filter(Boolean);

// ACIS cuts station names at 35 characters; finish the common words.
function tidy(n) {
  return n.trim().replace(/\bAIRPO(R|RT)?$/, 'AIRPORT').replace(/\bINTERNATIONAL AIRP?$/, 'INTERNATIONAL AIRPORT')
    .replace(/\bINTL\b/g, 'INTERNATIONAL').replace(/\bAP$/, 'AIRPORT').replace(/\bRGNL\b/g, 'REGIONAL');
}

async function station(sid) {
  const params = {sid, sdate: '1995-06-30', edate: '2025-06-30',
    elems: [{name: 'snow', interval: [1, 0, 0], duration: 'std', season_start: '07-01', reduce: 'sum', maxmissing: 10}],
    meta: ['name', 'll', 'state']};
  const res = await fetch('https://data.rcc-acis.org/StnData?params=' + encodeURIComponent(JSON.stringify(params)), {signal: AbortSignal.timeout(30000)});
  const json = await res.json();
  if (!json || json.error || !json.meta || !Array.isArray(json.meta.ll)) return null;
  const seasons = (json.data || []).map(r => r[1]).filter(v => v !== 'M').map(v => (v === 'T' ? 0 : parseFloat(v))).filter(v => Number.isFinite(v) && v >= 0 && v < 700);
  if (seasons.length < 12) return null;
  const mean = seasons.reduce((a, b) => a + b, 0) / seasons.length;
  return {sid, name: tidy(String(json.meta.name)).slice(0, 60), state: json.meta.state || null,
    lat: Math.round(json.meta.ll[1] * 1000) / 1000, lon: Math.round(json.meta.ll[0] * 1000) / 1000,
    seasons: seasons.length, normalInches: Math.round(mean * 10) / 10};
}

const out = [];
for (const sid of SIDS) {
  try { const s = await station(sid); if (s) out.push(s); else console.error('skip', sid); }
  catch (e) { console.error('fail', sid, e.message); }
}
await writeFile(new URL('../data/snow-day/normal-snow.json', import.meta.url), JSON.stringify({
  source: 'NOAA Regional Climate Centers ACIS (data.rcc-acis.org), seasonal snowfall July to June',
  seasons: '1995-96 through 2024-25, seasons with no more than 10 missing days',
  builtOn: new Date().toISOString().slice(0, 10),
  stations: out
}, null, 1) + '\n');
console.log('stations', out.length, 'of', SIDS.length);
