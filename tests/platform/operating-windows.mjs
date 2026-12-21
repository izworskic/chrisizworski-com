// Offline comparisons only. A schedule is not proof of admission, trail
// access, last chair, night operations or a safe route.
import { fitWindows } from '@izworskic/national-outdoor-core/windows/v1';
import { instant } from '@izworskic/national-outdoor-core/observations/v1';
import solar from '../../public/assets/daylight-core.js';
import ferry from '../../public/assets/ferry-planning-core.js';
import { projectPukaskwaFeed, MONITOR_TTL_MS } from '../../lib/pukaskwa/public-status.mjs';
import { SOURCES as parkSources } from '../../lib/pukaskwa/trail-registry.mjs';
import { suitableOutings } from '../../public/assets/pukaskwa-choice.mjs';
import ski from '../../lib/michigan-ski/official-reports.js';
import hills from '../../lib/michigan-ski/resorts.js';

const minute = 60000;
const clock = ms => Number.isSafeInteger(ms) && ms>0 && ms<4102444800000;
const minutes = n => Number.isInteger(n) && n>=0 && n<1440;
const unknown = reason => ({status:'unknown',reason,windows:[]});
const interval = (startMs,endMs) => ({startMs,endMs});
const constraint = (id,subject,ranges) => ({id,subject,ranges,state:'ranges',kind:'constraint'});
const park = {lat:48.591016,lon:-86.290157,zone:'America/Toronto'}; // mapped day-use lot
const parking = 'Hattie Cove Parking Lot';

// Return travel ends at the visitor's deadline. Only attach a daylight
// margin to travel that must itself finish before dark.
function limits(req,place) {
  if (!req || !clock(req.nowMs) || !clock(req.arrivalMs) || !clock(req.returnByMs) ||
      req.arrivalMs>=req.returnByMs || !minutes(req.returnMinutes)) return null;
  const {zone,lat,lon}=place;
  const date=solar.localDate(req.nowMs,zone);
  if (solar.localDate(req.arrivalMs,zone)!==date || solar.localDate(req.returnByMs-1,zone)!==date) return null;
  const {rise,set}=solar.riseSet(date,lat,lon,zone);
  if (![rise,set].every(Number.isFinite) || rise>=set) return null;
  return {date,light:interval(Math.ceil(rise),Math.floor(set)),trip:interval(req.arrivalMs,req.returnByMs)};
}

function recentRow(row,date) {
  const day=row?.issuedOn;
  if (typeof day!=='string' || !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day) return false;
  return row.status==='open' && day<=date && day>=solar.addDays(date,-7);
}

