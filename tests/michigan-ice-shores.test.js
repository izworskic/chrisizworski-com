import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHORES} from '../public/michigan-ice/shore-sites.mjs';
import {NOTES} from '../public/michigan-ice/shore-notes.mjs';
import {sitesFor,siteFor,closestSample,reportMoment,compareMinute,validNote,currentNote} from '../public/michigan-ice/shore-check.mjs';
import {BAYS,bayReadings,sinceReport} from '../public/michigan-ice/bay-readings.mjs';

const now=Date.parse('2026-12-18T12:15:00Z');
const slug='saginaw-bay',id='linwood-beach';
test('access directory and JS come from the same 23 reviewed locations across all nine waters',()=>{
  const html=readFileSync('public/michigan-ice/index.html','utf8');
  const sites=Object.values(SHORES).flat();
  assert.deepEqual(Object.keys(SHORES),Object.keys(BAYS));
  assert.deepEqual(SHORES,JSON.parse(readFileSync('scripts/ice/shore-sites.json','utf8')));
  assert.equal(new Set(sites.map(s=>s.id)).size,23);
  assert.equal(sites.length,23);
  assert.equal(html.match(/href="tel:/g).length,sites.length);
  for(const [water,rows] of Object.entries(SHORES)){
    assert.ok(rows.length);
    for(const site of rows){
      assert.match(site.id,/^(A-\d\d-\d\d\d|linwood-beach)$/);
      assert.match(site.ask,/\?$/);
      assert.match(site.phone,/^\d{3}-\d{3}-\d{4}$/);
      assert.ok(html.includes('href="tel:+1'+site.phone.replaceAll('-','')+'"'));
      assert.ok(site.lat>41&&site.lat<48&&site.lon<-82&&site.lon>-89);
      const bay=BAYS[water],sample=closestSample(water,site.id,null);
      if(bay.lake){
        const [w,s,e,n]=bay.bbox;
        assert.ok(site.lon>w&&site.lon<e&&site.lat>s&&site.lat<n);
        assert.ok(sample.distance>0&&sample.distance<14);
        assert.equal(sample.cover,null);
      }else assert.equal(sample,null);
    }
  }
  assert.equal(siteFor(slug,'A-32-010').phone,'989-883-2150');
  assert.equal(siteFor('thunder-bay','A-04-009').phone,'989-354-1734');
  assert.equal(siteFor('tawas-bay',id),undefined);
  assert.deepEqual(sitesFor('__proto__'),[]);
});
test('nearest configured point stays fixed when missing, stale, from another bay or a different grid',()=>{
  const free='ice-free water',validAt='2026-12-17T21:17:44Z';
  const chart={slug,sampleSet:BAYS[slug].sampleSet,supported:true,scope:'local-bay',available:true,stale:false,
    rangeLabel:free,samplesMatched:7,samplesExpected:8,validAt,pointClasses:[null,...Array(7).fill(free)],
    sectors:[{name:'Inner bay',total:4,matched:3,cover:free},{name:'Outer bay',total:4,matched:4,cover:free}]};
  const view=bayReadings(slug,{ice:{ok:true,generatedAt:validAt,iceSeason:true,observed:{regions:{[slug]:chart}}}},Date.parse(validAt)+60000);
  const near=closestSample(slug,id,view);
  assert.equal(near.distance.toFixed(1),'5.1');
  assert.equal(near.cover,null);
  assert.equal(near.at,validAt);
  const other=closestSample(slug,'A-32-010',view);
  assert.equal(other.distance.toFixed(1),'7.2');
  assert.equal(other.cover,free);
  for(const wrong of [{slug:'tawas-bay'},{sampleSet:'old'}]){
    assert.equal(closestSample(slug,'A-32-010',{...view,chart:{...chart,...wrong}}).cover,null);
  }
  assert.equal(closestSample('houghton-lake','A-72-001',view),null);
  assert.equal(closestSample(slug,'A-72-001',view),null);
  const expired=bayReadings(slug,{ice:{ok:true,iceSeason:true,generatedAt:new Date(now).toISOString(),observed:{regions:{[slug]:{...chart,validAt:'2026-12-14T12:15:00Z'}}}}},now);
  assert.equal(closestSample(slug,'A-32-010',expired).cover,null);
});
test('use Michigan minute precision, never guess a repeated hour or accept a future report',()=>{
  const at=Date.parse('2026-12-17T21:17:44Z');
  const order=t=>compareMinute(at,reportMoment('2026-12-17',t,now));
  assert.equal(order('16:16'),'later');
  assert.equal(order('16:17'),'same');
  assert.equal(order('16:18'),'earlier');
  assert.equal(order(''),null);
  assert.equal(order('29:30'),null);
  assert.ok(reportMoment('2026-12-18','07:16',now).error);
  assert.ok(reportMoment('2026-11-01','01:30',now).error);
  assert.ok(reportMoment('2026-03-08','02:30',now).error);
  assert.ok(reportMoment('2026-02-30','11:11',now).error);
  assert.equal(reportMoment('2026-03-08','03:30',now).at,Date.parse('2026-03-08T07:30Z'));
  const view={week:[{date:'2026-12-18',high:59,low:32}]};
  const today=sinceReport(view,'2026-12-18',now,true);
  assert.equal(today.observed,0);
  assert.equal(today.lastWarm,null);
  assert.equal(sinceReport(view,'2026-12-19',now,true),null);
});
test('site notices require specific public sources, one exact site, review after observation and strict expiry',()=>{
  const n={id,slug,type:'crack',observed:'2026-12-18T10:00:00Z',checked:'2026-12-18T10:35:00Z',
    source:'https://www.linwoodbeachmarina.com/blog/test-fixture'};
  const read=(rows,at=now)=>currentNote(rows,slug,id,at);
  assert.match(read([n]).finding,/crack/);
  assert.equal(read([]),null);
  assert.equal(read([n,n]),null);
  assert.equal(read([n],Date.parse(n.observed)+12*3600000),null);
  assert.equal(read([n],Date.parse(n.checked)-1),null);
  assert.equal(currentNote([n],slug,'A-32-010',now),null);
  for(const bad of [{id:'A-32-010'},{slug:'burt-lake'},{type:'safe'},{type:'__proto__'},{text:'unmoderated'},
    {checked:'2026-12-18T09:59:00Z'},{observed:'2026-02-30T11:12:00Z'},{checked:'2026-12-19T10:35:00Z'},
    {source:'https://www.linwoodbeachmarina.com.invalid/test'},{source:'https://www.michigan.gov/dnr/notices?name=test'},
    {source:'javascript:alert(1)'},{source:'https://user@www.linwoodbeachmarina.com/blog/testing'}]){
    assert.equal(read([{...n,...bad}]),null);
  }
  assert.equal(new Set(NOTES.map(x=>x.id)).size,NOTES.length);
  for(const entry of NOTES)assert.ok(validNote(entry));
});
