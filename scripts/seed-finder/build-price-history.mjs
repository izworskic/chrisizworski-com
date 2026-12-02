#!/usr/bin/env node
// Prepare historical references and weekly deltas before the one data commit.
// Immutable raw snapshots are retained through the previous data commit parent.
import fs from 'node:fs';
import path from 'node:path';
import {snapshot,changes} from './price-intelligence.mjs';
const [previousDir,currentDir,previousSha]=process.argv.slice(2);
if(!previousDir||!currentDir||!/^[a-f0-9]{40}$/.test(previousSha||''))throw Error('Expected previous directory, current directory and pinned previous SHA');
function read(dir,file){return JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));}
function load(dir){const index=read(dir,'index.json');return snapshot(index,index.crops.map(c=>read(dir,'crops/'+c.crop+'.json')));}
const previous=load(previousDir),current=load(currentDir);
const historyPath=path.join(previousDir,'price-history','index.json');
const old=fs.existsSync(historyPath)?JSON.parse(fs.readFileSync(historyPath,'utf8')):{schema:1,snapshots:[]};
if(old.schema!==1||!Array.isArray(old.snapshots)||old.snapshots.some(s=>!Number.isFinite(Date.parse(s.observedAt))||!/^[a-f0-9]{40}$/.test(s.commit)))throw Error('Invalid historical manifest');
// Preserve the original pinned December 1 baseline even if an old publisher
// ran in between the archive and the first history-aware release.
const baseline={observedAt:'2026-12-01T22:18:08.872Z',commit:'5f08dc3d88ae62a8a0b1a8b8a9df8409f2f4a51e'};
const seed=old.snapshots.length===0&&Date.parse(previous.observedAt)>Date.parse(baseline.observedAt)?[baseline]:old.snapshots;
const history=[...seed,{observedAt:previous.observedAt,commit:previousSha}];
if(history.some((s,i)=>i>0&&Date.parse(s.observedAt)<=Date.parse(history[i-1].observedAt)))throw Error('Historical sequence not strictly increasing');
const delta=changes(previous,current);
const target=path.join(currentDir,'price-history');
fs.mkdirSync(target,{recursive:true});
fs.writeFileSync(path.join(target,'index.json'),JSON.stringify({schema:1,currentObservedAt:current.observedAt,snapshots:history},null,2)+'\n');
// Split by crop so a visitor need not fetch portfolio-wide events.
const byCrop=new Map();
for(const e of delta.events){const c=e.after?.crop??e.before?.crop;if(!byCrop.has(c))byCrop.set(c,[]);byCrop.get(c).push(e);}
fs.mkdirSync(path.join(target,'changes'),{recursive:true});
for(const [crop,events] of byCrop){
 if(!/^[a-z0-9-]+$/.test(crop))throw Error('Unsafe crop identity');
 fs.writeFileSync(path.join(target,'changes',crop+'.json'),JSON.stringify({schema:1,from:delta.from,to:delta.to,events}));
}
const priorSummaryPath=path.join(previousDir,'price-history','summary.json');
const priorSummary=fs.existsSync(priorSummaryPath)?read(previousDir,'price-history/summary.json'):{};
if(priorSummary.to&&priorSummary.to!==previous.observedAt)throw Error('Previous quality summary does not match snapshot');
const heldStores=new Set(priorSummary.heldStores||[]),heldPackets=new Set(priorSummary.heldPackets||[]);
for(const a of delta.alerts){
 if(a.type==='coverage-drop'||a.type==='invalid-observation')heldStores.add(a.store);
 if(a.id)heldPackets.add(a.id);
}
for(const e of delta.events)if(e.type==='identity-review')heldPackets.add(e.id);
for(const o of current.offers)if(o.priceCents===0)heldPackets.add(o.id);
// Persistent quality holds are deliberately not cleared by another matching read.
// A later reviewed release must add an explicit, auditable clearance mechanism.
const summary={schema:1,from:delta.from,to:delta.to,events:delta.events.length,alerts:delta.alerts,quarantinedStores:delta.quarantinedStores,heldStores:[...heldStores].sort(),heldPackets:[...heldPackets].sort(),changedCrops:[...byCrop.keys()].sort(),source:'weekly harvest; not checkout or promotion verification'};
fs.writeFileSync(path.join(target,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({history:history.length,events:summary.events,alerts:summary.alerts.length,quarantinedStores:summary.quarantinedStores}));

// Stamp the same observation time in index and crop files for consistency checks.
const liveIndex=read(currentDir,'index.json');
liveIndex.priceHistorySchema=1;
liveIndex.priceQuality={observedAt:current.observedAt,heldStores:summary.heldStores,heldPackets:summary.heldPackets,quarantinedStores:summary.quarantinedStores};
for(const c of liveIndex.crops){
 const file='crops/'+c.crop+'.json',crop=read(currentDir,file);
 crop.generatedAt=liveIndex.generatedAt;
 fs.writeFileSync(path.join(currentDir,file),JSON.stringify(crop));
}
fs.writeFileSync(path.join(currentDir,'index.json'),JSON.stringify(liveIndex));
