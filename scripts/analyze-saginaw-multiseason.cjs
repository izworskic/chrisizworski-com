'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const H=require('../lib/saginaw-historical-passage.cjs'),V=require('../lib/saginaw-visit-association.cjs'),M=require('../lib/saginaw-multiseason-model.cjs'),R=require('./read-saginaw-continuous-cohort.cjs');
const [dir,out]=process.argv.slice(2);if(!dir||!out)throw Error('Usage: extracts output');
const starts=["2023-05-15","2023-06-12","2023-07-10","2023-08-14","2023-09-11","2023-10-09","2024-05-13","2024-06-10","2024-07-15","2024-08-12","2024-09-09","2024-10-14"];
const expected=starts.flatMap(s=>Array.from({length:7},(_,i)=>new Date(Date.parse(s+'T00:00:00Z')+i*86400000).toISOString().slice(0,10)));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),rows=R.read(),sources=[],missing=[],cohorts=[];
for(const start of starts){
 const points=[];
 for(const date of expected.filter(d=>d>=start&&Date.parse(d)-Date.parse(start)<7*86400000)){
  const file=path.join(dir,date+'.ndjson');if(!fs.existsSync(file)){missing.push(date);continue;}
  const raw=fs.readFileSync(file),meta=JSON.parse(fs.readFileSync(path.join(dir,date+'.source.json'),'utf8'));
  const year=date.slice(0,4),url='https://noaaocm.blob.core.windows.net/ais/csv2/csv'+year+'/ais-'+date+'.csv.zst';
  if(meta.date!==date||meta.url!==url||!/^[0-9a-f]{64}$/.test(meta.archiveSha256))throw Error('Source mismatch '+date);
  const dayRows=raw.toString('utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  points.push(...dayRows);sources.push({...meta,extractSha256:hash(raw),rows:dayRows.length});
 }
 rows.push(...points);const data=zlib.gzipSync(JSON.stringify(points)),file='cohort-'+start+'.json.gz';
 fs.writeFileSync(path.join(out,file),data);cohorts.push({start,file,rows:points.length,sha256:hash(data)});
}
const h=H.summarize(rows,{sources,missing,geometry:'USACE corridor.json'}),v=V.analyze(rows),m=M.evaluate(rows,2025);
const report={schema:1,expected,missing,sources,cohorts,retainedPriorDays:79,history:h.summary,visitAssociation:v,model:m,forecastEnabled:false};
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
console.log('MULTISEASON_RESULT '+JSON.stringify({acquired:sources.length,missing,cohorts,history:h.summary,visitAssociation:{associations:v.associations,targetEvidence:v.targetEvidence,censored:v.censored},model:m}));
