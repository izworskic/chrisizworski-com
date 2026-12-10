'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/shorefeel-us.js');
const {JULY_FIXTURE_DATE}=require('../lib/shorefeel/july-fixture.js');
function response(){return {statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(x){this.body=x;return x;}};}
const previous=process.env.VERCEL_ENV;
test('preview map fixture is deterministic and shows only verified beach-level water',async()=>{
 process.env.VERCEL_ENV='preview';
 const res=response();
 await handler({method:'GET',query:{ids:'epa:MI000340,epa:MI000290,ca:agawa-bay',fixtureDate:JULY_FIXTURE_DATE}},res);
 assert.equal(res.statusCode,200);assert.equal(res.body.mode,'map');
 assert.equal(res.body.generatedAt,new Date(JULY_FIXTURE_DATE).toISOString());assert.equal(res.headers['X-ShoreFeel-Fixture-Date'],JULY_FIXTURE_DATE);
 const [grand,bay,agawa]=res.body.results;
 assert.deepEqual([grand.id,bay.id,agawa.id],['epa:MI000340','epa:MI000290','ca:agawa-bay']);
 for(const row of res.body.results){assert.equal(row.fixture,true);assert.deepEqual(row.hours,[]);assert.equal(row.swimStatus,'unknown');}
 assert.equal(grand.water.tempF,67.5);assert.equal(grand.water.waterbody,'Lake Michigan');
 assert.equal(grand.water.waterbodyVerified,true);assert.equal(bay.water,null);assert.equal(agawa.water,null);
});
test('preview detail fixture preserves ECCC upcoming status and visit hours',async()=>{
 process.env.VERCEL_ENV='preview';
 const res=response();
 await handler({method:'GET',query:{id:'ca:inverhuron-provincial-park',fixtureDate:JULY_FIXTURE_DATE}},res);
 assert.equal(res.statusCode,200);assert.equal(res.body.mode,'detail');
 const row=res.body.results[0];
 assert.equal(row.provider,'ECCC');assert.equal(row.status,'upcoming');assert.equal(row.feelsLikeF,78);
 assert.equal(row.validAt,'2026-07-15T13:00:00Z');assert.ok(Date.parse(row.validUntil)>Date.parse(JULY_FIXTURE_DATE));
 assert.equal(row.hours.length,2);assert.equal(row.fixture,true);
});
test('production ignores the historical fixture parameter',async()=>{
 const previousNode=process.env.NODE_ENV;
 process.env.VERCEL_ENV='production';process.env.NODE_ENV='production';
 const res=response();
 await handler({method:'GET',query:{beach:'not-a-real-beach',fixtureDate:JULY_FIXTURE_DATE}},res);
 assert.equal(res.statusCode,400);
 assert.match(res.body.error,/curated Great Lakes list/);
 if(previousNode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previousNode;
});
test('api/shorefeel.js uses the fixed July clock only in preview or tests',()=>{
 const lakeApi=require('../api/shorefeel.js');
 process.env.VERCEL_ENV='preview';
 assert.equal(lakeApi.requestNow({query:{fixtureDate:JULY_FIXTURE_DATE}}).toISOString(),new Date(JULY_FIXTURE_DATE).toISOString());
 process.env.VERCEL_ENV='production';
 assert.notEqual(lakeApi.requestNow({query:{fixtureDate:JULY_FIXTURE_DATE}}).toISOString(),new Date(JULY_FIXTURE_DATE).toISOString());
});
test.after(()=>{if(previous===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previous;});
