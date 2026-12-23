import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{bayHours} from '../api/ice-now.js';
import {history,bayWeather} from '../lib/michigan-ice/bay-weather.mjs';
import {BAYS,windAt,bayReadings,weatherWeek,outlook} from '../public/michigan-ice/bay-readings.mjs';
import {snapshot,changes} from '../public/assets/winter-trip-core.mjs';
const now=Date.parse('2026-12-15T22:22Z'),H=3600000,at=n=>new Date(now+n*H).toISOString();
const slug='thunder-bay',bay=BAYS[slug];
const packet={ok:true,iceSeason:true,generatedAt:at(-1)};
const chart={slug,sampleSet:"test-v1",supported:true,scope:'local-bay',available:true,stale:false,rangeLabel:'1/10–3/10 ice',
  samplesMatched:4,samplesExpected:6,validAt:at(-2)};
test('Thunder Bay samples are independent of Lake Huron, reject mixed dates and withhold missing sectors',async t=>{
  const stamp=Date.now()-H;
  const polygon=(left,right,code,date)=>({geometry:{rings:[[[left,44.9],[right,44.9],[right,45.2],[left,45.2],[left,44.9]]]},
    attributes:{ct:code,idp_filedate:date,idp_ingestdate:stamp}});
  let bbox,url;
  t.mock.method(globalThis,'fetch',async input=>{
    if(input.includes('usnic_greatlakes')){
      bbox=new URL(input).searchParams.get('geometry');
      return Response.json({features:[
        polygon(-83.48,-83.34,'50',stamp),polygon(-83.34,-83.31,'50',null),
        polygon(-83.31,-83.18,'81',stamp-72*H)]});
    }
    if(input.includes('/points/'))url=input;
    return new Response('',{status:404});
  });
  const result=await (await handler({url:'https://example.org/api/ice-now?region=thunder-bay'})).json();
  assert.deepEqual(Object.keys(result.observed.regions),[slug]);
  assert.equal(bbox,'-83.48,44.93,-83.18,45.13');
  assert.equal(url,'https://api.weather.gov/points/45.064,-83.431');
  const r=result.observed.regions[slug];
  assert.equal(r.rangeLabel,'4/10–6/10 ice');
  assert.equal(r.samplesMatched,3);
  assert.equal(r.pointClasses.length,6);
  assert.equal(r.sectors[0].matched,3);
  assert.equal(r.sectors[1].cover,null);
});
test('stale, wrong-bay and future charts cannot leak into a local comparison',()=>{
  const read=delta=>bayReadings(slug,{ice:{...packet,observed:{regions:{[slug]:{...chart,...delta}}}}},now).chart;
  assert.equal(read({}).slug,slug);
  for(const delta of [{scope:'lake-overview'},{slug:'tawas-bay'},{validAt:at(1)},{validAt:at(-48)},{samplesMatched:0},{samplesMatched:10}])assert.equal(read(delta),null);
  assert.equal(bayReadings(slug,{},Date.parse('2026-06-01')),null);
});
test('use station timestamps and identities, never turn a stopped winter instrument into calm wind',()=>{
  const airport={station:'KAPN',t:now-5000,wind_spd:5,wind_dir:270};
  const row={t:now-1000,wind_dir:90,wind_spd:3};
  const wind=(samples,id=bay.buoy,a=airport)=>windAt(bay,{id,samples},a,now);
  const result=wind([row,{...row,t:now-3*H,wind_dir:175}]);
  assert.equal(result.from,'E');assert.equal(result.earlier.from,'S');assert.equal(result.mph,7);
  assert.equal(wind([row],'TAWM4').offWater,true);
  assert.equal(wind([{...row,t:now+1}]).offWater,true);
  assert.equal(wind([{...row,t:now-2*H}],bay.buoy,{...airport,station:'KMBS'}),null);
  const flat=Array.from({length:20},(_,i)=>({t:now-i*H/6,wind_spd:0,wind_dir:null}));
  assert.equal(wind(flat).source,bay.land);assert.equal(wind(flat,bay.buoy,null),null);
  assert.equal(wind(flat.slice(0,1)).mph,0);
});
test('completed Michigan days cross the year correctly and gaps remain missing',()=>{
  const days=history([['2026-12-31','34','0'],['2027-01-01','M','0'],['2027-01-02','22','13'],['2027-01-03',32,19],['2027-01-03',33,19]],'2027-01-04');
  const trip=weatherWeek({ok:true,slug,station:'KAPN',active:true,today:'2027-01-04',days},slug,Date.parse('2027-01-05T03:10Z'));
  assert.equal(trip.length,7);assert.equal(trip[3].state,'cross');assert.equal(trip[4].state,undefined);
  assert.equal(trip[5].state,'cold');assert.equal(trip[6].state,undefined);
});
test('ACIS failure still allows a labeled inland wind and a bad region never triggers requests',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    if(url.includes('StnData'))throw Error('offline');
    return Response.json({properties:{stationId:'KOSC',windSpeed:{value:18,unitCode:'wmoUnit:km_h-1'},timestamp:at(-1)}});
  });
  assert.equal((await bayWeather('constructor',new Date(now))).status,400);
  assert.equal(calls.length,0);
  const data=await (await bayWeather('tawas-bay',new Date(now))).json();
  assert.equal(data.airport.wind_spd,5);
  assert.equal(data.days.filter(r=>r.high!=null).length,0);
  assert.equal((await (await bayWeather(slug,new Date('2027-05-12'))).json()).active,false);
  assert.equal(calls.length,2);
});
test('next 24 hours discard elapsed hours and do not fill wind, temperature or time gaps',()=>{
  const rows=Array.from({length:29},(_,i)=>({startTime:new Date(Math.floor(now/H)*H+(i-3)*H).toISOString(),
    temperatureUnit:'F',temperature:i===11?null:i<6?31:34,windSpeed:i===13?null:'8 to 13 mph',windDirection:'W'}));
  rows[14]=rows[15];
  const f={...packet,forecast:{region:slug,issuedAt:at(-2),bayHours:bayHours(rows)}};
  const result=outlook(f,slug,now);
  assert.equal(result.count,21);assert.equal(result.thaw,18);assert.equal(result.turn.t,Date.parse(rows[6].startTime));
  assert.equal(result.blocks[0].peak.mph,13);assert.equal(result.blocks[1].winds,4);
  assert.equal(outlook(f,'tawas-bay',now),null);
  assert.equal(outlook(f,slug,now+5*H),null);
});
test('return visits only compare chart classes at the same sampled positions',()=>{
  const start=snapshot({mode:'fish',chart:{...chart,validAt:at(-24),pointClasses:['A','B',null,'A']}});
  const target=points=>({mode:'fish',chart:{...chart,pointClasses:points}});
  assert.match(changes(start,target(['B','B','C',null])).join(' '),/1 of 2 overlapping/);
  assert.match(changes(start,target([null,null,'C',null])).join(' '),/unknown/);
  for(const sampleSet of [undefined,'other-positions']){
    assert.match(changes({...start,sampleSet},target(['B','B','C',null])).join(' '),/sample locations/);
    assert.doesNotMatch(changes({...start,sampleSet},target(['B','B','C',null])).join(' '),/overlapping/);
  }
  assert.ok(!changes(start,target(['B','B','C',null])).join(' ').includes('thickness'));
});

