'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {localWindow,target,recent} = require('../public/assets/rocket-launch-day.js');
const zone='America/Detroit';
const launch = (net,netPrecision='minute') => ({net,netPrecision});
test('tonight follows the viewer from 6 pm to midnight and excludes an elapsed time',()=>{
  const now=Date.parse('2026-12-15T21:00Z');
  const match=localWindow('tonight',zone,now);
  for(const [net,outcome] of [['2026-12-15T22:59Z',false],['2026-12-15T23:00Z',true],
    ['2026-12-16T04:59Z',true],['2026-12-16T05:00Z',false]]) {
    assert.equal(match(launch(net)),outcome);
  }
  assert.equal(localWindow('today',zone,now)(launch('2026-12-15T21:00Z')),false);
  assert.equal(localWindow('today','Pacific/Honolulu',now)(launch('2026-12-16T05:00Z')),true);
});
test('tomorrow means the next civil day through DST and New Year',()=>{
  for(const [now,then] of [['2026-03-08T04:50Z','2026-03-09T04:05Z'],
    ['2026-11-01T04:05Z','2026-11-02T05:01Z'],['2027-01-01T04:45Z','2027-01-01T05:00Z']]) {
    assert.equal(localWindow('tomorrow',zone,Date.parse(now))(launch(then)),!now.includes('03-08'));
  }
});
test('coarse, stale, held and invalid times cannot create evening flights',()=>{
  const now=Date.parse('2026-12-15T22:00Z'),net='2026-12-16T00:00Z';
  const match=localWindow('tonight',zone,now);
  for(const p of ['day','time-tbd','hour','month','year','date-tbd',null])assert.equal(match(launch(net,p)),false);
  for(const m of [{sourceStale:true},{status:'Scrubbed'},{scheduleConfidence:{level:'hold'}},{net:'bad'}])
    assert.equal(match({...launch(net),...m}),false);
  assert.match(target(launch(net,'day'),zone),/Dec 16, 2026 · Time TBD/);
  assert.match(target(launch(net),zone),/Dec 15.*7:00 PM EST/);
  assert.match(target(launch(net),'America/Los_Angeles'),/Dec 15.*4:00 PM PST/);
  assert.doesNotMatch(target(launch(net,'date-tbd'),zone),/Dec/);
});
test('quoted observation age controls currency even in long-open tabs',()=>{
  const now=Date.parse('2026-12-16T00:00Z');
  const packet={scheduleFreshness:'recent',scheduleCheckedAt:new Date(now).toISOString()};
  assert.equal(recent(packet,now+75*60000),true);
  assert.equal(recent(packet,now+75*60000+1),false);
  assert.equal(recent(packet,now-60001),false);
  assert.equal(recent({...packet,scheduleFreshness:'stale'},now),false);
  assert.equal(recent({scheduleFreshness:'recent'},now),false);
});
test('all six local decisions work as links even if JavaScript or map tiles fail',()=>{
  for(const dir of ['vandenberg','kodiak','wallops','starbase','barking-sands','florida']){
    const html=fs.readFileSync('public/'+(dir==='florida'?'synced-national-tools/space-coast-launch':dir+'-rocket-launch-viewing')+'/index.html','utf8');
    const choices=html.match(/<div class="launch-choices">(.+?)<\/div>/)[1];
    assert.match(html,/data-launch-brief=/);
    assert.match(html,/"@type":"Person","@id":"https:\/\/chrisizworski.com\/#person"/);
    assert.ok(choices.split('href=').length>=3);
    for(const [,id] of choices.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes('id="'+id+'"'),dir+' → '+id);
  }
});
