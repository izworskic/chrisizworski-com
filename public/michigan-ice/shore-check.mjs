// An access site, a sampled chart class and an on-site observation are
// three different things. Never replace a missing point with a farther one.
import {miles,day} from '../assets/winter-trip-core.mjs';
import {WATERS} from './waters.mjs';
import {SHORES} from './shore-sites.mjs';

export const sitesFor=slug=>Object.hasOwn(SHORES,slug)?SHORES[slug]:[];
export const siteFor=(slug,id)=>sitesFor(slug).find(site=>site.id===id);

export function closestSample(slug,id,view){
  const site=siteFor(slug,id),bay=WATERS[slug];
  if(!site||!bay?.lake)return null;
  // A bayReadings view has already been checked for freshness and coherence.
  // Require the exact signed grid too, even when switching between two bays.
  const c=view?.chart;
  const matched=view?.summary&&c?.slug===slug&&c.sampleSet===bay.sampleSet;
  let index=0,closest=null;
  for(const [sector,points] of Object.entries(bay.sectors)){
    for(const [lon,lat] of points){
      const distance=miles(site,{lat,lon});
      if(!closest||distance<closest.distance){
        closest={distance,sector,index,cover:matched?c.pointClasses[index]:null,at:matched?c.validAt:null};
      }
      index++;
    }
  }
  return closest;
}

// Dates without a time compare by Eastern calendar day only. Try both
// possible UTC offsets and round-trip to reject skipped / repeated hours.
const localTime=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Detroit',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
export function reportMoment(date,time,now=Date.now()){
  if(!date||!time)return null;
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!/^\d\d:\d\d$/.test(time))return {error:'Check the report time.'};
  const possible=['-04:00','-05:00'].map(z=>Date.parse(date+'T'+time+z))
    .filter(t=>Number.isFinite(t)&&day(t)===date&&localTime.format(t)===time);
  if(possible.length!==1)return {error:'The clock changes on this date. Clear the time to compare by day.'};
  if(possible[0]>now)return {error:'That time is still ahead in Michigan. Check the report time.'};
  return {at:possible[0]};
}
export function compareMinute(timestamp,report){
  if(!Number.isFinite(report?.at)||!Number.isFinite(timestamp))return null;
  const delta=Math.floor(timestamp/60000)-Math.floor(report.at/60000);
  return delta>0?'later':delta<0?'earlier':'same';
}

// The only visitor-facing statements a reviewed, first-party notice may
// produce. No free text, thickness estimates or positive access verdicts.
const findings={
  water:'Open water reported at the shoreline',
  crack:'A crack was reported near shore',
  pile:'Ice piled up at the shore',
  blocked:'Access was reported blocked'
};
const utc=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t)&&
  Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t.slice(0,-1)+'.000Z';
export function validNote(n){
  const site=siteFor(n?.slug,n?.id);
  if(!site||!Object.hasOwn(findings,n.type)||typeof n.type!=='string'||
     !utc(n.observed)||!utc(n.checked)||n.observed>n.checked||typeof n.source!=='string')return false;
  if(Object.keys(n).sort().join()!=='checked,id,observed,slug,source,type')return false;
  try{
    const u=new URL(n.source);
    const manager=site.source&&site.id!=='A-04-009'&&u.origin===new URL(site.source).origin;
    const dnr=u.origin==='https://www.michigan.gov'&&u.pathname.startsWith('/dnr/');
    return Boolean((dnr||manager)&&u.protocol==='https:'&&!u.username&&!u.password&&
      u.pathname.length>1&&!u.search&&!u.hash&&u.href===n.source);
  }catch{return false}
}
export function currentNote(notes,slug,id,now=Date.now()){
  if(!Array.isArray(notes))return null;
  const rows=notes.filter(n=>n?.slug===slug&&n?.id===id);
  if(rows.length!==1||!validNote(rows[0]))return null;
  const n=rows[0];
  if(!(Date.parse(n.checked)<=now&&now-Date.parse(n.observed)<12*3600000))return null;
  return {...n,finding:findings[n.type]};
}
