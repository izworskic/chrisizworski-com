'use strict';
// Only the daily conditions table can supply hours. None of the weekly
// hours, blog previews, resort-wide flags or other clocks are substitutes.
const {fitWindows}=require('@izworskic/national-outdoor-core/windows/v1');
const {localDate,riseSet}=require('../../public/assets/daylight-core');
const {localInstant}=require('../../public/assets/ferry-planning-core');
const hill=require('./resorts').RESORTS.find(r=>r.slug==='nubs-nob');
const zone='America/Detroit', minute=60000;

function namedHours(html,date,parsed,{clean,reportDate}){
  const table=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  const fields=/<div class="conditions-cell cell-0">([^<]+)<\/div>\s*<div class="conditions-cell cell-1">([\s\S]*?)<\/div>/gi;
  const cells=new Map();
  for(const [,key,value] of table.matchAll(fields)){
    const name=key.trim().toLowerCase();
    if(['green lift','purple lift'].includes(name)){
      if(cells.has(name)||!/^\s*<i class="(?:fas fa-check )?open-icon"><\/i>\s*$/.test(value))return null;
      cells.set(name,'open');
      continue;
    }
    if(/(?:lift|rope tow)$/.test(name)&&/\bopen-icon\b/.test(value))return null;
    if(!['date:','lifts open:','number of runs open:','night skiing:','comments:'].includes(name))continue;
    if(cells.has(name))return null;
    cells.set(name,clean(value));
  }
  const stamp=cells.get('date:');
  if(cells.size!==7||cells.get('lifts open:')!=='2'||parsed.lifts?.open!==2||
     !parsed.trails?.open||cells.get('number of runs open:')!==String(parsed.trails.open)||
     !/^\d{1,2}\/\d{1,2}\/(?:\d{2}|\d{4})$/.test(stamp)||reportDate('Date: '+stamp,hill.slug)!==date||
     cells.get('night skiing:')!=='Delayed Opening')return null;

  // Strip at most one reviewed introduction. Never search past an
  // arbitrary prefix, which could announce a hold or refer to another day.
  const comments=cells.get('comments:').replace(/^(?:More terrain is open today|We are open for skiing and riding)!\s*/i,'');
  const m=comments.match(/^The Green and Purple Chairlifts will run from (\d{1,2})(?::([0-5]\d))? a\.m\. to (\d{1,2})(?::([0-5]\d))? p\.m\.(?=\s|$)/i);
  if(!m||+m[1]<1||+m[1]>11||+m[3]<1||+m[3]>11)return null;
  // Standalone events can have their own clock. Withhold on a second
  // schedule, a correction or an operating exception in the same report.
  const rest=comments.slice(m[0].length);
  if(/\b(?:clos\w*|hold\w*|delay\w*|suspend\w*|cancel\w*|lift\w*|chair\w*|except today|update\w*|instead|until|shut\w*|wind\w*|pause\w*|change\w*|green|purple|hours?|stop\w*|early|late|down|tomorrow|weather|mechanical|interrupt\w*|standby|pending|no longer|no skiing|not operating|not running|out of service|halt\w*|postpon\w*|breakdown|reopen\w*|except\s+for)\b/i.test(rest)||
     /\d(?:\s*[ap]\.?m\.?|:\d\d)\s*(?:-|to\b|through\b|–)|\d\s*(?:-|to\b|through\b|–)\s*\d{1,2}(?:\s*[ap]\.?m|:\d\d)/i.test(rest))return null;
  const at=(hh,mm)=>localInstant(date,String(hh).padStart(2,'0')+':'+(mm||'00'),zone);
  const startMs=at(+m[1],m[2]),endMs=at(+m[3]+12,m[4]);
  if(at(23)-at(0)!==23*60*minute||![startMs,endMs].every(Number.isSafeInteger)||
     endMs-startMs!==((+m[3]+12-m[1])*60+Number(m[4]||0)-Number(m[2]||0))*minute)return null;
  return {startMs,endMs};
}

// This projection carries only public bounds. Visitor times stay in the tab.
function liftWindow(html,parsed,checkedMs,helpers){
  const date=localDate(checkedMs,zone);
  const expiresMs=checkedMs+60*minute;
  const base={version:1,date,checkedMs,expiresMs};
  const unknown={...base,status:'unknown'};
  if(parsed.reportUpdatedAt!==date||!['OPEN_PER_OPERATOR','CLOSED_PER_OPERATOR'].includes(parsed.status))return unknown;
  if(parsed.status==='CLOSED_PER_OPERATOR')return {...base,status:'zero'};
  const hours=namedHours(html,date,parsed,helpers);
  if(!hours)return unknown;
  const {rise,set}=riseSet(date,hill.lat,hill.lon,zone);
  const light={startMs:Math.ceil(rise),endMs:Math.floor(set)};
  const subject=hill.slug+':green-purple:'+date;
  const result=fitWindows({subject,nowMs:checkedMs,durationMs:1,required:['lifts','daylight'],sources:[
    {id:'lifts',subject,kind:'report',checkedMs,expiresMs,state:'ranges',ranges:[hours]},
    {id:'daylight',subject,kind:'constraint',state:'ranges',ranges:[light]}
  ]});
  if(result.reason==='elapsed')return {...base,status:'elapsed',hours,endMs:Math.min(hours.endMs,light.endMs)};
  if(result.status!=='fits')return unknown;
  const {startMs,endMs,ends}=result.windows[0];
  return {...base,status:'published',hours,startMs,endMs,limit:ends.includes('daylight')?'daylight':'lifts'};
}
module.exports={namedHours,liftWindow};
