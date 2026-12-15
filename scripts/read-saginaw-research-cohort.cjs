'use strict';
// Decode the exact NOAA cargo-coded vessel cohort retained from batch v1.
// Seconds, coordinates at archive precision 1e-5 degrees, SOG tenths of knots.
// No inferred positions or dropped same-time records; order is grouped by MMSI/time.
const fs=require('node:fs'),zlib=require('node:zlib'),crypto=require('node:crypto'),path=require('node:path');
const SHA='f8fbe5608d4d46e7bf6e08505d22715d6fe058b1d0188643666b323a8a3ea92a';
function read(file=path.resolve(__dirname,'../research/saginaw-ais/batch-2025-v1-cargo-cohort.json.gz')){
 const raw=fs.readFileSync(file);if(crypto.createHash('sha256').update(raw).digest('hex')!==SHA)throw Error('Historical cohort hash mismatch');
 const d=JSON.parse(zlib.gunzipSync(raw,{maxOutputLength:1000000}));if(d.schema!==1||!Array.isArray(d.groups))throw Error('Invalid cohort');
 const rows=[];for(const g of d.groups){if(!/^\d{9}$/.test(g.mmsi)||!Array.isArray(g.t)||g.t.length>10000||!['lat','lon','sog','type','len'].every(k=>Array.isArray(g[k])&&g[k].length===g.t.length))throw Error('Invalid cohort columns');
  let t=0,lat=0,lon=0;for(let i=0;i<g.t.length;i++){if(![g.t[i],g.lat[i],g.lon[i]].every(Number.isSafeInteger))throw Error('Invalid delta');t+=g.t[i];lat+=g.lat[i];lon+=g.lon[i];rows.push({mmsi:g.mmsi,t:t*1000,lat:lat/100000,lon:lon/100000,sog:g.sog[i]===null?null:g.sog[i]/10,type:g.type[i],len:g.len[i]});}
 }return rows;
}
module.exports={read,SHA};
if(require.main===module){const result=require('../lib/saginaw-historical-passage.cjs').summarize(read(),{kind:'retained NOAA cargo-coded cohort v1',sha256:SHA});console.log(JSON.stringify(result,null,2));}