// The existing monitor does not publish road hours. An explicit simulated
// entry interval is required to demonstrate the decision in these tests.
// Neither kiosk hours nor a parking report can supply it.
export function pukaskwa(req,feed,entry) {
  const times=limits(req,park);
  const prefs=req?.preferences;
  if (!times || !minutes(prefs?.minutes) || !prefs.minutes ||
      !['easy','moderate','difficult'].includes(prefs.effort) ||
      !['coast','beach','forest','challenge'].includes(prefs.vibe)) return unknown('request');
  const {date,trip,light}=times;
  let published;
  try { published=projectPukaskwaFeed(feed,req.nowMs); }
  catch { return unknown('monitor'); }
  const choices=suitableOutings(published.dayHikes,prefs);
  const browse=choices.matches.map(t=>t.id);
  const hold=reason=>({...unknown(reason),browse});
  const lot=feed.snapshot.sourceRecords.find(r=>r.name===parking);
  const checked=instant(feed.lastSuccessAt);
  const retrieved=instant(feed.snapshot.retrievedAt);
  if (feed.snapshot.sourceUrl!==parkSources.conditions ||
      !clock(checked) || !clock(retrieved) || retrieved>checked || req.nowMs-retrieved>=MONITOR_TTL_MS ||
      !clock(instant(feed.checkedAt)) || instant(feed.checkedAt)>req.nowMs ||
      instant(feed.checkedAt)<checked || checked>req.nowMs) return hold('monitor');
  if (lot?.status==='closed') return {status:'closed',reason:'parking',windows:[],browse};
  if (!published.ok || req.nowMs-checked>=MONITOR_TTL_MS) return hold('monitor');
  if (!recentRow(lot,date)) return hold('parking');
  // The published May–October road season is weather dependent.
  // Outside it, withhold a drive-in suggestion without claiming closure.
  if (date.slice(5,7)<'05' || date.slice(5,7)>'10') return hold('season');
  if (entry?.scope!=='hattie-cove-road' || entry.date!==date ||
      entry.basis!=='simulation' || !clock(entry.checkedMs) ||
      entry.checkedMs>req.nowMs || req.nowMs-entry.checkedMs>=60*minute) return hold('entry');
  if (entry.state==='closed') return {status:'closed',reason:'entry',windows:[],browse};
  if (entry.state!=='ranges' || !Array.isArray(entry.ranges) || !entry.ranges.length ||
      !entry.ranges.every(r=>clock(r?.startMs) && clock(r.endMs) && r.endMs>r.startMs &&
        solar.localDate(r.startMs,park.zone)===date && solar.localDate(r.endMs-1,park.zone)===date)) return hold('entry');

  const picks=[];
  let incomplete=false;
  for (const trail of choices.matches) {
    if (trail.status!=='recently-reported-open') { incomplete=true; continue; }
    const subject='pukaskwa:'+trail.id+':'+date;
    const result=fitWindows({subject,nowMs:req.nowMs,
      durationMs:(trail.hikingMinutes+req.returnMinutes)*minute,
      required:['entry','access','daylight','trip','budget'],
      sources:[
        {subject,id:'entry',state:'ranges',kind:'report',checkedMs:entry.checkedMs,
          expiresMs:entry.checkedMs+60*minute,ranges:entry.ranges},
        {subject,id:'access',state:'ranges',kind:'report',checkedMs:retrieved,
          expiresMs:retrieved+MONITOR_TTL_MS,ranges:[trip]},
        constraint('daylight',subject,[light]),constraint('trip',subject,[trip]),
        constraint('budget',subject,[interval(trip.startMs,trip.startMs+prefs.minutes*minute)])
      ]});
    if (result.status==='unknown') return hold(result.reason);
    if (result.status==='fits') picks.push({id:trail.id,windows:result.windows});
  }
  if (picks.length) return {status:'fits',...picks[0],browse,alternatives:picks.slice(1)};
  return incomplete ? hold('trail') : {status:'no-fit',reason:'no_matching_hike',windows:[],browse};
}

