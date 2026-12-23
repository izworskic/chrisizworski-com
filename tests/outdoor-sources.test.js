'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {lookup,validate} = require('../docs/outdoor-sources/lookup.cjs');
const sources = require('../docs/outdoor-sources/catalog.json');
const matches = (...args) => JSON.parse(lookup([...args,'--json'])).results;
const ids = (...args) => matches(...args).map(r=>r.id);

test('fieldbook records have stable IDs, valid metadata and reusable evidence',()=>{
  validate(sources);
  const keys=sources.map(r=>r.id);
  assert.deepEqual(keys,[...keys].sort());
  assert.equal(new Set(ids('--include-holds','--limit','1000')).size,sources.length);
  const row=sources[0];
  assert.throws(()=>validate([row,row]));
  assert.throws(()=>validate([row,{...row,id:'other'}]));
  for (const change of [{url:'http://example.org'},{reviewed:'2026-02-30'},{decision:''},
    {url:'https://example.org/?api_key=placeholder'},{evidence:'approved'},{evidence:'sample',example:''}]){
    assert.throws(()=>validate([{...row,...change}]));
  }
});

test('a new visitor question finds distinct sources and honors geographic scope',()=>{
  const rows=matches('--region','mi','quiet clear lake canoe launch');
  for(const id of ['mi-lake-clarity','mi-boat-access','nps-sound']) assert.ok(rows.some(r=>r.id===id),id);
  assert.ok(!matches('--region','mi','--limit','1000').some(r=>['on','il','hi','wi'].includes(r.region)));
  assert.equal(ids('Michigan fall colors hardwood hike')[0],'mi-forest-stands');
  assert.ok(ids('--format','api','--signal','observation','monarch host').includes('globi'));
});

test('current tool discovery uses the live registry and narrow follow-up questions',()=>{
  for(const [tool,term,expected] of [
    ['saginaw-river-ship-watch','dock passage ais','usace-docks'],
    ['shorefeel','beach temperature wind','canada-wcps'],
    ['living-garden','monarch host flower','globi'],
    ['aurora','','swpc-ovation'],['michigan-snow-totals','','iem-lsr']
  ]) assert.ok(ids('--tool',tool,term).includes(expected),tool);
  assert.deepEqual(ids('unrelatedxyz'),[]);
  assert.throws(()=>lookup(['--tool','missing-xyz']));
  assert.throws(()=>lookup(['--format','xml']));
  assert.throws(()=>lookup(['--region','unknown']));
  assert.throws(()=>lookup(['--limit','-1']));
});
test('holds remain discoverable without mixing them into ordinary recommendations',()=>{
  assert.ok(matches('--limit','1000').every(s=>s.evidence!=='hold'));
  for(const held of matches('--evidence','hold','--limit','1000')){
    assert.equal(held.evidence,'hold');
    assert.deepEqual(ids('--get',held.id),[held.id]);
    assert.ok(lookup(['--get',held.id]).includes(held.limits));
  }
});
test('new and existing tool entry points route to a single working lookup',()=>{
  for(const file of ['AGENTS.md','CLAUDE.md','.github/copilot-instructions.md','docs/PRODUCT_ENGINEERING_OS.md','docs/TOOL_DESIGN_WORKFLOW.md']){
    const name=path.join(__dirname,'..',file);
    const text=fs.readFileSync(name,'utf8');
    assert.match(text,/node docs\/outdoor-sources\/lookup\.cjs/);
    const link=text.match(/\[outdoor source catalog\]\(([^)]+)\)/);
    assert.ok(link && fs.existsSync(path.resolve(path.dirname(name),link[1])),file);
  }
});
