"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { verifyGitHubActionsToken, verifyEarningsToken, _internal } = require("../lib/gsc/github-actions-oidc");
const handler = require("../api/growth-command-center");
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format:"jwk" }), kid:"fixture" };
const repo = "izworskic/portfolio-analytics";
const workflow = repo + "/.github/workflows/collect.yml@refs/heads/main";
const audience = "https://chrisizworski.com/api/growth-command-center?view=earnings";
const sha = "a".repeat(40);
const encode = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
const now = Math.floor(Date.now()/1000);
function sign(changes={}) {
  const payload = { iss:_internal.ISSUER, aud:audience, iat:now, exp:now+300, nbf:now-1,
    sub:"repo:"+repo+":ref:refs/heads/main", repository:repo, repository_id:"1479316763",
    repository_owner:"izworskic", repository_owner_id:"46615230", repository_visibility:"private",
    workflow_ref:workflow, workflow_sha:sha, ref:"refs/heads/main", ref_type:"branch",
    runner_environment:"github-hosted", event_name:"schedule", sha, ...changes };
  const unsigned = encode({alg:"RS256",kid:jwk.kid})+"."+encode(payload);
  return unsigned+"."+crypto.sign("RSA-SHA256", Buffer.from(unsigned),privateKey).toString("base64url");
}
const keys = async (url, options) => {
  assert.equal(url,_internal.JWKS_URL);
  assert.equal(options.redirect,"error");
  return Response.json({keys:[jwk]});
};
test("private collector signatures are scoped to one repository, job, audience, main and recent issuance",async()=>{
  _internal.clearJwksCache();
  const opts = {fetchImpl:keys};
  for (const changes of [{},{event_name:"push",job_workflow_ref:workflow,job_workflow_sha:sha},
    {event_name:"workflow_dispatch",sub:"repo:izworskic@46615230/portfolio-analytics@1479316763:ref:refs/heads/main"}]) {
    assert.equal(await verifyEarningsToken(sign(changes),opts),true);
  }
  for(const changes of [{aud:[audience,"other"]},{aud:"https://chrisizworski.com/api/gsc-analytics"},
    {iss:"wrong"},{sub:"repo:"+repo+":pull_request"},{repository:"other"},{repository_id:1},
    {repository_owner:"wrong"},{repository_owner_id:1},{repository_visibility:"public"},{ref_type:"tag"},
    {ref:"refs/heads/other"},{runner_environment:"self-hosted"},{event_name:"pull_request_target"},
    {event_name:"pull_request"},{job_workflow_ref:workflow+"2"},{workflow_ref:undefined},
    {workflow_sha:"b".repeat(40)},{job_workflow_sha:"b".repeat(40)},{workflow_ref:"other"},
    {exp:now},{iat:now-200},{iat:now+40},{nbf:now+70},{exp:now+3600}]) {
    assert.equal(await verifyEarningsToken(sign(changes),opts),false,JSON.stringify(changes));
  }
  assert.equal(await verifyEarningsToken(sign().slice(0,-12)+"aaaa",opts),false);
  const gsc=sign({repository:"izworskic/chrisizworski-com",repository_id:"1305741696",repository_visibility:"public",
    job_workflow_ref:_internal.JOB_WORKFLOW_REF,aud:"https://chrisizworski.com/api/gsc-analytics"});
  assert.equal(await verifyGitHubActionsToken(gsc,opts),true);
  assert.equal(await verifyEarningsToken(gsc,opts),false);
  assert.equal(await verifyGitHubActionsToken(sign(),opts),false);
  _internal.clearJwksCache();
});

// All provider values here are synthetic. This test never calls a live service.
const env = {VERCEL_ENV:"production",GROWTH_ADSENSE_ACCOUNT:"pub-1234567890123456",
  GROWTH_ADSENSE_CLIENT_ID:"fixture-client",GROWTH_ADSENSE_CLIENT_SECRET:"fixture-secret",
  GROWTH_ADSENSE_REFRESH_TOKEN:"fixture-refresh",CRON_SECRET:"fixture-cron",GROWTH_AGENT_TOKEN:"z".repeat(50)};
