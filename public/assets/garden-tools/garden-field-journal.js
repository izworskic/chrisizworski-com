/* Local journal core; visitor reports are not independent field validation. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./garden-harvest.js'),require('./garden-microclimate.js'));else root.GardenFieldJournal=factory(root.GardenHarvest,root.GardenMicroclimate);})(typeof globalThis!=='undefined'?globalThis:this,function factory(H,M){
'use strict';
const schema='garden-field-journal-v1',DAY=86400000,sites=['bay-city','detroit','grand-rapids','kalamazoo','traverse-city','marquette','houghton'],kinds=['emergence','flowering','fruit-set','first-green-harvest','first-ripe-harvest','first-harvest','harvest','note','daily-air','paired-night','rain-gauge','irrigation','soil-feel','leaf-check','harvest-weight','plant-loss'];
const dateOK=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s&&s>='1900-01-01'&&s<='2100-12-31';
const str=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(s);
const temp=n=>Number.isFinite(n)&&n>=-80&&n<=140;
const add=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const elapsed=(a,b)=>(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY;
function blank(){return {schema,plantings:[],entries:[]};}
function validate(data,today){
 if(!dateOK(today)||!data||data.schema!==schema||!Array.isArray(data.plantings)||!Array.isArray(data.entries)||data.plantings.length>100||data.entries.length>4000)throw Error('Invalid journal or size limit');
 const plantings=[],entries=[],ids=new Set(),byId=new Map(),daily=new Set();
 for(const p of data.plantings){
  if(!p||!idOK(p.id)||ids.has(p.id)||!str(p.crop,120)||!str(p.bed,80)||!sites.includes(p.siteId)||!dateOK(p.date)||p.date>today||(p.packetDays!==null&&(!Number.isInteger(p.packetDays)||p.packetDays<1||p.packetDays>365)))throw Error('Invalid planting');
  const model=p.modelId===null?null:Object.hasOwn(H.models,p.modelId)?H.models[p.modelId]:null;
  if(p.modelId!==null&&(!model||p.biofix!==model.biofix)||p.modelId===null&&p.biofix!==null)throw Error('Model or starting stage mismatch');
  const clean={id:p.id,crop:p.crop.trim(),bed:p.bed.trim(),siteId:p.siteId,date:p.date,packetDays:p.packetDays,modelId:p.modelId,biofix:p.biofix};
  // Optional planning reference only. It never changes a harvest model,
  // weather region or observation. Old exports have no guideCropId.
  if(p.guideCropId!==undefined){
   if(typeof p.guideCropId!=='string'||!/^[a-z][a-z0-9-]{0,48}$/.test(p.guideCropId))throw Error('Invalid crop reference');
   clean.guideCropId=p.guideCropId;
  }
  if(p.productivity!==undefined&&p.productivity!==null){
   const q=p.productivity,groups=['tomatoes','peppers','cucumbers','squash','beans','brassicas','potatoes','corn','leafy','roots','onions','herbs','melons','other'];
   const dimension=v=>typeof v==='number'&&Number.isFinite(v)&&v>=.1&&v<=100;
   if(!q||!groups.includes(q.group)||!((q.lengthFt===null&&q.widthFt===null)||(dimension(q.lengthFt)&&dimension(q.widthFt)))||q.plantedCount!==null&&(!Number.isInteger(q.plantedCount)||q.plantedCount<1||q.plantedCount>10000)||q.closedOn!==null&&(!dateOK(q.closedOn)||q.closedOn<p.date||q.closedOn>today)||typeof q.complete!=='boolean'||q.complete!==(q.closedOn!==null))throw Error('Invalid productivity profile or completion date');
   clean.productivity={group:q.group,lengthFt:q.lengthFt,widthFt:q.widthFt,plantedCount:q.plantedCount,closedOn:q.closedOn,complete:q.complete};
  }
  plantings.push(clean);ids.add(p.id);byId.set(p.id,clean);
 }
 for(const e of data.entries){
  const p=byId.get(e?.plantingId);
  if(!e||!p||!idOK(e.id)||ids.has(e.id)||!dateOK(e.date)||e.date<p.date||e.date>today||!kinds.includes(e.kind)||typeof e.note!=='string'||e.note.length>1000)throw Error('Invalid observation');
  const clean={id:e.id,plantingId:e.plantingId,date:e.date,kind:e.kind,note:e.note};
  if(e.kind==='daily-air'){
   if(e.date>=today||!temp(e.minF)||!temp(e.maxF)||e.minF>e.maxF||e.fullShieldedDay!==true)throw Error('Daily air needs a completed shielded-air day');
   Object.assign(clean,{minF:e.minF,maxF:e.maxF,fullShieldedDay:true});
  }
  if(e.kind==='paired-night'){
   if(!temp(e.gardenLowF)||!temp(e.referenceLowF)||!str(e.referenceId,100)||!['clear-calm','cloudy-windy','other'].includes(e.regime)||e.sameNightWindow!==true||e.comparableShieldedAirHeight!==true)throw Error('Comparable paired observations required');
   Object.assign(clean,{gardenLowF:e.gardenLowF,referenceLowF:e.referenceLowF,referenceId:e.referenceId.trim(),regime:e.regime,sameNightWindow:true,comparableShieldedAirHeight:true});
  }
  if(e.kind==='rain-gauge'||e.kind==='irrigation'){
   if(!Number.isFinite(e.inches)||e.inches<0||e.inches>10||e.kind==='rain-gauge'&&e.date>=today||e.kind==='irrigation'&&e.inches===0)throw Error('Enter a valid completed daily rain total or applied irrigation depth');
   clean.inches=e.inches;
  }
  if(e.kind==='soil-feel'){
   if(!['wet','moist','getting-dry','dry'].includes(e.feel))throw Error('Choose a measured soil feel');
   clean.feel=e.feel;
  }
  if(e.kind==='leaf-check'){
   if(!['none','rings','small-spots','water-soaked','white-powder','angular-yellow','other'].includes(e.sign)||!['wet','dry','unknown'].includes(e.foliage)||!Number.isInteger(e.leavesChecked)||e.leavesChecked<1||e.leavesChecked>200||!Number.isInteger(e.leavesAffected)||e.leavesAffected<0||e.leavesAffected>e.leavesChecked||(e.sign==='none')!==(e.leavesAffected===0))throw Error('Enter a consistent leaf check and actual leaf counts');
   Object.assign(clean,{sign:e.sign,foliage:e.foliage,leavesChecked:e.leavesChecked,leavesAffected:e.leavesAffected});
  }
  if(e.kind==='harvest-weight'){
   if(!Number.isInteger(e.usableG)||!Number.isInteger(e.discardedG)||e.usableG<0||e.discardedG<0||e.usableG+e.discardedG<=0||e.usableG+e.discardedG>1000000)throw Error('Record a positive weighed harvest or discarded produce amount, in grams');
   Object.assign(clean,{usableG:e.usableG,discardedG:e.discardedG});
  }
  if(e.kind==='plant-loss'){
   if(!Number.isInteger(e.lostCount)||e.lostCount<1||e.lostCount>10000)throw Error('Record an actual count of lost plants');
   clean.lostCount=e.lostCount;
  }
  if(['harvest-weight','plant-loss','first-green-harvest','first-ripe-harvest','first-harvest','harvest'].includes(e.kind)&&p.productivity?.complete&&e.date>p.productivity.closedOn)throw Error('Reopen this planting before recording a later harvest or loss');
  if(['daily-air','paired-night','rain-gauge','irrigation','soil-feel','leaf-check','harvest-weight','plant-loss'].includes(e.kind)){
   const key=[e.plantingId,e.date,e.kind].join('|');if(daily.has(key))throw Error('Only one reading of this kind per planting and date; remove the old reading first');daily.add(key);
  }
  ids.add(e.id);entries.push(clean);
 }
 const losses=new Map();for(const e of entries)if(e.kind==='plant-loss')losses.set(e.plantingId,(losses.get(e.plantingId)||0)+e.lostCount);
 for(const p of plantings){
  if(p.productivity?.plantedCount!=null&&(losses.get(p.id)||0)>p.productivity.plantedCount)throw Error('Recorded plant losses exceed the original planted count');
  if(p.productivity?.complete){
   const rows=entries.filter(e=>e.plantingId===p.id),weighed=new Set(rows.filter(e=>e.kind==='harvest-weight').map(e=>e.date));
   if(rows.some(e=>['first-green-harvest','first-ripe-harvest','first-harvest','harvest'].includes(e.kind)&&!weighed.has(e.date)))throw Error('Finished planting has a harvest milestone without a weighed record');
  }
 }
 return {schema,plantings,entries};
}
function summarize(data,id,today,history=null){
 const d=validate(data,today),p=d.plantings.find(x=>x.id===id);if(!p)return null;
 const entries=d.entries.filter(e=>e.plantingId===id).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const m=p.modelId?H.models[p.modelId]:null,endpoint=m?(m.endpoint==='first ripe harvest'?'first-ripe-harvest':m.endpoint==='first green harvest'?'first-green-harvest':'first-harvest'):null;
 const first=endpoint?entries.find(e=>e.kind===endpoint):entries.find(e=>['first-harvest','first-ripe-harvest','first-green-harvest'].includes(e.kind));
 const days=first?elapsed(p.date,first.date):null,packetDelta=days!==null&&p.packetDays!==null?days-p.packetDays:null;
 let comparison=null;
 if(m&&history?.schema==='garden-harvest-history-v1'&&history.scope==='historical-heat-crossings-not-observed-harvests'&&history.siteId===p.siteId&&history.modelId===p.modelId&&history.allReached===true&&Array.isArray(history.seasons)&&history.seasons.length===5&&new Set(history.seasons.map(s=>s?.year)).size===5&&history.seasons.every(s=>s&&Number.isInteger(s.year)&&s.year>=2021&&s.year<=2025&&dateOK(s.start)&&s.start===s.year+'-'+p.date.slice(5)&&dateOK(s.heatCrossingDate)&&s.heatCrossingDate>=s.start&&s.heatCrossingDate<=s.year+'-12-31'&&Number.isInteger(s.elapsedDays)&&s.elapsedDays===elapsed(s.start,s.heatCrossingDate))){
  const range=history.seasons.map(s=>s.elapsedDays),min=Math.min(...range),max=Math.max(...range);
  comparison={minDays:min,maxDays:max,actualDays:days,relation:days===null?null:days<min?'earlier':days>max?'later':'within'};
 }
 const weather=entries.filter(e=>e.kind==='daily-air').map(e=>({date:e.date,siteId:id,source:'visitor-reported shielded garden air',kind:'observation',minF:e.minF,maxF:e.maxF}));
 const cutoff=elapsed(p.date,today)>365?add(p.date,365):today;
 const heat=m?H.evaluate({modelId:p.modelId,biofix:p.biofix,asOf:cutoff,plantingDate:p.date,siteId:id,packetDays:p.packetDays,weather:weather.filter(w=>w.date<cutoff)}):null;
 return {planting:p,entries,firstHarvest:first||null,endpoint,actualDays:days,packetDelta,comparison,heat};
}
function paired(data,id,today,{referenceId,regime,referenceLowF,referenceDate}={}){
 const d=validate(data,today);if(!d.plantings.some(p=>p.id===id))throw Error('Unknown planting');
 const pairs=d.entries.filter(e=>e.plantingId===id&&e.kind==='paired-night').map(e=>({...e,siteId:id}));
 return M.assess({asOf:today,siteId:id,referenceId,regime,referenceLowF,referenceDate,pairs});
}
return {schema,blank,validate,summarize,paired,kinds,sites};
});
