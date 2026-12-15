#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),E=require('../lib/saginaw-historical-passage.cjs');
const [dir,out]=process.argv.slice(2);if(!dir||!out)throw Error('Usage: node scripts/analyze-saginaw-historical.cjs extracts-dir result.json');
const files=fs.readdirSync(dir).filter(n=>/^2025-\d\d-\d\d\.ndjson$/.test(n)).sort();if(!files.length)throw Error('No successful NOAA extracts');const rows=[],sources=[];
for(const f of files){const raw=fs.readFileSync(path.join(dir,f),'utf8'),date=f.slice(0,10),meta=JSON.parse(fs.readFileSync(path.join(dir,date+'.source.json'),'utf8'));if(meta.date!==date||meta.url!=='https://noaaocm.blob.core.windows.net/ais/csv2/csv2025/ais-'+date+'.csv.zst'||!/^[0-9a-f]{64}$/.test(meta.archiveSha256))throw Error('Missing source evidence '+f);const points=raw.trim()?raw.trim().split('\n').map(JSON.parse):[];for(const p of points)rows.push(p);sources.push({...meta,extractSha256:crypto.createHash('sha256').update(raw).digest('hex'),rows:points.length});}
const report=E.summarize(rows,{sources,geometry:'USACE corridor.json',sampleSelection:'Fixed consecutive 3-day blocks in May, July and October 2025; not selected by ship or outcome.'});
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({dates:files,summary:report.summary,stats:report.stats}));