function fixture(url) {
  const p = new URL(url).searchParams;
  const date = prefix => Object.fromEntries(["year","month","day"].map(k=>[k,Number(p.get(prefix+"."+k))]));
  const startDate=date("startDate"),endDate=date("endDate");
  const day=new Date(Date.UTC(endDate.year,endDate.month-1,endDate.day)).toISOString().slice(0,10);
  return { extra:"fixture-extra",startDate,endDate,totalMatchedRows:"1",headers:[
    {name:"DATE"},{name:"ESTIMATED_EARNINGS",currencyCode:"USD"},{name:"PAGE_VIEWS"},{name:"IMPRESSIONS"},{name:"CLICKS"}],
    rows:[{cells:[day,"0.00","3","4","0"].map(value=>({value,extra:"fixture-extra"}))}] };
}
function fakeGoogle(calls,edit=x=>x) {
  return async(url,opts)=>{
    assert.equal(opts.redirect,"error");
    if(url===_internal.JWKS_URL)return keys(url,opts);
    calls.push(url);
    if (url==="https://oauth2.googleapis.com/token") {
      assert.equal(opts.body.get("refresh_token"),env.GROWTH_ADSENSE_REFRESH_TOKEN);
      return Response.json({access_token:"fixture-access"});
    }
    assert.equal(opts.headers.authorization,"Bearer fixture-access");
    const u = new URL(url);
    assert.equal(u.origin,"https://adsense.googleapis.com");
    assert.equal(u.searchParams.get("reportingTimeZone"),"GOOGLE_TIME_ZONE");
    assert.equal(u.searchParams.get("filters"),"OWNED_SITE_DOMAIN_NAME==chrisizworski.com");
    assert.deepEqual(u.searchParams.getAll("dimensions"),["DATE"]);
    assert.deepEqual(u.searchParams.getAll("metrics"),["ESTIMATED_EARNINGS","PAGE_VIEWS","IMPRESSIONS","CLICKS"]);
    return Response.json(edit(fixture(url)));
  };
}
test("fixed Pacific window across DST and refusal of ambiguous provider responses",async()=>{
  const {archiveEarnings}=await import("../lib/growth/auto-ingest.mjs");
  const options={env,now:new Date("2026-03-10T06:30:00Z"),fetchImpl:fakeGoogle([])};
  const result=await archiveEarnings(58,options);
  assert.deepEqual(result.endDate,{year:2026,month:3,day:8});
  assert.deepEqual(result.startDate,{year:2026,month:1,day:10});
  assert.doesNotMatch(JSON.stringify(result),/fixture/);
  for(const n of [55,71,59.5])await assert.rejects(archiveEarnings(n,options));
  for(const edit of [r=>{r.rows[0].cells[2].value="fixture";},r=>{r.rows[0].cells[0].value="2030-01-01";},
    r=>{r.headers[1].currencyCode="EUR";},r=>{r.warnings=["warning"];},r=>{r.totalMatchedRows="2";},
    r=>{r.startDate={};},r=>{r.rows.push(r.rows[0]);r.totalMatchedRows="2";}]) {
    await assert.rejects(archiveEarnings(58,{...options,fetchImpl:fakeGoogle([],r=>{edit(r);return r;})}));
  }
});
test("earnings POST blocks other credentials, never caches and never returns upstream secrets",async()=>{
  const saved={...process.env}, originalFetch=global.fetch, calls=[];
  const run=async(auth,days="58",method="POST")=>{
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;}};
    await handler({method,headers:{authorization:auth,"x-report-days":days},query:{view:"earnings"}},res);
    assert.match(res.headers["Cache-Control"],/no-store/);
    assert.match(res.headers["X-Robots-Tag"],/noindex/);
    assert.doesNotMatch(JSON.stringify(res.body),/fixture|pub-|Bearer/);
    return res.code;
  };
  try {
    Object.assign(process.env,env);
    global.fetch=fakeGoogle(calls);
    const auth="Bearer "+sign();
    process.env.VERCEL_ENV="preview";
    assert.equal(await run(auth),401);
    process.env.VERCEL_ENV="production";
    for (const header of ["","Basic fixture","Bearer fixture-cron","Bearer "+env.GROWTH_AGENT_TOKEN]) assert.equal(await run(header),401);
    assert.equal(await run(auth,"58","GET"),405);
    assert.equal(await run(auth,"71"),400);
    assert.equal(calls.length,0);
    assert.equal(await run(auth),200);
    assert.equal(calls.length,2);
    global.fetch=async()=>{throw Error("fixture-provider-detail");};
    assert.equal(await run(auth),502);
  } finally {
    _internal.clearJwksCache();
    global.fetch=originalFetch;
    for(const key of Object.keys(env))delete process.env[key];
    Object.assign(process.env,saved);
  }
});
