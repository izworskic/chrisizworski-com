'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../research/saginaw-ais'),manifest=require('../research/saginaw-ais/continuous-cohort-manifest.json');
function read(){const rows=require('./read-saginaw-research-cohort.cjs').read();for(const c of manifest.cohorts){if(!['restored','continuous'].includes(c.dir))throw Error('Unexpected cohort');const b=fs.readFileSync(path.join(root,c.dir+'-regional-cohort.json.gz'));if(crypto.createHash('sha256').update(b).digest('hex')!==c.sha256)throw Error('Historical cohort hash mismatch');const r=JSON.parse(zlib.gunzipSync(b,{maxOutputLength:25000000}));if(!Array.isArray(r)||r.length!==c.rows)throw Error('Historical cohort row count mismatch');rows.push(...r);}return rows;}
module.exports={read};
if(require.main===module){const rows=read(),H=require('../lib/saginaw-historical-passage.cjs'),P=require('../lib/saginaw-arrival-research.cjs');console.log(JSON.stringify({historical:H.summarize(rows,manifest).summary,calibration:P.evaluate(rows)},null,2));}
