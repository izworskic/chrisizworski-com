'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const J=require('../public/assets/garden-tools/garden-field-journal.js');
const today='2026-11-28',plant={id:'p1',crop:'Big Beef',bed:'South',siteId:'bay-city',date:'2025-05-25',packetDays:84,modelId:'big-beef',biofix:'transplant-3-5-leaves'};
const other={...plant,id:'p2',bed:'North',crop:'Brandywine',modelId:null,biofix:null};
const note=(id,plantingId,date,kind='note')=>({id,plantingId,date,kind,note:''});
const data={schema:J.schema,plantings:[plant,other],entries:[note('e1','p1','2025-08-15','first-ripe-harvest'),note('e2','p2','2025-07-15','first-harvest')]};
function history(){return {schema:'garden-harvest-history-v1',scope:'historical-heat-crossings-not-observed-harvests',siteId:'bay-city',modelId:'big-beef',allReached:true,seasons:[2021,2022,2023,2024,2025].map(year=>({year,start:year+'-05-25',heatCrossingDate:year+'-08-15',elapsedDays:82}))};}
test('journal backup round trip preserves independent crop records and actual harvest dates',()=>{
 const restored=J.validate(JSON.parse(JSON.stringify(data)),today);
 assert.deepEqual(restored,data);
 assert.equal(J.summarize(restored,'p1',today).actualDays,82);
 assert.equal(J.summarize(restored,'p1',today).packetDelta,-2);
 assert.equal(J.summarize(restored,'p2',today).actualDays,51);
 assert.equal(J.summarize(restored,'p1',today).entries.length,1);
});
test('invalid backups fail closed without mutating existing journal',()=>{
 for(const entries of [[...data.entries,note('e3','missing','2025-07-01')],[...data.entries,note('e1','p2','2025-07-01')],[...data.entries,note('e4','p1','2099-01-01')],[...data.entries,note('e5','p1','2025-02-30')]]){
  assert.throws(()=>J.validate({...data,entries},today));
 }
 assert.equal(data.entries.length,2);
});
test('five distinct complete historical seasons match the actual endpoint',()=>{
 assert.deepEqual(J.summarize(data,'p1',today,history()).comparison,{minDays:82,maxDays:82,actualDays:82,relation:'within'});
 for(const change of [h=>{h.seasons[1]={...h.seasons[0]};},h=>{h.seasons[1].elapsedDays=99;},h=>{h.seasons[1].heatCrossingDate='2022-02-30';},h=>{h.seasons[1].start='2023-05-25';},h=>{h.siteId='houghton';},h=>{h.schema='unknown';},h=>{h.seasons[1]=null;}]){const h=history();change(h);assert.equal(J.summarize(data,'p1',today,h).comparison,null);}
});
