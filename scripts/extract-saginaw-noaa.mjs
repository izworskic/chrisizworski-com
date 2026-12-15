#!/usr/bin/env node
// Streaming extraction from a NOAA daily Zstandard file, without dropping conflicting timestamps.
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {parseCsvLine,noaaUtc} from './cuyahoga-noaa-points.mjs';
import {prefilterFor,columns} from './seaway-noaa-corridor.mjs';
const bbox=[43.48,-83.99,43.66,-83.8],prefilter=prefilterFor(bbox);
const [input,output]=process.argv.slice(2);if(!input||!output||process.argv.length!==4)throw Error('Usage: input.csv.zst output.ndjson');
const child=spawn('zstd',['-dc','--',input],{stdio:['ignore','pipe','inherit']});const close=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});
const sink=fs.createWriteStream(output,{flags:'wx'}),rl=createInterface({input:child.stdout,crlfDelay:Infinity});
let cols=null,rows=0,kept=0;
for await(const line of rl){if(!cols){if(line.trim())cols=columns(line);continue;}rows++;if(!prefilter.test(line))continue;const c=parseCsvLine(line),num=i=>i>=0&&c[i]?.trim()!==''&&Number.isFinite(Number(c[i]))?Number(c[i]):null,lat=num(cols.lat),lon=num(cols.lon),mmsi=String(c[cols.mmsi]||'').trim(),t=Date.parse(noaaUtc(c[cols.time])||'');if(!/^\d{9}$/.test(mmsi)||!Number.isFinite(t)||lat===null||lon===null||lat<bbox[0]||lat>bbox[2]||lon<bbox[1]||lon>bbox[3])continue;kept++;if(!sink.write(JSON.stringify({mmsi,t,lat,lon,type:num(cols.type),sog:num(cols.sog),len:num(cols.len)})+'\n'))await new Promise(r=>sink.once('drain',r));}
await new Promise((resolve,reject)=>sink.end(e=>e?reject(e):resolve()));if(await close!==0||!cols)throw Error('Incomplete NOAA extraction');console.log(JSON.stringify({rows,kept}));