test('the water registry owns the map, forecast, winter trip and local station identities',async()=>{
  const {readFileSync}=await import('node:fs');
  const {createHash}=await import('node:crypto');
  const source=JSON.parse(readFileSync('scripts/ice/waters.json'));
  const catalog=JSON.parse(readFileSync('public/assets/winter-trip-catalog.json')).filter(p=>p.mode==='fish');
  const hub=readFileSync('public/michigan-ice/index.html','utf8');
  const nav=JSON.parse(hub.match(/id="ice-waters">(.+?)<\/script>/)[1]);
  assert.deepEqual(Object.keys(nav),Object.keys(source));
  assert.equal(catalog.length,Object.keys(source).length);
  const unique=new Set();
  for(const [id,w] of Object.entries(BAYS)){
    const {url,sampleSet,...profile}=w;
    assert.deepEqual(profile,source[id]);
    const trip=catalog.find(p=>p.id==='fish-'+id);
    assert.deepEqual([trip.url,trip.inland,trip.name,trip.town],[url,!w.lake,w.name,w.town]);
    assert.equal(nav[id].url,url);
    assert.ok(hub.includes('data-water="'+id+'"'));
    assert.equal(new Set([id,...w.peers]).size,3);
    for(const other of w.peers)assert.ok(Object.hasOwn(BAYS,other));
    assert.ok(w.lat>41&&w.lat<49&&w.lon>-91&&w.lon<-82);
    assert.equal(!!w.buoy,!!w.station);
    if(!w.lake){
      assert.ok(w.county&&!sampleSet&&!w.sectors&&!w.bbox);
      continue;
    }
    const points=Object.values(w.sectors).flat();
    assert.equal(Object.keys(w.sectors).length,2);
    assert.equal(sampleSet,createHash('sha256').update(JSON.stringify([id,points])).digest('hex').slice(0,16));
    for(const [x,y] of points){
      const [west,south,east,north]=w.bbox;
      assert.ok(west<x&&x<east&&south<y&&y<north);
      assert.ok(!unique.has(x+','+y));
      unique.add(x+','+y);
    }
  }
  assert.equal(unique.size,36);
});
test('every local report requests its own hourly point and excludes basin products inland',async t=>{
  const calls=[];
  const periods=Array.from({length:96},(_,i)=>({startTime:new Date(now+H*i-22*60000).toISOString(),
    temperatureUnit:'F',temperature:i<6?30:34,windSpeed:i===5?'19 mph':'6 mph',windDirection:'NW'}));
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    if(url.includes('/points/'))return Response.json({properties:{forecastHourly:'https://api.weather.gov/gridpoints/APX/51,61/forecast/hourly'}});
    if(url.includes('/forecast/hourly'))return Response.json({properties:{periods,generatedAt:at(-1)}});
    if(url.includes('usnic_greatlakes')){
      const [x,y,u,v]=new URL(url).searchParams.get('geometry').split(',').map(Number);
      return Response.json({features:[{geometry:{rings:[[[x,y],[x,v],[u,v],[u,y],[x,y]]]},
        attributes:{ct:'50',idp_filedate:Date.now()-H}}]});
    }
    return new Response('',{status:404});
  });
  for(const [id,w] of Object.entries(BAYS)){
    calls.length=0;
    const result=await (await handler({url:'https://example.org/api/ice-now?region='+id})).json();
    assert.equal(calls.filter(x=>x.includes('/points/')).length,1);
    assert.ok(calls.includes('https://api.weather.gov/points/'+w.lat+','+w.lon));
    const f=outlook(result,id,now);
    assert.equal(f.count,24);
    assert.equal(f.peak.mph,19);
    assert.equal(f.peak.t,Date.parse(periods[5].startTime));
    result.forecast.bayHours[3].mph=null;
    assert.equal(outlook(result,id,now).peak,null);
    const local=result.observed.regions[id];
    if(w.lake){
      assert.equal(local.sampleSet,w.sampleSet);
      assert.deepEqual(local.sectors.map(s=>s.name),Object.keys(w.sectors));
      assert.equal(local.samplesMatched,Object.values(w.sectors).flat().length);
    }else{
      assert.equal(calls.length,2);
      assert.equal(local.supported,false);
      const spoof={...packet,observed:{regions:{[id]:{...chart,slug:id}}}};
      assert.equal(bayReadings(id,{ice:spoof,wind:{samples:[{wind_spd:0,t:now}]}},now).chart,null);
      assert.equal(windAt(w,{samples:[{wind_spd:0,t:now}]},null,now),null);
    }
  }
});
test('local daily climate station and airport wind stay independent',async t=>{
  let sid;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(url.includes('/StnData')){
      sid=JSON.parse(opts.body).sid;
      return Response.json({data:[['2026-12-14',35,19]]});
    }
    return Response.json({properties:{stationId:'KSLH',timestamp:at(-1),windSpeed:{unitCode:'wmoUnit:m_s-1',value:4}}});
  });
  const id='mullett-lake';
  const weather=await (await bayWeather(id,new Date(now))).json();
  assert.equal(sid,'USC00201492');
  const local=bayReadings(id,{weather},now);
  assert.equal(local.wind.source,'Cheboygan County Airport');
  assert.equal(local.week.at(-1).low,19);
  assert.equal(bayReadings('burt-lake',{weather},now).wind,null);
  const wrong=bayReadings(id,{weather:{...weather,climate:'KSLH'}},now);
  assert.equal(wrong.week.at(-1).low,undefined);
  assert.equal(wrong.wind.mph,9);
});
