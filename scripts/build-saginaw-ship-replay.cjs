'use strict';
// Offline only. Inputs are verified NOAA daily extracts produced by
// scripts/seaway-noaa-corridor.mjs --bbox 43.48,-83.99,43.66,-83.8.
const fs=require('node:fs');
const path=require('node:path');
const corridor=require('../public/saginaw-river-ship-watch/corridor.json');
const c=require('../public/assets/saginaw-ship-evidence.js').corridor(corridor);
const cases=[
  {dates:['2025-08-12'],mmsi:'316043882',name:'Algoma Intrepid',direction:'upstream',start:'2025-08-12T16:40:00Z',end:'2025-08-12T17:30:00Z',
    title:'Algoma Intrepid · passed downtown',result:'A freighter did pass Wenonah Park.',
    explanation:'On August 12, 2025, AIS fixes bracketed an upstream crossing at about 1:03 p.m. EDT. The track continued beyond downtown.',
    mapDescription:'Recorded Algoma Intrepid fixes continue from the lower river through Wenonah Park toward the upper river.'},
  {dates:['2025-06-15','2025-06-16'],mmsi:'367121040',name:'American Courage',direction:null,start:'2025-06-15T17:00:00Z',end:'2025-06-16T00:30:00Z',
    title:'American Courage · stayed downriver',result:'A river arrival was not a downtown sighting.',
    explanation:'In this June 15, 2025 replay, American Courage reported low speed near the Essexville docks, more than 3 miles downriver. The displayed track does not cross Wenonah Park.',
    mapDescription:'Recorded American Courage fixes cluster near lower-river docks, well downriver of Wenonah Park.'},
  {dates:['2025-11-11'],mmsi:'316036229',name:'Algoma Compass',direction:'downstream',start:'2025-11-11T13:55:00Z',end:'2025-11-11T14:40:00Z',
    title:'Algoma Compass · headed out past downtown',result:'A departing freighter passed the park.',
    explanation:'On November 11, 2025, AIS fixes bracketed the downstream crossing at about 9:11 a.m. EST. Ships pass the park in either direction.',
    mapDescription:'Recorded Algoma Compass fixes pass Wenonah Park downstream toward the lower river.'}
];
const from = process.argv[2];
if (!from) throw Error('Pass the directory containing YYYY-MM-DD.ndjson files');
function reviewField(rows,key,min,max,integer=false) {
  const values=new Set(rows.map(r=>r[key]).filter(n=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n))));
  return values.size===1 ? [...values][0] : null;
}
function position(p) { return [p.lat,p.lon]; }
const samples=cases.map(spec=>{
  const all=spec.dates.flatMap(d=>fs.readFileSync(path.join(from,d+'.ndjson'),'utf8').trim().split('\n').map(JSON.parse))
    .filter(p=>p.mmsi===spec.mmsi && p.type>=70 && p.type<=89).sort((a,b)=>a.t-b.t);
  const nearby=all.filter(p=>p.t>=Date.parse(spec.start)&&p.t<=Date.parse(spec.end))
    .map(p=>({...p,loc:c.locate(position(p))})).filter(p=>p.loc&&p.loc.offset<=.24);
  // Daily NOAA files can overlap at midnight. Deduplicate identical coordinates
  // and discard a timestamp when its positions conflict, rather than picking one.
  const fixesByTime=Map.groupBy(nearby,p=>p.t);
  const replay=[...fixesByTime.values()].filter(group=>group.every(p=>p.lat===group[0].lat&&p.lon===group[0].lon)).map(group=>group[0]);
  if(replay.length<5) throw Error(spec.name+': insufficient fixes');
  let crossing=null;
  for(let i=1;i<replay.length;i++) {
    const b=replay[i],a=replay[i-1],dt=b.t-a.t;
    const x=a.loc.km-c.gate,y=b.loc.km-c.gate;
    const direction=x<-.025&&y>.025?'upstream':x>.025&&y<-.025?'downstream':null;
    const knots=Math.abs(y-x)*3600000/(dt*1.852);
    if(direction && dt>=30000 && dt<=240000 && knots>=.7 && knots<=16) {
      crossing={direction,firstFix:{seen:new Date(a.t).toISOString(),point:position(a)},secondFix:{seen:new Date(b.t).toISOString(),point:position(b)}};
      break;
    }
  }
  if(crossing?.direction!==(spec.direction??undefined) ||
     (!spec.direction && !replay.every(fix=>fix.loc.km<c.gate-5))) throw Error(spec.name+': incorrect corridor outcome');
  const lines=[];
  let seq=[];
  for(const p of replay) {
    const prev=seq.at(-1);
    if(prev && (p.t-prev.t>240000 || Math.abs(p.loc.km-prev.loc.km)>1.5)) {
      if(seq.length>1)lines.push(seq.map(position));
      seq=[];
    }
    seq.push(p);
  }
  if(seq.length>1)lines.push(seq.map(position));
  const {title,result,explanation,mapDescription}=spec;
  return {title,result,explanation,mapDescription,mmsi:spec.mmsi,sourceDays:spec.dates,crossing,lines,acceptedFixes:replay.length,
    vessel:{name:spec.name,shipType:reviewField(replay,'type',1,99,true),lengthMeters:reviewField(replay,'len',1,500)},
    fixes:replay.map(p=>({seen:new Date(p.t).toISOString(),point:position(p)}))};
});
const output={schema:2,source:'NOAA Marine Cadastre 2025 daily AIS data (CC0); source days and guardrails are reproducible',samples};
process.stdout.write(JSON.stringify(output)+'\n');