// Intentionally narrow. Extract only the explicitly named pair in one
// same-day operator bulletin. A changed format must fail visibly in replay.
function namedHours(html,date,zone) {
  // Bind to the conditions table. Ignore unrelated clocks in the site
  // shell or event listings. Refuse duplicate or conflicting source fields.
  const cells=new Map();
  const fields=/<div class="conditions-cell cell-0">([^<]+)<\/div>\s*<div class="conditions-cell cell-1">([\s\S]*?)<\/div>/gi;
  for (const [,key,value] of html.matchAll(fields)) {
    const name=key.trim().toLowerCase();
    if (['green lift','purple lift'].includes(name)) {
      if (cells.has(name) || !/\bopen-icon\b/.test(value) || /\bclosed-icon\b/.test(value)) return null;
      cells.set(name,'open');
      continue;
    }
    if (!['date:','lifts open:','night skiing:','comments:'].includes(name)) continue;
    if (cells.has(name)) return null;
    cells.set(name,ski.clean(value));
  }
  if (cells.size!==6 || cells.get('lifts open:')!=='2' ||
      ski.reportDate('Date: '+cells.get('date:'),'nubs-nob')!==date ||
      cells.get('night skiing:')!=='Delayed Opening') return null;
  const comments=cells.get('comments:');
  const m=comments.match(/^(?:More terrain is open today!\s*)?The Green and Purple Chairlifts will run from (\d{1,2})(?::([0-5]\d))? a\.m\. to (\d{1,2})(?::([0-5]\d))? p\.m\.(?=\s|$)/i);
  if (!m || +m[1]<1 || +m[1]>11 || +m[3]<1 || +m[3]>11) return null;
  // The operator sometimes gives unrelated event times after the schedule.
  // Do not interpret them as lift hours. Withhold on further operating text.
  const rest=comments.slice(m[0].length);
  if (/\b(?:clos\w*|hold\w*|delay\w*|suspend\w*|cancel\w*|lift\w*|chair\w*|except today|update\w*|instead|until|shut\w*|wind\w*|pause\w*|change\w*|green|purple|hours?)\b/i.test(rest) ||
      /\d(?::\d\d)?\s*[ap]\.?m\.?\s*(?:-|to\b|through\b|–)/i.test(rest)) return null;
  const at=(hh,mm)=>ferry.localInstant(date,String(hh).padStart(2,'0')+':'+(mm||'00'),zone);
  const startMs=at(+m[1],m[2]), endMs=at(+m[3]+12,m[4]);
  if (ferry.localInstant(date,'23:00',zone)-ferry.localInstant(date,'00:00',zone)!==23*60*minute) return null;
  if (!clock(startMs) || !clock(endMs) || endMs<=startMs || endMs-startMs!==
      ((+m[3]+12-m[1])*60+Number(m[4]||0)-Number(m[2]||0))*minute) return null;
  return interval(startMs,endMs);
}

export function skiVisit(req,report) {
  const slug=req?.slug;
  if (!['nubs-nob','caberfae-peaks'].includes(slug) || report?.url!==ski.SOURCES[slug].url ||
      report.slug!==slug || typeof report.html!=='string' || !clock(report.checkedMs) ||
      !minutes(req.durationMinutes) || req.durationMinutes===0) return unknown('scope');
  const zone='America/Detroit';
  const hill=hills.RESORTS.find(r=>r.slug===slug && r.kind==='downhill');
  const times=hill && limits(req,{...hill,zone});
  if (!times || report.checkedMs>req.nowMs || req.nowMs-report.checkedMs>=60*minute ||
      solar.localDate(report.checkedMs,zone)!==times.date) return unknown('clock');
  const {date,trip,light}=times;
  const parsed=ski.classifyParsed(ski.parse(slug,report.html),req.nowMs);
  if (parsed.reportUpdatedAt!==date) return unknown('operator_date');
  if (parsed.status==='CLOSED_PER_OPERATOR') return {status:'closed',reason:'zero_lifts',windows:[]};
  if (slug!=='nubs-nob' || parsed.status!=='OPEN_PER_OPERATOR' || parsed.lifts?.open!==2 ||
      !parsed.trails?.open) return unknown('lift_evidence');
  const hours=namedHours(report.html,date,zone);
  if (!hours) return unknown('hours');
  const subject=slug+':green-purple:'+date;
  const endMs=trip.endMs-req.returnMinutes*minute;
  if (endMs<=trip.startMs) return {status:'no-fit',reason:'return',windows:[]};
  const result=fitWindows({subject,nowMs:req.nowMs,durationMs:req.durationMinutes*minute,
    required:['lifts','daylight','trip'],sources:[
      {id:'lifts',subject,kind:'report',checkedMs:report.checkedMs,expiresMs:report.checkedMs+60*minute,
        state:'ranges',ranges:[hours]},
      constraint('daylight',subject,[light]),constraint('trip',subject,[interval(trip.startMs,endMs)])
    ]});
  return {...result,scope:'Green and Purple chairlifts',publishedDate:date};
}
