// One local observing night. Never turn missing observations into a zero.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./moon-core.js'), require('./vendor/astronomy-engine-2.1.19.min.js'));
  } else if (root.MoonCore && root.Astronomy) root.MichiganNight = factory(root.MoonCore, root.Astronomy);
})(globalThis, function (moon, astro) {
  'use strict';
  const hour = 3600000, minute = 60000;
  // Fixed reference points mirror lib/aurora.js. No private device coordinates.
  const places = {
    keweenaw: ['Keweenaw Peninsula',47.47,-87.89,4],
    marquette: ['Marquette',46.55,-87.4,4],
    munising: ['Munising',46.41,-86.65,4],
    'sault-ste-marie': ['Sault Ste. Marie',46.5,-84.35,5],
    'mackinaw-city': ['Mackinaw City',45.78,-84.73,5],
    'traverse-city': ['Traverse City',44.76,-85.62,6],
    'bay-city': ['Bay City',43.59,-83.89,7],
    detroit: ['Detroit',42.33,-83.05,7]
  };
  const isPlace = id => Object.hasOwn(places,id);
  const within = (v, max) => Number.isFinite(v) && v>=0 && v<=max;
  const fresh = (stamp, now, max) => {
    const age = now - Date.parse(stamp);
    return age >= -minute && age <= max;
  };
  const clock = new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit'});
  const local = ms => clock.format(ms);
  function darkness(now, lat, lon) {
    const observer = new astro.Observer(lat,lon,0);
    function crossing(dir,ms) {
      return astro.SearchAltitude(astro.Body.Sun,observer,dir,new Date(ms),1.1,-18)?.date.getTime();
    }
    // Match SearchAltitude's geometric horizon even at the first minute
    // after dusk. Refraction would incorrectly jump ahead by a whole day.
    const instant = new Date(now);
    const sun = astro.Equator(astro.Body.Sun,instant,observer,true,true);
    const altitude = astro.Horizon(instant,observer,sun.ra,sun.dec).altitude;
    const start = altitude<=-18 ? now : crossing(-1,now);
    const end = start && crossing(1,start);
    if (!(end>start && end-start<18*hour)) return null;
    const span = {start:Math.ceil(start/minute)*minute,end:Math.floor(end/minute)*minute};
    if(span.end<=span.start)return darkness(end+minute,lat,lon);
    return span;
  }

  // 16 UTC is midday in Michigan year-round. Keep a future calendar
  // lookup entirely independent of the short-lived live observations.
  function evening(id,day) {
    if(!isPlace(id)||!/^20\d\d-\d\d-\d\d$/.test(day))return null;
    const noon=new Date(day+'T16:00Z');
    if(!Number.isFinite(+noon)||noon.toISOString().slice(0,10)!==day)return null;
    const [,lat,lon]=places[id];
    const observer=new astro.Observer(lat,lon,0);
    const sunset=astro.SearchRiseSet(astro.Body.Sun,observer,-1,noon,1)?.date.getTime();
    const span=darkness(+noon,lat,lon);
    return sunset && span ? {sunset,...span} : null;
  }

  // Compare at actual boundaries, including an in-progress Kp block and cloud
  // changes between its start and end. Never apply Kp to the following block.
  function plan(id,now,data,meteor,offset=0,point=null) {
    if (!isPlace(id)) return null;
    const [name,regionalLat,regionalLon,guide] = places[id];
    // A town can share its regional Kp threshold but must use its own weather and twilight.
    const lat=point ? point.latitude : regionalLat, lon=point ? point.longitude : regionalLon;
    if(!within(lat,90)||!within(-lon,180))return null;
    const threshold=point?.threshold??guide;
    if(!Number.isInteger(offset)||offset<0||offset>2)return null;
    let span = darkness(now,lat,lon);
    // Advance from dawn, not by a fixed UTC day. Feed age is always
    // evaluated at the actual request time, even on the third night.
    for(let i=0;span&&i<offset;i++)span=darkness(span.end+2*hour,lat,lon);
    const out = {id,name,lat,lon,threshold,span,rows:[]};
    if (!span) return out;
    if (!fresh(data?.fetched_at,now,20*minute)) data=null;
    const regions = data?.ovation?.regions;
    const r = Array.isArray(regions) && regions.find(x=>x?.id===id);
    const weather = point ? point.sky : r?.sky_cover;
    const clouds = Array.isArray(weather?.periods) && fresh(weather.updated_at,now,12*hour) ? weather.periods.filter(Boolean) : [];
    const periods = within(data?.forecast?.peak_24h,9) && Array.isArray(data.forecast.periods) ? data.forecast.periods.filter(Boolean) : [];
    const match = meteor?.status==='ok' && fresh(meteor.generatedAt,now,30*minute) &&
      fresh(meteor.forecast?.updated,now,18*hour) && Math.abs(meteor.location?.lat-lat)<.005 &&
      Math.abs(meteor.location?.lon-lon)<.005 && Array.isArray(meteor.forecast.hours);
    const hours = match ? meteor.forecast.hours : [];
    out.weatherAt=weather?.updated_at;
    out.checked=data?.fetched_at;
    out.meteorAt=match?meteor.generatedAt:null;
    const edges = new Set([span.start,span.end]);
    function edge(t){ if(t>span.start && t<span.end) edges.add(t); }
    for(let t=Math.ceil(span.start/hour)*hour;t<span.end;t+=hour) edge(t);
    for (const h of hours){edge(Date.parse(h.time));edge(h.darkUntil??Date.parse(h.time)+hour);}
    for (const p of periods){edge(Date.parse(p.time_tag));edge(Date.parse(p.time_tag)+3*hour);}
    for (const c of clouds){edge(Date.parse(c.start_time));edge(Date.parse(c.end_time));}
    // Do not promise the moon through the end of an hour after it sets.
    const observer=new astro.Observer(lat,lon,0);
    for(const direction of [-1,1]){
      const crossing=astro.SearchRiseSet(astro.Body.Moon,observer,direction,new Date(span.start),1);
      if(crossing)edge((direction===1?Math.ceil:Math.floor)(crossing.date.getTime()/minute)*minute);
    }
    const marks = [...edges].sort((a,b)=>a-b);
    for (let i=0;i<marks.length-1;i++) {
      const start=marks[i],end=marks[i+1],mid=(start+end)/2;
      const kpMatches=periods.filter(p=>Date.parse(p.time_tag)<=start && Date.parse(p.time_tag)+3*hour>=end);
      const cloudMatches=clouds.filter(p=>Date.parse(p.start_time)<=start && Date.parse(p.end_time)>=end);
      const k=kpMatches.length===1 ? kpMatches[0] : null;
      const c=cloudMatches.length===1 ? cloudMatches[0] : null;
      const h=hours.find(h=>Date.parse(h.time)<=start && (h.darkUntil??Date.parse(h.time)+hour)>=end);
      const pos=moon.position(mid,lat,lon);
      const lit=Math.round(astro.Illumination(astro.Body.Moon,new Date(mid)).phase_fraction*100);
      const met=h?.sky==='dark' && within(h.score,100) && within(h.cloud,100) ? h : null;
      const cloud=within(c?.percent,100) ? c.percent : null;
      out.rows.push({start,end,cloud,kp:within(k?.kp,9)?k.kp:null,threshold,met,lit,
        up:pos.alt>0,alt:Math.round(pos.alt),az:moon.compass(pos.az)});
    }
    return out;
  }

  // The 3-day NOAA product can end during the third night. Distinguish
  // its last covered minute from local dawn, and preserve internal gaps.
  function auroraCoverage(plan) {
    const rows=(plan?.rows||[]).filter(r=>r.end-r.start>=10*minute);
    const covered=rows.filter(r=>r.kp!=null && r.cloud!=null);
    if(!covered.length)return null;
    const end=covered[covered.length-1].end;
    return {end,partial:covered.length!==rows.length,early:end<rows[rows.length-1].end};
  }

  // Qualitative planning bands, not probabilities. Rank each activity on its
  // own evidence. A bright moon helps moon watching but hides faint stars.
  function option(row,target) {
    const {kp,threshold,met,lit,up,alt} = row;
    const cloud=target==='meteors' ? met?.cloud : target==='aurora' ? row.cloud : row.cloud??met?.cloud;
    const item={row,target,cloud,level:0,rank:0};
    if (!within(cloud,100) || (target==='aurora' && kp==null) || (target==='meteors' && !met)) {
      return {...item,level:null,label:'Forecast incomplete'};
    }
    // When all options are weak, report a signal hidden by clouds before
    // reporting a clearer interval whose Kp was too low to begin with.
    if (target==='aurora' && kp<threshold-1) return {...item,label:'Weak signal',rank:kp*101-cloud-1000};
    if (cloud>=75) return {...item,label:'Mostly cloudy',rank:100-cloud};
    let level=2,label,rank=100-cloud;
    switch(target){
      case 'aurora':
        level=kp>=threshold ? 2 : 1;
        label=level===2?'Check the northern horizon':'Borderline signal';
        rank+=(kp-threshold)*8-(up && lit>65 ? 10:0);
        break;
      case 'meteors':
        if(met.radiantAlt==null) return {...item,label:'No major shower listed'};
        if(met.radiantAlt<=0) return {...item,label:'Radiant below horizon'};
        level=met.score>=65?2:met.score>=35?1:0;
        label=level===2?'Promising conditions':level===1?'Mixed conditions':'Limited viewing';
        rank=met.score;
        break;
      case 'moon':
        if(!up || lit<2) return {...item,label:!up?'Below horizon':'Little moonlight'};
        label='Moon in view';rank+=Math.min(20,alt);if(alt<5)level=1;
        break;
      case 'stars':
        label=up && lit>=50?'Bright moonlight':'Look for faint stars';
        if(up && lit>=50) level=1;
        rank-=up?lit*.5:0;
        break;
      default: return null;
    }
    if (cloud>=50 && level===2){level=1;label='Watch for cloud breaks';}
    return {...item,label,level,rank};
  }
  function best(plan,target,from=0) {
    let choice=null;
    for (const row of plan?.rows||[]) {
      const start=Math.max(row.start,from);
      if (row.end-start<10*minute) continue;
      const cur=option({...row,start},target);
      if (!cur || cur.level==null) continue;
      if (!choice || cur.level>choice.level || (cur.level===choice.level && cur.rank>choice.rank)) choice=cur;
    }
    return choice;
  }
  // Compare supported regional windows. A quiet result needs full coverage.
  function regionalPick(plans){
    let pick=null,partial=false;
    for(const plan of plans){
      const coverage=auroraCoverage(plan);
      if(!coverage||coverage.partial)partial=true;
      const option=best(plan,'aurora');
      if(!option || option.level<1)continue;
      if(!pick || option.level>pick.level ||
        (option.level===pick.level && (option.rank>pick.rank ||
        (option.rank===pick.rank && option.row.start<pick.row.start))))pick={...option,plan};
    }
    return {pick,partial};
  }
  // Published seasonal hours only. A missing closing date never implies access.
  const etTime=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Detroit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function parkHours(id,window){
    if(id!=='marquette'||!window)return '';
    const start=etTime.format(window.start),end=etTime.format(window.end-1);
    if(start<'07:00'||start>='23:00'||end>='23:00'||end<start)
      return 'Presque Isle Park closes by 11 p.m. even in summer. This window falls partly or fully outside park hours.';
    if(start>='20:00'||end>='20:00')
      return 'Presque Isle Park closes at 8 p.m. in winter and 11 p.m. in summer. This window extends past winter hours.';
    return 'Presque Isle Park closes at 8 p.m. in winter and 11 p.m. in summer. Allow time to leave and check vehicle restrictions.';
  }
  // Only compare overlapping dark time, at or after the visitor's own arrival.
  // A similar or stronger option later at home counts against making the trip.
  function compare(home,away,target,from) {
    const localBest=best(home,target);
    let choice=null;
    for (const a of away.rows) for(const b of home.rows) {
      const start=Math.max(a.start,b.start,Math.ceil(from/minute)*minute),end=Math.min(a.end,b.end);
      if(end-start<10*minute) continue;
      const there=option({...a,start,end},target),here=option({...b,start,end},target);
      if(there.level==null || here.level==null) continue;
      if(!choice || there.level>choice.there.level || (there.level===choice.there.level && there.rank>choice.there.rank)) {
        choice={there,here,start,end,localBest};
      }
    }
    if(!choice) return null;
    const t=choice.there;
    choice.worth=t.level===2 && (localBest.level<2 || (localBest.cloud-t.cloud>=20 && t.rank>localBest.rank));
    return choice;
  }
  return {regionalPick,parkHours,places,isPlace,evening,plan,auroraCoverage,option,best,compare,local,hour,minute};
});
