/* Paddle float planner, piece three of the paddling engine (2026-12-13).
 * For a put-in: every take-out downstream on the same river, river miles, dams, weirs and
 * waterfalls in between, float time as a range, and the latest start that finishes by sunset.
 * Uses the weekly floats.json from the paddle-sites-data branch and, when given, the river read
 * from paddle-river-read.js. Runs in the browser; no Vercel function.
 * Pace: 2 to 3 mph. The National Park Service's published Ozark float times average about
 * 2.3 mph, and it notes that higher water increases speed and danger; no fixed adjustment
 * is applied for flow, the range just says which end to expect. Not a boating-safety rating. */
(function (root) {
  'use strict';
  const FLOATS_URL = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/paddle-sites-data/paddle-sites/floats.json';
  const KM_PER_MILE = 1.609344;
  const PACE = { fast: 3, slow: 2 };
  const RAD = Math.PI / 180;

  // Sunset by the standard sunrise equation (solar disc top at -0.833°). Good to a minute or two.
  function solarTime(lat, lon, date = new Date(), rising = false) {
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    const noonUtc = Date.parse(ymd + 'T17:00:00Z'); // about local solar noon in Michigan
    const jd = noonUtc / 86400000 + 2440587.5;
    const n = Math.floor(jd - 2451545.0 + 0.0008);
    const jStar = n - lon / 360;
    const M = ((357.5291 + 0.98560028 * jStar) % 360 + 360) % 360;
    const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
    const L = (M + C + 180 + 102.9372) % 360;
    const jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD);
    const dec = Math.asin(Math.sin(L * RAD) * Math.sin(23.4397 * RAD));
    const cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) / (Math.cos(lat * RAD) * Math.cos(dec));
    if (cosW < -1 || cosW > 1) return null;
    const jSet = jTransit + (rising ? -1 : 1) * Math.acos(cosW) / RAD / 360;
    return new Date((jSet - 2440587.5) * 86400000);
  }

  const sunset=(lat,lon,date)=>solarTime(lat,lon,date,false);
  const sunrise=(lat,lon,date)=>solarTime(lat,lon,date,true);
  const ZONE='America/Detroit';
  const DAY=86400000, HOUR=3600000;
  const dateKey=(d)=>new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
  function nextSaturday(now=new Date()) {
    const d=new Date(dateKey(now)+'T12:00:00Z');
    d.setUTCDate(d.getUTCDate()+((6-d.getUTCDay()+7)%7||7));
    return d.toISOString().slice(0,10);
  }
  // Resolve wall time by round-trip, not a fixed UTC offset. For the fall overlap
  // select the earlier occurrence explicitly; spring-gap times are rejected.
  function easternTime(date,time) {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
    const base=Date.parse(date+'T'+time+':00Z');
    if(!Number.isFinite(base))return null;
    const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    for(const offset of [4,5]) {
      const d=new Date(base+offset*HOUR), parts=Object.fromEntries(fmt.formatToParts(d).map(x=>[x.type,x.value]));
      if(parts.year+'-'+parts.month+'-'+parts.day===date&&parts.hour+':'+parts.minute===time)return d;
    }
    return null;
  }
  function datePlan(from,to,miles,date,time) {
    const start=easternTime(date,time);
    if(!start||!Number.isFinite(miles)||miles<=0||![from?.lat,from?.lon,to?.lat,to?.lon].every(Number.isFinite))return null;
    const daylightStart=sunrise(from.lat,from.lon,start),daylightEnd=sunset(to.lat,to.lon,start);
    if(!daylightStart||!daylightEnd)return null;
    const finish=new Date(+start+miles/PACE.slow*HOUR);
    const fastFinish=new Date(+start+miles/PACE.fast*HOUR);
    const remainingMinutes=Math.floor((+daylightEnd-+finish)/60000);
    const state=+start<+daylightStart?'before-sunrise':remainingMinutes<0?'after-sunset':remainingMinutes<60?'little-margin':'fits';
    return {start,finish,fastFinish,daylightStart,daylightEnd,remainingMinutes,state};
  }
  function forecastUrl(url) {return typeof url==='string'&&/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d+,\d+\/forecast\/hourly$/.test(url);}
  function parseWind(value) {
    if(typeof value!=='string'||!/^\d+(?:\s+to\s+\d+)?\s+mph$/i.test(value.trim()))return null;
    return Math.max(...value.match(/\d+/g).map(Number));
  }
  function weatherWindow(payload,plan,now=Date.now()) {
    if(!plan)return {state:'unavailable'};
    if(+plan.start<now-60000)return {state:'past'};
    if(+plan.finish>now+7*DAY)return {state:'beyond'};
    const props=payload?.properties,updated=Date.parse(props?.updateTime||props?.generatedAt||'');
    if(!Number.isFinite(updated)||updated>now+300000||now-updated>18*HOUR||!Array.isArray(props?.periods))return {state:'unavailable'};
    const rows=props.periods.map(p=>({p,a:Date.parse(p.startTime),b:Date.parse(p.endTime)})).filter(x=>x.b>+plan.start&&x.a<+plan.finish&&x.b>x.a).sort((a,b)=>a.a-b.a);
    let cursor=+plan.start;
    for(const r of rows){if(r.a>cursor+1000)return {state:'incomplete'};cursor=Math.max(cursor,r.b);}
    if(!rows.length||cursor<+plan.finish)return {state:'incomplete'};
    const temp=rows.map(({p})=>p.temperatureUnit==='F'&&Number.isFinite(p.temperature)?p.temperature:null);
    const wind=rows.map(({p})=>parseWind(p.windSpeed));
    const rain=rows.map(({p})=>{const v=p.probabilityOfPrecipitation?.value;return Number.isFinite(v)&&v>=0&&v<=100?v:null;});
    const directions=[...new Set(rows.map(({p})=>p.windDirection).filter(x=>typeof x==='string'&&/^[NSEW]{1,3}$/.test(x)))];
    const phrases=[...new Set(rows.map(({p})=>p.shortForecast).filter(x=>typeof x==='string').map(x=>x.slice(0,90)))];
    const complete=[temp,wind,rain].every(v=>v.every(Number.isFinite));
    const known=v=>v.filter(Number.isFinite);
    return {state:complete?'complete':'partial',updated,tempMin:known(temp).length?Math.min(...known(temp)):null,tempMax:known(temp).length?Math.max(...known(temp)):null,windMax:known(wind).length?Math.max(...known(wind)):null,popMax:known(rain).length?Math.max(...known(rain)):null,directions,phrases,adverse:phrases.some(x=>/thunder|freezing|ice|snow|sleet/i.test(x))};
  }
  function compareWeather(a,b) {
    // Only fully covered paired forecasts qualify for a numerical comparison.
    if(a?.state!=='complete'||b?.state!=='complete')return {state:'incomplete',start:a?.state||'unavailable',end:b?.state||'unavailable'};
    return {state:'complete',tempMin:Math.min(a.tempMin,b.tempMin),tempMax:Math.max(a.tempMax,b.tempMax),windMax:Math.max(a.windMax,b.windMax),popMax:Math.max(a.popMax,b.popMax),adverse:a.adverse||b.adverse,updated:Math.min(a.updated,b.updated),directions:[...new Set([...a.directions,...b.directions])],phrases:[...new Set([...a.phrases,...b.phrases])]};
  }

  const HAZARD = {
    dam: 'Dam: take out above it and carry around, or end the trip there.',
    weir: 'Weir: low-head drops can trap a boat; take out above it.',
    waterfall: 'Waterfall: take out above it.',
  };

  function flowNote(read) {
    const k = read?.band?.key;
    if (k === 'very-high') return 'Unusually high for the date: expect the fast end, and more danger from downed trees and dams.';
    if (k === 'high') return 'Above the typical range: expect the faster end of the time range.';
    if (k === 'low' || k === 'very-low') return 'Below the typical range: expect the slower end, with shallow riffles.';
    if (k === 'typical') return 'Within the typical range for the date.';
    if (k === 'ice') return 'Ice is affecting the gauge; check the river before you go.';
    return 'No current flow comparison for this river.';
  }

  const round1 = (x) => Math.round(x * 10) / 10;

  // put-in: a site from sites.json; entry: floats[putIn.id]; sitesById: id -> site.
  function planFloats({ putIn, entry, sitesById = {}, read = null, now = new Date() }) {
    if (!putIn || !entry || !Array.isArray(entry.legs)) return { river: null, legs: [], sunset: null, flowNote: flowNote(read) };
    const set = sunset(putIn.lat, putIn.lon, now);
    const legs = entry.legs.map((leg) => {
      const miles = round1(leg.km / KM_PER_MILE);
      const hours = { fast: round1(miles / PACE.fast), slow: round1(miles / PACE.slow) };
      const latestStart = set ? new Date(set.getTime() - hours.slow * 3600000) : null;
      const to = sitesById[leg.to] ?? { id: leg.to };
      return {
        to: leg.to,
        name: to.name ?? null,
        kind: to.kind ?? null,
        publicAccess: to.publicAccess ?? 'unknown',
        miles,
        hours,
        latestStart,
        fitsDaylight: latestStart ? latestStart.getTime() > now.getTime() : null,
        hazards: (leg.hazards ?? []).map((h) => ({ kind: h.kind, name: h.name ?? null, miles: round1(h.km / KM_PER_MILE), advice: HAZARD[h.kind] ?? 'Hazard: take out above it.' })),
      };
    });
    return { river: entry.river ?? null, computedAt: entry.computedAt ?? null, sunset: set, legs, flowNote: flowNote(read), pace: '2 to 3 mph', disclaimer: 'River miles follow OpenStreetMap river lines; times are a 2 to 3 mph range, not a promise. Downed trees, private land and portage trails are not mapped here. Not a boating-safety rating.' };
  }

  function geometryBucket(id) { let n=0; for (const c of String(id)) n=(Math.imul(n,31)+c.charCodeAt(0))>>>0; return String(n%32).padStart(2,'0'); }
  function distanceKm(a,b) {
    const dLat=(b[0]-a[0])*RAD, dLon=(b[1]-a[1])*RAD;
    const h=Math.sin(dLat/2)**2 + Math.cos(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.sin(dLon/2)**2;
    return 12742*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  }
  // Never draw a trace with stale route identity, invalid coordinates, disconnected
  // endpoints or inconsistent distance. The caller keeps the two endpoint markers.
  function selectedGeometry(payload, putIn, takeOut, entry, leg) {
    if (payload?.schema !== 'paddle-float-geometry/v1' || payload.source !== 'OpenStreetMap' || !putIn || !takeOut || !entry?.computedAt || !leg || leg.to !== takeOut.id) return null;
    const route=payload.routes?.[putIn.id], end=route?.ends?.[takeOut.id];
    if (!route || route.computedAt !== entry.computedAt || !end || end.km !== leg.km || !Number.isFinite(leg.km) || leg.km <= 0 || !Array.isArray(route.points) || route.points.length > 20000 || !Number.isInteger(end.end) || end.end < 1 || end.end >= route.points.length) return null;
    const points=route.points.slice(0,end.end+1);
    if (!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=40&&p[0]<=49&&p[1]>=-91&&p[1]<=-81)) return null;
    if (![putIn.lat,putIn.lon,takeOut.lat,takeOut.lon].every(Number.isFinite)) return null;
    if (distanceKm(points[0],[putIn.lat,putIn.lon])>0.16 || distanceKm(points[points.length-1],[takeOut.lat,takeOut.lon])>0.16) return null;
    let total=0; for(let i=1;i<points.length;i++) total+=distanceKm(points[i-1],points[i]);
    if (Math.abs(total-leg.km)>Math.max(.15,leg.km*.025)) return null;
    return points;
  }
  // Broad discovery areas, not county or agency boundaries. Use the put-in, not
  // river name or gauge location. The Straits transition is deliberately unassigned.
  const REGIONS = Object.freeze([
    ['up-west','Western Upper Peninsula'],['up-central','Central Upper Peninsula'],['up-east','Eastern Upper Peninsula'],
    ['north-west','Northwest Lower Peninsula'],['north-east','Northeast Lower Peninsula'],
    ['central-west','West-central Michigan'],['central-east','East-central Michigan / Thumb'],
    ['south-west','Southwest Michigan'],['south-east','South-central / Southeast Michigan']
  ].map(([id,label])=>Object.freeze({id,label})));
  function regionFor(site) {
    const lat=site?.lat, lon=site?.lon;
    if (!Number.isFinite(lat)||!Number.isFinite(lon)||lat<41.69||lat>48.31||lon< -90.42||lon> -82.12) return null;
    // UP extends south to Menominee, well west of the Lower Peninsula. Around
    // the Straits the latitude bands leave an uncertainty gap, not a guessed peninsula.
    if (lat>=45.9 || (lon< -86.85 && lat>=45.0)) return lon< -88.15?'up-west':lon< -85.75?'up-central':'up-east';
    if (lat>=45.75) return null;
    if (lat>=44.15) return lon< -84.85?'north-west':'north-east';
    if (lat>=42.95) return lon< -84.85?'central-west':'central-east';
    return lon< -85.0?'south-west':'south-east';
  }
  function regionLabel(id) { return REGIONS.find(r=>r.id===id)?.label || 'Region not assigned'; }
  const ACCESS_SOURCES=Object.freeze({
    dnr:'https://www.michigan.gov/dnr/things-to-do/boating',
    passport:'https://www.michigan.gov/dnr/buy-and-apply/rec-pp',
    closures:'https://www.michigan.gov/dnr/about/newsroom/closures',
    pine:'https://www.recreation.gov/permits/249990',
    pm:'https://www.recreation.gov/permits/249987',
    whitePine:'https://www.michigan.gov/recsearch/sfcampgroundsn-z/whitepine',
    keystone:'https://www.michigan.gov/recsearch/sfcampgroundsa-m/keystonelanding',
    parmalee:'https://www.michigan.gov/recsearch/sfcampgroundsn-z/parmaleebridge'
  });
  // Small, explicitly sourced exceptions matched by stable ID, river and coordinates.
  // Never infer road access from a canoe access tag or an adjacent parking lot.
  const SITE_NOTES=Object.freeze({
    'osm:node:2925524521':{lat:44.65614,lon:-84.47578,road:false,text:'White Pine Canoe Camp is reachable by canoe only. There is no vehicle access.',url:ACCESS_SOURCES.whitePine},
    'dnr:07d31072-1ec3-48b8-887e-ab2836e6e2ac':{lat:44.66572,lon:-84.62174,text:'Keystone Landing is a state forest campground with carry-in access. Do not use occupied campsites as shuttle parking.',url:ACCESS_SOURCES.keystone},
    'dnr:2dde3ae3-d01a-466b-afb0-4b93b13013c2':{lat:44.67545,lon:-84.29319,text:'DNR describes carry-in access about 100 yards from the parking area, down stairs.',url:ACCESS_SOURCES.parmalee}
  });
  function endpointLogistics(site) {
    const d=site?.details||{}, dnr=site?.sources?.includes('dnr')===true;
    const n=v=>Number.isInteger(v)&&v>=0?v:null;
    const car=dnr?n(d.carParking):null, trailer=dnr?n(d.trailerParking):null;
    const note=site&&Object.hasOwn(SITE_NOTES,site.id)?SITE_NOTES[site.id]:null;
    const matched=note&&site.water?.name==='Au Sable River'&&Number.isFinite(site.lat)&&Number.isFinite(site.lon)&&distanceKm([site.lat,site.lon],[note.lat,note.lon])<=.15?note:null;
    const road=matched?.road===false?'no-vehicle':car>0?'car-reported':trailer>0?'trailer-reported':car===0&&trailer===0?'none-reported':'unknown';
    const access=site?.publicAccess==='yes'?'Listed public':site?.publicAccess==='customers'?'Customers only; arrange permission':'Public access unconfirmed';
    const passport=dnr?(/^yes$/i.test(d.recreationPassport||'')?'Required for vehicle entry':/^no$/i.test(d.recreationPassport||'')?'DNR field says no; confirm posted rules':'Not stated; check DNR rules'):null;
    const tags=[];
    if(!dnr) for(const [key,label] of [['access','Access tag'],['fee','Fee tag'],['surface','Surface'],['wheelchair','Wheelchair tag'],['openingHours','Opening hours'],['accessConditional','Conditional access'],['motorVehicle','Motor vehicle tag at launch'],['vehicle','Vehicle tag at launch'],['seasonal','Seasonal tag']]){
      if(typeof d[key]==='string'&&d[key].trim()) tags.push(label+': '+d[key].slice(0,250));
    }
    const launch=site?.kind==='ramp'?'Boat ramp'+(site.carryDown?' with carry-down access listed':''):site?.kind==='carry-down'?'Carry-down launch':site?.kind==='take-out'?'Mapped take-out only':site?.kind==='put-in'?'Mapped put-in only':'Mapped paddle access';
    return {road,car,trailer,access,passport,launch,source:dnr?'Michigan DNR':'OpenStreetMap',toilets:dnr?n(d.toilets):null,tags,note:matched?{text:matched.text,url:matched.url}:null};
  }
  function riverRestrictions(from,to) {
    const water=String(from?.water?.name||'').toLowerCase().replace(/[^a-z]/g,'');
    const west=[from,to].some(s=>s&&s.lat>=43.6&&s.lat<=44.7&&s.lon>=-86.5&&s.lon<=-85.2);
    if(water==='pineriver'&&west) return [{text:'Check whether your float includes Elm Flats to Low Bridge. A seasonal federal watercraft permit is required on that section; some landings charge a separate vehicle fee.',url:ACCESS_SOURCES.pine,label:'Pine River permit and season'}];
    if(water==='peremarquetteriver') return [{text:'Check the designated federal permit sections and seasonal boating hours. A separate vehicle fee applies at many landings.',url:ACCESS_SOURCES.pm,label:'Pere Marquette permit and season'}];
    return [];
  }
  function tripLogistics(from,to) {
    const start=endpointLogistics(from),end=endpointLogistics(to);
    const bothCars=start.road==='car-reported'&&end.road==='car-reported';
    const blocked=start.road==='no-vehicle'||end.road==='no-vehicle';
    return {start,end,bothCars,blocked,restrictions:riverRestrictions(from,to),status:blocked?'Water access only at one end — not a two-car shuttle':bothCars?'Car parking reported at both ends — check availability and rules':'Vehicle access or car parking needs confirmation'};
  }
  function discoverFloats({floats={},sitesById={},hours=4,publicOnly=true,parkingOnly=false,region='',river='' }={}) {
    if (![2,4,6,8].includes(hours) || (region&&!REGIONS.some(r=>r.id===region))) return [];
    const matches=[];
    for (const [id,entry] of Object.entries(floats)) {
      const from=sitesById[id];
      if (!from || from.putIn===false || from.kind==='take-out' || !Array.isArray(entry?.legs)) continue;
      const name=from.water?.name||entry.river, area=regionFor(from);
      if (!name || (river&&river!==name) || (region&&region!==area)) continue;
      for (const leg of entry.legs) {
        const to=sitesById[leg.to], miles=leg.km/KM_PER_MILE;
        if (!to || to.takeOut===false || to.kind==='put-in' || !Number.isFinite(miles)||miles<=0||miles/PACE.slow>hours) continue;
        if (publicOnly&&(from.publicAccess!=='yes'||to.publicAccess!=='yes')) continue;
        const logistics=tripLogistics(from,to);
        if(parkingOnly&&!logistics.bothCars) continue;
        matches.push({from,to,river:name,region:area,toRegion:regionFor(to),miles,hazards:Array.isArray(leg.hazards)?leg.hazards.length:null,logistics});
      }
    }
    matches.sort((a,b)=>b.miles-a.miles||a.river.localeCompare(b.river)||String(a.from.id).localeCompare(String(b.from.id))||String(a.to.id).localeCompare(String(b.to.id)));
    if (river) return matches;
    const first=[],later=[],seen=new Set();
    for (const item of matches) { if(seen.has(item.river)) later.push(item); else {seen.add(item.river);first.push(item);} }
    return first.concat(later);
  }
  const api = { FLOATS_URL, PACE, sunset, planFloats, flowNote, geometryBucket, selectedGeometry, REGIONS, regionFor, regionLabel, discoverFloats, endpointLogistics, tripLogistics, ACCESS_SOURCES, sunrise, dateKey, nextSaturday, easternTime, datePlan, forecastUrl, weatherWindow, compareWeather };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PaddleFloatPlanner = api;
})(typeof window !== 'undefined' ? window : globalThis);
