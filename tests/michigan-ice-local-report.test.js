import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BAYS,bayReadings,sectorSummary,sinceReport} from '../public/michigan-ice/bay-readings.mjs';

const now=Date.parse('2027-01-04T03:00:00Z'); // Jan 3 in Michigan
const view={week:[
  {date:'2026-12-30',low:20,high:54},
  {date:'2026-12-31',low:30,high:33},
  {date:'2027-01-01',low:20,high:32},
  {date:'2027-01-02',low:20,high:28},
  {date:'2027-01-03',low:35,high:43}
]};
test('count only completed Detroit days after the report and keep the forecast separate',()=>{
  const forecast={count:24,thaw:18,turn:{t:now+6*3600000,temp:35}};
  const prior=sinceReport({...view,forecast},'2026-12-30',now);
  assert.equal(prior.observed,3);
  assert.equal(prior.above,1);
  assert.equal(prior.lastWarm.date,'2026-12-31');
  assert.equal(prior.forecast.rising,true);
  assert.equal(sinceReport({...view,forecast},'2026-12-31',now).state,'cold');
  assert.equal(sinceReport(view,'2027-01-02',now).state,'same-day');
  assert.equal(sinceReport(view,null,now).start,'2026-12-31');
  assert.equal(sinceReport(view,'2027-01-03',now),null);
  assert.equal(sinceReport(view,'2026-12-26',now),null);
  assert.equal(sinceReport({...view,forecast:{...forecast,count:23}},null,now).forecast,null);
});
test('duplicates, invalid highs and missing nights leave gaps while valid warm days survive',()=>{
  const gap={week:[...view.week,view.week[1]]};
  assert.equal(sinceReport(gap,null,now).state,'gap');
  assert.equal(sinceReport(gap,null,now).missing,1);
  const partial=sinceReport({week:[view.week[1],{date:'2027-01-01',high:36},{date:'2027-01-02',low:25,high:22}]},null,now);
  assert.equal(partial.missing,2);
  assert.equal(partial.state,'above');
  assert.equal(partial.above,1);
  assert.equal(sinceReport(null,null,now),null);
});
test('same local day cannot establish order, even when UTC is another date',()=>{
  const dated={...view,chart:{validAt:'2027-01-02T02:10:00Z'}};
  assert.equal(sinceReport(dated,'2027-01-01',now).chartOrder,'same');
  assert.equal(sinceReport(dated,'2026-12-31',now).chartOrder,'later');
  assert.equal(sinceReport(dated,'2027-01-02',now).chartOrder,'earlier');
  assert.equal(sinceReport(view,'2027-01-02',now).chartOrder,null);
});
test('sector claims require matching grid, counts, place and concentration classes',()=>{
  const slug='tawas-bay',bay=BAYS[slug];
  const clear='ice-free water',some='1/10–3/10 ice';
  const chart={slug,sampleSet:bay.sampleSet,rangeLabel:clear+' to '+some,
    supported:true,scope:'local-bay',available:true,stale:false,validAt:new Date(now-3600000).toISOString(),
    samplesMatched:3,samplesExpected:4,pointClasses:[null,clear,some,some],
    sectors:[{name:'Tawas City side',cover:clear,matched:1,total:2},{name:'Toward Tawas Point',cover:some,matched:2,total:2}]};
  const read=changes=>bayReadings(slug,{ice:{ok:true,iceSeason:true,generatedAt:new Date(now).toISOString(),
    observed:{regions:{[slug]:{...chart,...changes}}}}},now);
  assert.deepEqual(read({}).summary.gaps,['Tawas City side']);
  assert.equal(read({}).summary.mixed,true);
  assert.equal(read({}).sectors[0].cells[0],null);
  for(const bad of [{sampleSet:'other'}, {pointClasses:[some,some,some,null]}, {pointClasses:[null,clear,'unknown',some]},
    {samplesMatched:4},{rangeLabel:clear},{sectors:chart.sectors.slice().reverse()},{sectors:[]}]){
    assert.equal(read(bad).chart,null);
  }
  assert.equal(sectorSummary(BAYS['houghton-lake'],chart),null);
});
test('nine water choices, directory contacts and structured links agree with source',()=>{
  const html=readFileSync('public/michigan-ice/index.html','utf8');
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'];
  const list=graph.find(x=>x['@type']==='ItemList');
  assert.equal(list.numberOfItems,Object.keys(BAYS).length);
  assert.deepEqual(list.itemListElement.map(x=>x.url),Object.values(BAYS).map(b=>'https://chrisizworski.com'+b.url));
  assert.ok(html.includes('Choose from '+list.numberOfItems+' waters.'));
  assert.doesNotMatch(html,/five more waters|eight waters/);
  const questions=new Set();
  for(const b of Object.values(BAYS)){
    assert.match(b.localCheck.phone,/^\d{3}-\d{3}-\d{4}$/);
    assert.ok(b.localCheck.office);
    assert.match(b.localCheck.question,/\?$/);
    questions.add(b.localCheck.question);
  }
  assert.equal(questions.size,list.numberOfItems);
});
