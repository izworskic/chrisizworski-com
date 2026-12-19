import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crc32,deflateRawSync} from 'node:zlib';
import {readChart,readDoc,collect} from '../lib/michigan-ice/daily-charts.mjs';
import handler from '../api/ice-change.js';
import {chartLabels,concentration} from '../public/michigan-ice/concentration.mjs';
import {dailyChange,sampleChange,comparePoint} from '../public/michigan-ice/daily-change.mjs';
import {locator} from '../public/michigan-ice/chart-locators.mjs';
import {BAYS as WATERS,bayReadings} from '../public/michigan-ice/bay-readings.mjs';
import {closestSample} from '../public/michigan-ice/shore-check.mjs';

const ref=JSON.parse(readFileSync(new URL('./fixtures/michigan-ice-daily.json',import.meta.url)));
const bay='saginaw-bay',now=Date.parse('2026-01-20T12:00:00Z');
function analysis(date){
  return {date,waters:Object.fromEntries(Object.entries(ref[date]).map(([key,codes])=>
    [key,{sampleSet:WATERS[key].sampleSet,codes:codes.slice()}]))};
}
function pair(){
  return {checked:now,before:analysis('2026-01-18'),latest:analysis('2026-01-19')};
}
function local(id,packet){
  const {codes,sampleSet}=packet.latest.waters[id];
  const pointClasses=codes.map(c=>c&&concentration(c).label);
  const range=values=>{
    const sorted=values.filter(Boolean).sort((x,y)=>chartLabels.indexOf(x)-chartLabels.indexOf(y));
    return sorted[0]===sorted.at(-1)?sorted[0]||null:sorted[0]+' to '+sorted.at(-1);
  };
  let i=0;
  const sectors=Object.entries(WATERS[id].sectors).map(([name,group])=>{
    const cells=pointClasses.slice(i,i+=group.length);
    return {name,total:cells.length,matched:cells.filter(Boolean).length,cover:range(cells)};
  });
  const chart={slug:id,scope:'local-bay',sampleSet,pointClasses,pointCodes:codes.slice(),sectors,
    rangeLabel:range(pointClasses),samplesExpected:codes.length,samplesMatched:codes.filter(Boolean).length,
    available:true,supported:true,stale:false,validAt:packet.latest.date+'T21:00:00Z'};
  const ice={ok:true,iceSeason:true,generatedAt:new Date(packet.checked).toISOString(),observed:{regions:{[id]:chart}}};
  return bayReadings(id,{ice},packet.checked);
}
test('January replay preserves mixed directions, named sectors and the nearest point at Linwood',()=>{
  const packet=pair(),view=local(bay,packet),c=dailyChange(bay,view,packet,now);
  assert.deepEqual(c.counts,{higher:2,lower:1,same:5,missing:0,overlap:0});
  assert.deepEqual(c.sectors.map(x=>[x.name,x.start,x.summary]),[
    ['Inner bay',0,'4 unchanged'],['Outer bay',4,'2 higher · 1 lower · 1 unchanged']]);
  assert.equal(c.points[6].from,'50%');
  assert.equal(c.points[6].to,'0%');
  const near=closestSample(bay,'linwood-beach',view);
  assert.equal(near.index,0);
  assert.match(sampleChange(c,near.index),/Jan 18 90–100% → Jan 19 90–100%/);
  packet.before.waters[bay].codes[0]=null;
  const gap=dailyChange(bay,view,packet,now);
  assert.equal(gap.used,7);
  assert.match(sampleChange(gap,near.index),/No comparable pair/);
});
test('four real date pairs, six waters and 36 stable map positions retain gaps and honest counts',()=>{
  for(const [a,b] of [['01-18','01-19'],['01-23','01-24'],['02-03','02-04'],['12-17','12-18']]){
    const packet={checked:Date.parse('2026-'+b+'T23:00Z'),before:analysis('2026-'+a),latest:analysis('2026-'+b)};
    let matched=0,total=0;
    for(const id of Object.keys(packet.latest.waters)){
      const c=dailyChange(id,local(id,packet),packet,packet.checked);
      assert.equal(c.kind,'ice');
      matched+=c.used;total+=c.total;
      const map=locator(id);
      assert.equal(map.positions.length,c.total);
      for(const [i,[x,y]] of map.positions.entries()){
        assert.ok(map.positions.slice(0,i).every(([u,v])=>Math.hypot(x-u,y-v)>22));
      }
      if(b==='12-18'){
        assert.equal(c.counts.same,c.used);
        assert.equal(c.title,'Neither chart showed ice at the '+c.used+' offshore spots we compared.');
      }
      if(b==='02-04'&&id==='thunder-bay')assert.equal(c.counts.overlap,6);
    }
    assert.equal(matched,33);assert.equal(total,36);
  }
});
test('exact tenths survive broad labels. Overlap, unsupported codes and conflicts never give a direction',()=>{
  const cmp=(x,y)=>comparePoint(x,y,concentration(y).label)?.trend;
  assert.equal(cmp('10','20'),'higher');
  assert.equal(cmp('92','91'),'overlap');
  assert.equal(cmp('91','90'),'overlap');
  assert.equal(cmp('13','34'),'overlap');
  assert.equal(cmp('12','40'),'higher');
  assert.equal(cmp('70','68'),'overlap');
  assert.equal(cmp('91','70'),'lower');
  assert.equal(concentration('92').label,'10/10 ice');
  assert.equal(comparePoint('10','20','ice-free water'),null);
  for(const code of ['','55','99',null,'bogus',false,[],{}])assert.equal(cmp(code,'00'),undefined);
  const p=pair(),view=local(bay,p);
  view.chart.pointCodes[6]='90';
  assert.equal(dailyChange(bay,view,p,now).points[6],null);
});
test('no cross-season, duplicate, delayed, stale, future, wrong-grid or wrong-day substitution',()=>{
  for(const edit of [
    p=>p.before.date=p.latest.date,p=>p.before.date='2026-01-17',p=>p.before.date='2026-01-99',
    p=>p.checked-=7200000,p=>p.checked+=61000,p=>p.latest.date='2026-01-20',
    p=>p.before.waters[bay].sampleSet='moved',p=>p.latest.waters[bay].codes.pop(),
    p=>delete p.before.waters[bay],p=>p.before.waters[bay].codes.fill(null),
    (_,v)=>v.chart.validAt='2026-01-18T18:00:00Z',(_,v)=>v.chart.slug='tawas-bay',
    (_,v)=>v.chart.pointClasses.fill(null),(_,v)=>v.summary=null]){
    const p=pair(),view=local(bay,p);
    edit(p,view);
    assert.equal(dailyChange(bay,view,p,now).kind,'missing',String(edit));
  }
  const p=pair(),view=local(bay,p);
  assert.equal(dailyChange(bay,view,p,Date.parse('2026-07-05T18:00Z')),null);
  assert.equal(dailyChange(bay,view,null,now).kind,'missing');
  p.checked=Date.parse('2026-01-21T18:00Z');
  assert.equal(dailyChange(bay,view,p,p.checked).kind,'missing');
});
test('inland comparisons require the latest two completed Detroit dates at the local station',()=>{
  for(const id of ['burt-lake','mullett-lake','houghton-lake']){
    const b=WATERS[id],weather={ok:true,active:true,station:b.airport,slug:id,climate:b.climate||b.airport,
      today:'2026-01-20',days:[{date:'2026-01-18',low:18,high:30},{date:'2026-01-19',low:21,high:31}]};
    const read=()=>dailyChange(id,bayReadings(id,{weather},now),pair(),now);
    assert.equal(read().kind,'air');
    assert.equal(read().points,undefined);
    weather.days[0].date='2026-01-17';
    assert.equal(read().kind,'missing');
    assert.equal(locator(id),null);
  }
});
// Tiny synthetic provider envelope. The archive reader must verify its own
// directory, member bounds, CRC, document date, holes and classification.
const outer='-84,43 -83,43 -83,45 -84,45 -84,43';
const hole='-83.9,43.69 -83.8,43.69 -83.8,43.72 -83.9,43.72 -83.9,43.69';
const polygon=(ct,inside='')=>`<Placemark id="one"><td>CT</td><td>${ct}</td><td>ICECODE</td><td>CT${ct}CA</td>
<td>POLY_TYPE</td><td>${ct==='00'?'W':'I'}</td><Polygon>
<outerBoundaryIs><LinearRing><coordinates>${outer}</coordinates></LinearRing></outerBoundaryIs>
${inside?'<innerBoundaryIs><LinearRing><coordinates>'+inside+'</coordinates></LinearRing></innerBoundaryIs>':''}</Polygon></Placemark>`;
const doc=(date,body=polygon('10'))=>`<kml><Document id="GL${date}">${body}</Document></kml>`;
function zip(xml){
  const raw=Buffer.from(xml),z=deflateRawSync(raw),name=Buffer.from('doc.kml');
  const header=Buffer.alloc(30),dir=Buffer.alloc(46),end=Buffer.alloc(22);
  header.writeUInt32LE(0x04034b50);header.writeUInt16LE(8,8);header.writeUInt16LE(name.length,26);
  dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(8,10);dir.writeUInt32LE(crc32(raw),16);
  dir.writeUInt32LE(z.length,20);dir.writeUInt32LE(raw.length,24);dir.writeUInt16LE(name.length,28);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(dir.length+name.length,12);
  end.writeUInt32LE(header.length+name.length+z.length,16);
  return Buffer.concat([header,name,z,dir,name,end]);
}
test('fixed coordinates exclude holes, boundaries, conflicts and malformed files',()=>{
  const parse=xml=>readChart(xml).waters[bay].codes;
  const xml=doc('260119',polygon('00',hole));
  assert.deepEqual(parse(readDoc(zip(xml))),[null,...Array(7).fill('00')]);
  assert.equal(parse(xml.replaceAll('-84,','-83.76,'))[1],null);
  assert.ok(parse(doc('260119',polygon('10')+polygon('20'))).every(x=>x===null));
  for(const invalid of [xml.slice(0,-10),xml.replace('260119','260229'),xml.replace('-84,43','nan,43')])
    assert.throws(()=>readChart(invalid));
  const damaged=zip(xml);damaged[damaged.length-22-7-46+16]^=1;
  assert.throws(()=>readDoc(damaged));
  assert.throws(()=>readDoc(Buffer.from('Access denied')));
});
test('one anonymous request pair per concurrent batch, exact previous date including New Year, fail closed on archive drift',async t=>{
  const when=Date.parse('2026-01-01T22:00Z');
  const calls=[],signals=[];
  const request=async (url,{signal})=>{
    calls.push(url);
    signals.push(signal);
    return new Response(zip(doc(url.includes('Current')?'260101':'251231')));
  };
  assert.equal(await collect(Date.parse('2026-04-01T18:00Z'),request),null);
  t.mock.method(Date,'now',()=>when);
  t.mock.method(globalThis,'fetch',request);
  const run=(method='GET')=>handler({method,url:'/api/ice-change?site=private'},{
    setHeader(){},status:status=>({json:value=>({status,value})})});
  assert.equal((await run('POST')).status,405);
  const [a,b]=await Promise.all([run(),run()]);
  assert.equal(a.value.before.date,'2025-12-31');
  assert.deepEqual(a,b);
  assert.ok(signals[0] instanceof AbortSignal);
  assert.equal(signals[0],signals[1]);
  assert.deepEqual(calls,['https://usicecenter.gov/File/DownloadCurrent?pId=45',
    'https://usicecenter.gov/File/DownloadArchive?prd=4512312025']);
  await assert.rejects(collect(when,async()=>new Response(zip(doc('260101')))));
  await assert.rejects(collect(when,async()=>new Response('unavailable',{status:503})));
});
