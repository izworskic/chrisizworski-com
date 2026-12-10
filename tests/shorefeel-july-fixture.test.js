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
 assert.equal(row.hours.length,3);assert.equal(row.fixture,true);
});
test('Grand Haven fixture separates warmest, calmest and synthesized best-balance hours',async()=>{
 process.env.VERCEL_ENV='preview';
 const res=response();
 await handler({method:'GET',query:{id:'epa:MI000340',fixtureDate:JULY_FIXTURE_DATE}},res);
 assert.equal(res.statusCode,200);
 const {plannerModel}=await import('../public/assets/shorefeel-day-planner.mjs');
 const row=res.body.results[0],model=plannerModel(row,Date.parse(JULY_FIXTURE_DATE));
 assert.equal(model.warmer.validAt,'2026-07-15T12:00:00.000Z');
 assert.equal(model.lighter.validAt,'2026-07-15T13:00:00.000Z');
 assert.equal(model.bestBalance.validAt,'2026-07-15T14:00:00.000Z');
 assert.equal(new Set([model.warmer.validAt,model.lighter.validAt,model.bestBalance.validAt]).size,3,
  'the synthetic fixture must distinguish both shortcuts from the combined recommendation');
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
test('api/shorefeel.js serves the exact July NOAA research snapshot only in preview/test mode',async()=>{
 const lakeApi=require('../api/shorefeel.js'),research=require('../research/shorefeel/noaa/2026-07-15-12z.json');
 const oldFetch=global.fetch,oldNode=process.env.NODE_ENV,oldEnv=process.env.VERCEL_ENV;
 let fetchCalls=0;global.fetch=async()=>{fetchCalls++;throw Error('live upstream must not be called by a static fixture');};
 try{
  process.env.VERCEL_ENV='preview';process.env.NODE_ENV='production';
  const req={method:'GET',query:{place:'saginaw-bay',lake:'huron',fixtureDate:JULY_FIXTURE_DATE}};
  const res=response();await lakeApi(req,res);
  assert.equal(res.statusCode,200);assert.equal(res.headers['X-ShoreFeel-Fixture-Date'],JULY_FIXTURE_DATE);
  assert.equal(res.headers['Cache-Control'],'no-store');assert.equal(fetchCalls,0);
  assert.equal(res.body.fixture.kind,'historical-research');assert.equal(res.body.fixture.synthetic,false);
  assert.equal(res.body.fixture.publicationAuthorized,false);
  assert.match(res.body.fixture.notice,/not intended for publication as a beach forecast/i);
  assert.deepEqual(res.body.research,research);
  assert.equal(res.body.research.calibratedBeachAirEstimateF,null);
  assert.equal(res.body.research.measuredBeachMinusInlandF,null);
  assert.equal(res.body.research.archiveAudit.accepted,4);
  assert.equal(lakeApi.requestNow(req).toISOString(),new Date(JULY_FIXTURE_DATE).toISOString());
  process.env.VERCEL_ENV='production';
  assert.equal(lakeApi.julyFixturePayload(req),null);
  assert.notEqual(lakeApi.requestNow(req).toISOString(),new Date(JULY_FIXTURE_DATE).toISOString());
 }finally{
  global.fetch=oldFetch;
  if(oldNode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldNode;
  if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;
 }
});

test('map-mode unavailable water card explicitly abstains and never substitutes a whole-lake mean',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const source=fs.readFileSync(path.resolve(__dirname,'../public/assets/shorefeel-cross-border-map.js'),'utf8');
 assert.match(source,/No qualified beach-water reading; swim status is not assessed/);
 assert.match(source,/No whole-lake average is substituted/);
});
test.after(()=>{if(previous===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=previous;});
