import {day,offset} from '../assets/winter-trip-core.mjs';
import {WATERS} from './waters.mjs';
import {concentration} from './concentration.mjs';

const hour=3600000;
const short=date=>new Date(date+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const missing=reason=>({kind:'missing',reason});
const validDate=date=>typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&
  Number.isFinite(Date.parse(date))&&offset(date,0)===date;
const count=(n,word)=>n+' '+word+(n===1?'':'s');
const figures=c=>c.label==='less than 1/10 ice'?'<10%':
  (c.low===c.high?c.low*10:c.low*10+'–'+c.high*10)+'%';

// A change of category can still leave the ranges overlapping. Call a
// direction only when the full second interval is beyond the first.
export function comparePoint(prior,current,chartClass){
  const from=concentration(prior),to=concentration(current);
  if(from.rank===null||to.rank===null||to.label!==chartClass)return null;
  let trend='overlap';
  if(from.low===to.low&&from.high===to.high)trend='same';
  else if(to.low>from.high)trend='higher';
  else if(to.high<from.low)trend='lower';
  return {from:figures(from),to:figures(to),trend};
}
function tally(points){
  const counts={higher:0,lower:0,same:0,overlap:0,missing:0};
  for(const p of points)counts[p?.trend||'missing']++;
  return counts;
}
const summary=c=>Object.entries(c).filter(([,n])=>n).map(([key,n])=>
  n+' '+({same:'unchanged',higher:'higher',lower:'lower',overlap:'overlapping',missing:'unknown'})[key]).join(' · ');

export function dailyChange(id,view,packet,now=Date.now()){
  const water=WATERS[id];
  if(!water||!view)return null;
  const today=day(now),month=+today.slice(5,7);
  if(month>=4&&month<=10)return null;
  if(!water.lake){
    const [a,b]=view.week.slice(-2);
    if(!a?.state||!b?.state||a.date!==offset(today,-2)||b.date!==offset(today,-1))
      return missing('Two complete days of station temperatures are needed. Local ice cover is unknown.');
    return {kind:'air',dates:short(a.date)+' → '+short(b.date),a,b,station:water.climateName||water.land};
  }
  if(packet===undefined)return missing('Checking consecutive U.S. National Ice Center charts…');
  const {checked,before,latest}=packet||{};
  const at=Date.parse(latest?.date+'T18:00:00Z');
  const seasonStart=String(+today.slice(0,4)-(month<=3?1:0))+'-11-01';
  if(!Number.isSafeInteger(checked)||checked>now+60000||now-checked>=2*hour||
    !validDate(latest?.date)||!validDate(before?.date)||at>Math.min(now,checked)||now-at>=48*hour||
    before.date!==offset(latest.date,-1)||before.date<seasonStart)
    return missing('Two consecutive, recent ice charts are needed. Change is unknown.');
  const a=before.waters?.[id],b=latest.waters?.[id],chart=view.chart;
  const total=Object.values(water.sectors).flat().length;
  if(!view.summary||chart?.slug!==id||chart.sampleSet!==water.sampleSet||!Number.isFinite(Date.parse(chart.validAt))||
     day(Date.parse(chart.validAt))!==latest.date||Date.parse(chart.validAt)>now||
     !Array.isArray(chart.pointClasses)||chart.pointClasses.length!==total||
     (chart.pointCodes!==undefined&&(!Array.isArray(chart.pointCodes)||chart.pointCodes.length!==total))||
     ![a,b].every(r=>r?.sampleSet===water.sampleSet&&Array.isArray(r.codes)&&r.codes.length===total&&
      r.codes.every(c=>c===null||typeof c==='string'&&/^\d\d$/.test(c))))
    return missing('The daily files and local chart don’t line up yet. Change is unknown.');
  const points=b.codes.map((code,i)=>chart.pointCodes&&chart.pointCodes[i]!==code?
    null:comparePoint(a.codes[i],code,chart.pointClasses[i]));
  const counts=tally(points),used=total-counts.missing;
  if(!used)return missing('No point has a verified reading on both charts. Change is unknown.');
  let first=0;
  const sectors=Object.entries(water.sectors).map(([name,coords])=>{
    const cells=points.slice(first,first+coords.length);
    first+=coords.length;
    return {name,start:first-cells.length,cells,summary:summary(tally(cells))};
  });
  const {higher,lower,same}=counts;
  const changes=[higher&&count(higher,'point')+' higher',lower&&count(lower,'point')+' lower'].filter(Boolean);
  const clear=points.every(p=>!p||p.from==='0%'&&p.to==='0%');
  const title=clear?'Neither chart showed ice at the '+count(used,'offshore spot')+' we compared.':
    changes.length?'Ice cover · '+changes.join(', '):
    same===used?'Same chart reading at '+count(used,'point'):'Ranges overlap. Direction is unclear.';
  const compact=changes.length?[higher&&higher+' higher',lower&&lower+' lower'].filter(Boolean).join(' · '):
    same===used?count(same,'reading')+' unchanged':'Ranges overlap';
  return {kind:'ice',from:short(before.date),to:short(latest.date),total,used,sectors,points,counts,title,compact};
}

export function sampleChange(change,index){
  if(change?.kind!=='ice')return '';
  const p=change.points[index];
  return p?'Closest chart point · '+change.from+' '+p.from+' → '+change.to+' '+p.to+
    (p.trend==='overlap'?' (ranges overlap)':''):'No comparable pair at the closest chart point.';
}
