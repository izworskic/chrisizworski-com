'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=process.argv[process.argv.indexOf('--source-root')+1];
const resolve=f=>path.join(root,f);
const html=fs.readFileSync(resolve('public/great-lakes-freighter-tracking/index.html'),'utf8');
const tracker=fs.readFileSync(resolve('public/assets/freighter-tracker.js'),'utf8');
const engine=resolve('public/assets/mackinac-ship-window.js');
const isCandidate=fs.existsSync(engine);
const results=[];
const add=(id,passed,observed)=>results.push({id,passed,observed});
if(!isCandidate){
 add('approach',false,'Original Mackinac tab shows generic positions but no physical span estimator or visitor window.');
 add('quiet-state',false,'Original tracker shows generic AIS silence, but has no span window or associated authority camera action.');
}else{
 const api=require(engine);
 const fixture=JSON.parse(fs.readFileSync(resolve('tests/fixtures/mackinac-noaa-passages.json'),'utf8'));
 const details=fixture.cases.map(({prior,current,before,after})=>{
  const now=Date.parse(current.seen)+60000;
  const w=api.createWatch();
  w.update([prior],now);w.update([current],now);
  const p=w.next([current],now);
  return {name:current.name,direction:p?.direction??null,bracket:!!p&&p.start<=Date.parse(before.seen)&&p.end>=Date.parse(after.seen),expired:w.next([current],now+api.MAX_FIX_AGE+1)===null};
 });
 add('approach',details.every(x=>x.bracket)&&details.some(x=>x.direction?.startsWith('Westbound'))&&details.some(x=>x.direction?.startsWith('Eastbound'))&&html.includes('Next ship under the Mackinac Bridge')&&tracker.includes('bridgeWatch.next(approvedBridgeVessels(reports.vessels),now)'),JSON.stringify(details));
 add('quiet-state',details.every(x=>x.expired)&&tracker.includes('No supported bridge passage window yet')&&html.includes('Official camera #3'),JSON.stringify(details.map(x=>({name:x.name,expired:x.expired}))));
}
const canonical=html.includes('rel="canonical" href="https://chrisizworski.com/great-lakes-freighter-tracking/"');
const tabs=['overview','mackinac','duluth','port-huron','saginaw','detroit','soo'].every(t=>html.includes('data-freighter-view="'+t+'"'));
const map=html.includes('id="freighterMap"');
add('map-identity',canonical&&tabs&&map,JSON.stringify({canonical,tabs,map}));
console.log(JSON.stringify({cases:results}));
