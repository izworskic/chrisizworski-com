// All times are Michigan planning dates. Observations, forecasts and evidence
// of operation stay distinct. An ice report never enters a snow sort.
export const modes = {
  xc:'XC skiing', downhill:'Downhill skiing', fish:'Ice fishing',
  snowshoe:'Snowshoeing', hike:'Winter walking', sled:'Snowmobiling',
  weekend:'Weekend getaway', outing:'Winter activities', first:'First snow', christmas:'Christmas getaway'
};
const hour=3600000;
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'});
export const day=ms=>calendar.format(ms);
export const offset=(date,n)=>new Date(Date.parse(date+'T12:00:00Z')+n*24*hour).toISOString().slice(0,10);
export const label=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'America/Detroit'});
export const stamp=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'});
export const fresh=(t,limit,now)=>typeof t==='string' && Date.parse(t)<=now && now-Date.parse(t)<limit*hour;
export function dates(now){
  const today=day(now);
  const sat=offset(today,(6-new Date(today+'T12:00:00Z').getUTCDay()+7)%7);
  return [...new Set([today,offset(today,1),sat,offset(sat,1),...(new Date(today+'T12:00Z').getUTCDay()===0?[offset(today,7)]:[])])].sort();
}
export function townList(places){
  const clean=places.filter(p=>p[3]!=='c'&&Number.isFinite(p[1])&&Number.isFinite(p[2]));
  const names=new Map();
  for(const [name,lat,lon,kind] of clean){
    const key=name.toLowerCase(),prev=names.get(key);
    if(!names.has(key)||kind==='p'&&prev?.kind!=='p')names.set(key,{name,lat,lon,kind});
    else if(prev?.kind!=='p'||kind==='p')names.set(key,null);
  }
  return new Map([...names].filter(([,v])=>v));
}
export function miles(a,b){
  const rad=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
  return 7917.52*Math.asin(Math.sqrt(h));
}
export function minutes(a,b){
  if(!a)return null;
  // The existing Michigan snow finder uses 48 mph plus a 12 minute allowance.
  // Break inter-peninsula trips at the bridge instead of crossing Lake Michigan.
  const bridge={lat:45.82,lon:-84.73};
  const upper=p=>p.lat>45.81 || p.lon < -86.8 && p.lat>45.1;
  const d=upper(a)===upper(b)?miles(a,b):miles(a,bridge)+miles(bridge,b);
  return Math.max(15,5*Math.round((12+d*60/48)/5));
}
export function drive(m){
  if(m===null)return 'Statewide';
  return '~'+[m>=60?Math.floor(m/60)+' hr':'',m%60?m%60+' min':''].filter(Boolean).join(' ');
}
const coord=p=>p && Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat>=41.4&&p.lat<=48.6&&p.lon>=-90.6&&p.lon<=-82;
const valid=n=>Number.isFinite(n)&&n>=0&&n<=300;
export function readings(depth,totals,now){
  const stations=[],reports=[],today=day(now);
  if(fresh(depth?.checked,3,now)&&depth.dates?.[1]===today&&depth.dates[0]===offset(today,-1)&&Array.isArray(depth.rows)){
    for(const row of depth.rows){
      if(!coord(row)||typeof row.name!=='string')continue;
      for(const i of [1,0]){
        const n=row.days?.[i]?.[0];
        if(n==='T'||valid(n)){
          stations.push({lat:row.lat,lon:row.lon,amount:n,date:depth.dates[i],name:row.name.trim()});
          break;
        }
      }
    }
  }
  if(totals?.ok&&fresh(totals.generatedAt,3,now)&&Array.isArray(totals.reports)){
    for(const r of totals.reports){
      if(coord(r)&&r.measured===true&&valid(r.inches)&&typeof r.place==='string'&&fresh(r.reportedAt,24,now)){
        reports.push({lat:r.lat,lon:r.lon,name:r.place,amount:r.inches,time:r.reportedAt});
      }
    }
  }
  return {stations,reports};
}
function closest(items,point,preferToday){
  let best=null,score=Infinity;
  for(const item of items){
    const distance=miles(item,point);
    const adjusted=distance+(preferToday&&item.date!==preferToday?25:0);
    if(distance<=20&&adjusted<score){
      best={...item,distance:Math.round(distance)};
      score=adjusted;
    }
  }
  return best;
}
export const amount=n=>n==='T'?'Trace':valid(n)?n+'″':'Unknown';
export function operating(p,data,now){
  if(p.mode==='downhill'){
    const r=data?.ok&&fresh(data.generatedAt,2,now)&&Array.isArray(data.resorts)&&data.resorts.find(x=>x?.slug===p.id.slice(9));
    const o=r?.official;
    const date=o?.reportUpdatedAt;
    const dated=typeof date==='string'&&(date===day(now)||(fresh(date,25,now)&&day(Date.parse(date))===day(now)));
    if(dated&&fresh(o.checkedAt,2,now)){
      if(o.status==='CLOSED_PER_OPERATOR')return {blocked:true,text:'Operator reported closed today. Check reopening before travel.'};
      if(o.status==='OPEN_PER_OPERATOR')return {confirmed:true,text:'Operator reported open today. Confirm lifts for your date.'};
    }
    return {text:'Lift status unverified. Check the resort report.'};
  }
  if(p.mode==='sled'){
    const r=Array.isArray(data?.regions)&&data.regions.find(x=>x?.key===p.id.slice(5));
    const current=fresh(data?.generatedAt,1/3,now)&&data?.operational?.dataState!=='stale-last-known';
    if(r?.route?.routeState==='ROUTE_BROKEN'||r?.route?.band==='CLOSED'){
      return {blocked:true,text:(current?'Mapped route has a closure':'Earlier report flagged a closure')+'. Check the exact corridor.'};
    }
    return {text:current&&data?.season?.active?'Check route breaks and club reports. Region-wide riding is unverified.':'No current riding verification. Check season and closures.'};
  }
  if(p.mode==='xc')return {text:p.style==='backcountry'?'Backcountry trail. Check access and track conditions.':'Grooming unknown here. Check the latest trail report.'};
  if(p.mode==='weekend')return {text:'Open the itinerary for activity and backup options.'};
  if(p.mode==='christmas')return {text:'Current snow cannot predict Christmas morning cover.'};
  return {text:'Check permitted use, parking and access before leaving.'};
}
export function shortlist(catalog,plan,origin,packets,now=Date.now()){
  if(plan.mode==='fish')return [];
  const {stations,reports}=readings(packets.depth,packets.totals,now);
  const today=day(now);
  const entries=[];
  for(const p of catalog){
    if(p.mode!==plan.mode)continue;
    const travel=minutes(origin,p);
    if(origin&&plan.limit&&travel>plan.limit*60)continue;
    const depth=closest(stations,p,today),snow=closest(reports,p);
    const ops=operating(p,packets.ops,now);
    // Screen on nearby ground observations only. Keep a reported zero distinct
    // from missing data. An event report cannot stand in for measured depth.
    const screen=!['sled','outing','hike'].includes(p.mode);
    const band=depth?.amount>=6?3:depth?.amount>=3?2:depth?.amount>0||depth?.amount==='T'?1:0;
    const priority=ops.blocked?-100:ops.confirmed&&plan.date===today?20:
      screen&&band?band+(depth.date===today?4:0):0;
    entries.push({...p,travel,depth,snow,ops,priority});
  }
  return entries.sort((a,b)=>b.priority-a.priority||a.travel-b.travel||
    (a.depth?.distance??100)-(b.depth?.distance??100)||a.name.localeCompare(b.name));
}
export function iceReport(place,packet,date,now=Date.now()){
  if(place?.mode!=='fish')return null;
  const slug=place.id.slice(5);
  const month=Number(day(now).slice(5,7));
  const paused=month>3&&month<11;
  const result={chart:null,weather:null,paused};
  if(paused||packet?.ok!==true||packet.iceSeason!==true||!fresh(packet.generatedAt,3,now))return result;
  const c=packet.observed?.regions?.[slug];
  if(!place.inland&&c?.slug===slug&&c.scope==='local-bay'&&c.supported===true&&c.available===true&&c.stale===false&&
    Number.isInteger(c.samplesMatched)&&Number.isInteger(c.samplesExpected)&&c.samplesMatched>0&&c.samplesMatched<=c.samplesExpected&&
    fresh(c.validAt,48,now)&&typeof c.rangeLabel==='string'&&c.rangeLabel.trim())result.chart=c;
  const f=packet.forecast;
  if(f?.region===slug&&fresh(f.issuedAt,18,now)&&Array.isArray(f.next7Days)){
    const d=f.next7Days.find(v=>v?.date===date);
    if(d&&[d.minTempF,d.maxTempF,d.maxWindMph,d.thawHours,d.hours].every(Number.isFinite)&&
        d.hours>0&&d.hours<=25&&d.minTempF<=d.maxTempF&&d.maxWindMph>=0&&d.thawHours>=0&&d.thawHours<=d.hours){
      result.weather={...d,issuedAt:f.issuedAt};
    }
  }
  return result;
}
export function forecast(place,packet,date,now=Date.now()){
  const point={lat:packet?.location?.latitude,lon:packet?.location?.longitude};
  if(!coord(point)||miles(point,place)>1.2||!fresh(packet.forecastUpdated,18,now)||!Array.isArray(packet.hours))return null;
  const rows=packet.hours.filter(h=>Number.isFinite(Date.parse(h?.t))&&day(Date.parse(h.t))===date&&Date.parse(h.t)>now-hour);
  if(!rows.length||rows.length>25||new Set(rows.map(h=>h.t)).size!==rows.length)return null;
  const temps=rows.map(h=>h.tempF);
  if(!temps.every(Number.isFinite))return null;
  const total=rows.every(h=>valid(h.snowIn))?Number(rows.reduce((s,h)=>s+h.snowIn,0).toFixed(1)):null;
  const thaw=temps.filter(t=>t>32).length;
  const mix=rows.some(r=>r.mix==='rain'||r.mix==='freezing rain'||r.mix==='drizzle');
  return {thaw,mix,low:Math.min(...temps),high:Math.max(...temps),snow:total,count:rows.length,issued:packet.forecastUpdated};
}
export function snapshot(p){
  if(p.mode==='fish')return {cover:p.chart?.rangeLabel??null,chartTime:p.chart?.validAt??null,
    sampleSet:p.chart?.sampleSet??null,
    points:Array.isArray(p.chart?.pointClasses)?p.chart.pointClasses.slice():null,
    direction:p.weather?.strongestWindDirection??null,wind:p.weather?.maxWindMph??null,thaw:p.weather?.thawHours??null,hours:p.weather?.hours??null};
  return {thaw:p.outlook?.thaw??null,hours:p.outlook?.count??null,amount:p.depth?.amount??null,station:p.depth?.name??null,status:p.ops.text,snow:p.snow?.time??null};
}
export function changes(before,p){
  const after=snapshot(p),lines=[];
  if(!before)return lines;
  if(p.mode==='fish'){
    const both=Array.isArray(before.points)&&after.points;
    const sameWater=both&&before.sampleSet&&before.sampleSet===after.sampleSet&&before.points.length===after.points.length;
    if(sameWater&&Date.parse(after.chartTime)>Date.parse(before.chartTime)){
      const pairs=before.points.map((v,i)=>[v,after.points[i]]).filter(([a,b])=>a&&b);
      const changes=pairs.filter(([a,b])=>a!==b).length;
      const dates=stamp(before.chartTime)+' to '+stamp(after.chartTime);
      lines.push(pairs.length?dates+' · '+changes+' of '+pairs.length+' overlapping chart samples changed cover class.':
        'No points were classified on both charts. A change in ice cover is unknown.');
    }else if(both&&!sameWater){
      lines.push('Chart sample locations may have changed. Save again to start a comparable record.');
    }else if(!before.cover||!after.cover){
      if(before.cover!==after.cover)lines.push('Chart availability changed from '+(before.cover||'unknown')+' to '+(after.cover||'unknown')+'.');
    }else if(before.cover!==after.cover)lines.push('Chart readings differ. Check the dates and sample coverage before comparing.');
    if(before.hours===after.hours&&after.hours===24){
      if(before.wind!==after.wind)lines.push('Peak forecast wind changed from '+before.wind+' to '+after.wind+' mph.');
      if(before.direction&&after.direction&&before.direction!==after.direction)lines.push('Direction at peak wind changed from '+before.direction+' to '+after.direction+'.');
      if(before.thaw!==after.thaw)lines.push('Above-freezing hours changed from '+before.thaw+' to '+after.thaw+'.');
    }else if(before.hours!==after.hours)lines.push('The available forecast window changed. Review the hours below.');
  }else{
    if(before.hours===24&&after.hours===24&&before.thaw!==after.thaw)lines.push('Forecast hours above freezing changed from '+before.thaw+' to '+after.thaw+'.');
    if(before.station!==after.station)lines.push('The reporting station changed or a reading is missing. Skip the depth comparison.');
    else if(before.amount!==after.amount)lines.push('Station depth changed from '+amount(before.amount)+' to '+amount(after.amount)+'.');
    if(before.status!==after.status)lines.push('The operating report changed. '+after.status);
    if(after.snow&&after.snow!==before.snow)lines.push('A different nearby snowfall report is available.');
  }
  return lines;
}
