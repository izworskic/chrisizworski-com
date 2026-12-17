#!/usr/bin/env node
'use strict';
// Local research only. Never contact a provider or run anything from the catalog.
const {parseArgs} = require('node:util');
const catalog = require('./catalog.json');
const evidence = ['docs','sample','index','hold'];
const formats = ['api','map','file','grid'];
const signals = ['inventory','catalog','estimate','forecast','observation','bulletin'];
const note = 'Discovery only. Verify scope, rights, freshness and fallback with the publisher before use.';
const usage = `node docs/outdoor-sources/lookup.cjs [question or terms] [--tool registry-id]
  --region mi|on|il|wi|hi    Filter to potentially relevant coverage, including broader sources
  --format api|map|file|grid   --signal inventory|catalog|estimate|forecast|observation|bulletin
  --evidence docs|sample|index|hold   --include-holds   --limit 1..1000   --json
  --get source-id   Show a single candidate including any hold
  --check           Validate metadata offline`;

function validate(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('Empty source catalog');
  const ids = new Set(), links = new Set();
  for (const r of rows) {
    const bad = key => { throw Error('Invalid '+ key +' on '+r.id); };
    for (const field of ['id','source','topic','region','signal','keywords','format','decision','limits','url','evidence','reviewed']) {
      if (typeof r[field] !== 'string' || !r[field].trim() || /[\x00-\x1f]/.test(r[field])) bad(field);
    }
    if (!/^[a-z][a-z0-9-]*$/.test(r.id) || ids.has(r.id)) bad('id');
    ids.add(r.id);
    if (!formats.includes(r.format) || !signals.includes(r.signal) || !evidence.includes(r.evidence)) bad('classification');
    if (!/^[a-z]+$/.test(r.region)) bad('region');
    if (!/^\d{4}-\d\d-\d\d$/.test(r.reviewed) || isNaN(Date.parse(r.reviewed)) ||
      new Date(r.reviewed).toISOString().slice(0,10) !== r.reviewed) bad('date');
    if (['sample','index'].includes(r.evidence) && !r.example) bad('missing example');
    for (const key of ['url',...('example' in r ? ['example'] : [])]) {
      if (typeof r[key] !== 'string') bad(key);
      const u = new URL(r[key]);
      if (u.protocol !== 'https:' || u.username || u.password ||
        [...u.searchParams.keys()].some(k => /^(api[-_]?key|key|signature|sig|token|access[-_]?token|auth|x-amz-signature)$/i.test(k))) bad(key);
      if (key==='url') {
        u.hash='';
        if (links.has(u.href)) bad('duplicate source');
        links.add(u.href);
      }
    }
  }
}
const variants = {
  boaters:'boat',boating:'boat',paddling:'paddle',canoeing:'canoe',kayaking:'kayak',
  launches:'launch',freighters:'freighter',ships:'ship',campsites:'campground',
  birding:'bird',hiking:'hike',gardening:'garden',gardener:'garden',trees:'tree',
  quieter:'quiet',quietest:'quiet',solitude:'quiet',clearest:'clarity',clearer:'clarity',
  birdwatching:'bird',lakes:'lake',trails:'trail',rivers:'river',buoys:'buoy',
  campgrounds:'campground',camping:'campground',growing:'garden',plantings:'planting',
  depths:'depth',warmest:'temperature',coldest:'temperature',warm:'temperature',
  sighting:'watching',sightings:'watching',colours:'color',colors:'color',autumn:'fall',
  snowfall:'snow',moonrise:'moon',docks:'dock',butterflies:'butterfly',fishing:'fish',
  michigan:'mi',ontario:'on',wisconsin:'wi',hawaii:'hi',illinois:'il'
};
const noise = new Set('a an and any are around as at be bed before best by can do does during for from how i in is it live map me my near of on or our places planner should that the this to today tool us what when where which will with would your'.split(' '));
function tokens(s) {
  return [...new Set((s.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(t=>!noise.has(t)).map(t=>variants[t]||t))];
}
// Rare search terms (e.g. quiet, secchi) distinguish tools better than lake or water.
const index=catalog.map(r=>({r,key:tokens(r.keywords+' '+r.id+' '+r.source),decision:tokens(r.decision)}));
const count=new Map();
for(const {key,decision} of index) {
  for (const t of new Set([...key,...decision])) count.set(t,(count.get(t)||0)+1);
}
const scope = {
  mi:'global northamerica greatlakes midwest us mi',
  il:'global northamerica greatlakes midwest us il',
  wi:'global northamerica greatlakes midwest us wi',
  on:'global northamerica greatlakes ca on',
  hi:'global us hi'
};
function lookup(args) {
  const options={};
  for(const k of ['json','check','include-holds','help']) options[k]={type:'boolean'};
  for(const k of ['region','tool','get','format','limit','signal','evidence']) options[k]={type:'string'};
  const {values:v,positionals:p}=parseArgs({args,options,allowPositionals:true});
  validate(catalog);
  if(v.help) return usage;
  if(v.check) return 'Valid outdoor source catalog ('+catalog.length+' records)';
  for (const [key,set] of Object.entries({region:Object.keys(scope),format:formats,signal:signals,evidence})) {
    if(v[key]!==undefined && !set.includes(v[key])) throw Error('Unknown '+key+' option');
  }
  const limit = Number(v.limit??6);
  if (!Number.isInteger(limit) || limit<1 || limit>1000) throw Error('Invalid limit');
  let rows;
  if(v.get!==undefined) {
    if(p.length || Object.keys(v).some(k=>!['get','json'].includes(k))) throw Error('Use --get with --json only');
    rows=catalog.filter(r=>r.id===v.get);
    if(!rows.length) throw Error('Unknown source ID');
  } else {
    let owner=[];
    if(v.tool!==undefined) {
      const tool=require('../../benchmarks/tool-network-registry.json').tools.find(t=>t.id===v.tool);
      if(!tool) throw Error('Unknown tool ID. For a new tool, search by visitor question.');
      owner=tokens(tool.name+' '+tool.primaryIntent);
    }
    const words=tokens(p.join(' '));
    const region=v.region;
    const preference=region || [...words,...owner].find(w=>Object.hasOwn(scope,w));
    owner=owner.filter(w=>!Object.hasOwn(scope,w));
    const wanted=words.filter(w=>!Object.hasOwn(scope,w));
    const title = p.join(' ').trim().toLowerCase();
    const weighted = [];
    for (const {r,key,decision} of index) {
      if(r.evidence==='hold' && !v['include-holds'] && v.evidence!=='hold') continue;
      if(['format','evidence','signal'].some(k=>v[k] && r[k]!==v[k])) continue;
      if(region && !scope[region].split(' ').includes(r.region)) continue;
      const score = terms=>terms.reduce((s,t)=>{
        const weight=key.includes(t)?4:decision.includes(t)?1:0;
        return s + weight * Math.log(1+catalog.length/(count.get(t)||1));
      },0);
      const main=score(wanted), context=score(owner);
      if(title!==r.id && (wanted.length ? !main : v.tool!==undefined && context<5)) continue;
      weighted.push({r,weight:(title===r.id?1000:0)+main*10+context+(preference===r.region?10:0)});
    }
    rows=weighted.sort((a,b)=>b.weight-a.weight || a.r.id.localeCompare(b.r.id)).slice(0,limit).map(x=>x.r);
  }
  const guidance=note+(rows.length?'':' No match. Broaden the query or research a primary source and add it here.');
  if(v.json) return JSON.stringify({guidance,results:rows},null,2);
  return [guidance,...rows.map(r=>[
    r.id+' | '+r.source+' | '+[r.region,r.signal,r.format,r.evidence,r.reviewed].join(' / '),
    r.decision, r.limits, r.url, ...(v.get && r.example ? ['Example '+r.example] : [])
  ].join('\n'))].join('\n\n');
}
module.exports={validate,lookup};
if(require.main===module) {
  try {console.log(lookup(process.argv.slice(2)));}
  catch(err) {console.error(err.message); process.exitCode=1;}
}
