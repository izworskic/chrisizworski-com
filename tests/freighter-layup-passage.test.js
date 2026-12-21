'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {passageIndex,passageLookup,passageStory}=require('../public/assets/freighter-layup-model.js');
const {freshSeason,addEvidence,rollover}=require('../lib/freighter-layup-season.js');
const registry=require('../public/assets/freighter-layup-registry.json');
const notes=require('../public/assets/freighter-layup-passages.json');
const {season,...cort}=require('../data/freighter-layup-editorial.json').events.find(e=>e.vessel.key==='stewart-j-cort'&&e.season==='2026-27');
const winter={id:season,state:'active_current',records:[]};
const archive=registry.seasons.find(s=>s.id==='2025-26');
const fixture={...registry,seasons:[winter,archive,registry.seasons.find(s=>s.id==='2024-25')]};
const ships=passageIndex(fixture,notes);
const find=q=>passageLookup(ships,q)[0];

test('reviewed evidence matches one vessel, one destination and one winter',()=>{
  const linked=ships.flatMap(s=>Object.values(s.notes).flat());
  for(const note of notes.filter(n=>fixture.seasons.some(s=>s.id===n.season))){
    assert.ok(linked.includes(note),note.name);
    assert.match(note.source,/^https:\/\//);
  }
  const n=notes.find(item=>item.id==='john-j-boland');
  for(const change of [{date:'2026-01-31'},{date:'2025-11-31'},{season:'2019-20'},{name:'Another ship'},
    {source:'javascript:bad'},{date:'2024-12-01'},{harborId:'toledo'},{kind:'ais_stopped'}]){
    const index=passageIndex(fixture,[{...n,...change}]);
    assert.deepEqual(index.find(v=>v.id===n.id).notes,{});
  }
});
test('a saved name requires an exact alias and a shared surname offers a choice',()=>{
  assert.deepEqual(passageLookup(ships,'Tregurtha').map(s=>s.id),['lee-a-tregurtha','paul-r-tregurtha']);
  assert.equal(passageLookup(ships,'Cort',true).length,0);
  assert.equal(passageLookup(ships,'M/V STEWART J CORT',true)[0].id,'stewart-j-cort');
  assert.equal(passageLookup(ships,'Janes R Barker',true).length,0);
  assert.equal(passageLookup(ships,'',false).length,0);
});
test('a yard transfer, silence and missing ledger cannot supply a winter berth',()=>{
  assert.equal(passageStory(find('Arthur M Anderson'),winter).state,'transfer');
  assert.equal(passageStory(find('Arthur M Anderson'),winter).record,undefined);
  assert.equal(passageStory(find('Lee A Tregurtha'),winter).steps.length,0);
  assert.equal(passageStory(find('Lee A Tregurtha'),winter,true).state,'unavailable');
  assert.equal(passageStory(find('Stewart J Cort'),winter).state,'movement');
  assert.equal(passageStory(find('Stewart J Cort'),winter).linked,false);
});
test('archived final lock transit, winter arrival, port confirmation and departure stay distinct',()=>{
  const lee=passageStory(find('Lee A Tregurtha'),archive);
  assert.equal(lee.linked,true);assert.equal(lee.known,true);
  assert.deepEqual(lee.steps.map(s=>s.date),['2026-01-16','2026-01-30','2026-04-05']);
  const spirit=passageStory(find('American Spirit'),archive);
  assert.equal(spirit.known,false);assert.equal(spirit.state,'reported');
  assert.deepEqual(spirit.steps.map(s=>s.label),['Final Soo passage','Reported arrival','Reported facility']);
  assert.equal(passageStory(find('Burns Harbor'),archive).linked,false);
  assert.equal(passageStory(find('Indiana Harbor'),archive).steps.length,2);
  assert.equal(passageStory(find('Stewart J Cort'),archive).known,false);
  for(const s of fixture.seasons.slice(1))for(const v of s.records){
    const story=passageStory(find(v.name),s);
    assert.ok(story.historic&&story.steps.length>0&&story.steps.every(step=>step.source.startsWith('https://')&&step.date),v.name);
  }
});
test('Cort report survives a second refresh and stays behind when the season rolls over',()=>{
  const now='2026-12-15T15:00:00Z';
  const first=addEvidence(freshSeason(season),cort,now);
  assert.equal(addEvidence(first.ledger,cort,now).changed,false);
  assert.equal(first.ledger.events[0].confidence,'reported');
  const next=rollover(first.ledger,'2027-28');
  assert.deepEqual(next.events,[]);
  assert.equal(next.previousSeasons[0].events[0].berth,'Fincantieri Shipyard');
});
