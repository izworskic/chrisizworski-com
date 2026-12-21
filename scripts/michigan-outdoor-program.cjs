'use strict';
// Read-only planning. The public queue never imports analytics or controls releases.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = p => JSON.parse(fs.readFileSync(path.resolve(__dirname,'..',p),'utf8'));
const dir = 'docs/programs/michigan-outdoor-intelligence';
function load() {
  return {
    ...read(dir+'/portfolio.json'),queue:read(dir+'/queue.json'),
    tools:read('benchmarks/tool-network-registry.json').tools,
    sources:read('docs/outdoor-sources/catalog.json')
  };
}
function validate(db) {
  const ids = new Set();
  const allowed = (values, list, name)=>{
    assert.ok(Array.isArray(values) && values.length && new Set(values).size===values.length,name);
    for (const value of values) assert.ok(list.includes(value),name+' unknown '+value);
  };
  const refs=Object.keys(db.references);
  for (const ref of Object.values(db.references)) assert.ok(ref.title && new URL(ref.url).protocol==='https:');
  for (const c of Object.values(db.capabilities)) allowed(c.reuse,refs,c.question);
  for (const d of db.decisions) {
    assert.ok(d.id && !ids.has(d.id),'Duplicate decision '+d.id);
    ids.add(d.id);
    for (const key of ['activity','place','title','question','baseline','proposal','reversal','check'])
      assert.ok(d[key]?.trim(),d.id+' missing '+key);
    allowed([d.kind],['Reuse','Improve','New','Combine'],d.id);
    allowed([d.capability],Object.keys(db.capabilities),d.id);
    allowed(d.seasons,['All','Spring','Summer','Fall','Winter'],d.id);
    allowed(d.tools,db.tools.map(t=>t.id),d.id);
    allowed([d.home],d.tools,d.id);
    allowed(d.sources,db.sources.map(s=>s.id),d.id);
    allowed(d.evidence,refs,d.id);
  }
  allowed(db.queue.map(x=>x.id),[...ids],'queue');
  for (const item of db.queue) {
    allowed([item.state],['pilot','repair','research','monitor','hold','done'],item.id);
    assert.ok(item.action?.trim() && item.evidence?.trim(),item.id);
  }
  return ids.size;
}
const dateHere=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(Date.now());
function seasons(date) {
  const t=Date.parse(date+'T12:00:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(t) ||
      new Date(t).toISOString().slice(0,10)!==date) throw Error('Use a real YYYY-MM-DD planning date');
  const season=n=>['Winter','Spring','Summer','Fall'][Math.floor(((new Date(t+n*86400000).getUTCMonth()+1)%12)/3)];
  return {now:season(0),prepare:[...new Set([season(60),season(90)])]};
}
function plan(db,date) {
  validate(db);
  const window=seasons(date);
  const fits=(d,s)=>d.seasons.includes('All') || d.seasons.includes(s);
  const seasonal=s=>db.decisions.filter(d=>fits(d,s)).map(d=>d.id);
  const items=db.queue.filter(x=>['pilot','repair','research'].includes(x.state)).map(item=>{
    const d=db.decisions.find(d=>d.id===item.id);
    const timing=fits(d,window.now)?'now':window.prepare.some(s=>fits(d,s))?'prepare':'later';
    const rank={pilot:0,repair:1,research:{now:2,prepare:3,later:4}[timing]}[item.state];
    return {...item,timing,rank,title:d.title,home:d.home,check:d.check};
  }).sort((a,b)=>a.rank-b.rank);
  return {date,window,now:seasonal(window.now),prepare:[...new Set(window.prepare.flatMap(seasonal))],
    items,followUp:db.queue.filter(x=>x.state==='monitor')};
}
function main(args) {
  const db=load();
  const [command='--next',arg]=args;
  if (command==='--check') return validate(db)+' decisions checked against the tool and source registries.';
  if (command==='--show') {
    validate(db);
    const d=db.decisions.find(d=>d.id===arg);
    if (!d) throw Error('Unknown decision. Use --list.');
    return JSON.stringify({...d,capability:db.capabilities[d.capability],
      tools:d.tools.map(id=>db.tools.find(t=>t.id===id).canonical),
      evidence:d.evidence.map(k=>db.references[k]),queue:db.queue.find(q=>q.id===arg)||'Unscheduled'},null,2);
  }
  if (!['--next','--list','--json'].includes(command)) throw Error('Use --next [YYYY-MM-DD], --list, --show ID, --json or --check');
  const p=plan(db,arg??dateHere());
  if (command==='--json') return JSON.stringify(p,null,2);
  if (command==='--list') return db.decisions.map(d=>[d.id,d.kind,d.seasons.join('/'),d.title].join(' | ')).join('\n');
  const lines=['Michigan Outdoor Intelligence · '+p.date+' · '+db.decisions.length+' decisions',
    p.window.now+' now · prepare 60–90 days ahead for '+p.window.prepare.join(' and '),
    'Can the person choose, explain the constraint and take the next step?'];
  for (const [i,x] of p.items.slice(0,3).entries()) {
    lines.push((i?'Alternative':'Next')+' · '+x.id+' · '+x.home+' · '+x.state+' · '+x.timing,x.action);
    if (!i) lines.push(x.evidence,'Check · '+x.check);
  }
  if (!p.items.length) lines.push('No queued work. Revisit the seasonal inventory.');
  const upcoming=p.prepare.filter(id=>!p.now.includes(id));
  if (upcoming.length) lines.push('Coming into season · '+upcoming.join(', '));
  for (const x of p.followUp) lines.push('Measure · '+x.id+' · '+x.action);
  lines.push('Editorial order only. Check private commercial evidence before investing.',dir+'/OPERATIONS.md');
  return lines.join('\n');
}
module.exports={load,validate,plan,seasons,main};
if (require.main===module) {
  try { console.log(main(process.argv.slice(2))); }
  catch (e) { console.error(e.message); process.exitCode=1; }
}
