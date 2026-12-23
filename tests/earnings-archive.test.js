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

function advertisingFixture(url) {
  const query = new URL(url).searchParams;
  const [dimension] = query.getAll("dimensions");
  const metrics = query.getAll("metrics");
  const values = {OWNED_SITE_DOMAIN_NAME:"chrisizworski.com", PAGE_URL:"https://chrisizworski.com/soo-locks/",
    URL_CHANNEL_NAME:"chrisizworski.com/soo-locks", AD_PLACEMENT_NAME:"Auto ads",
    AD_FORMAT_CODE:"ON_PAGE", PLATFORM_TYPE_CODE:"HighEndMobile", ESTIMATED_EARNINGS:"1.20", IMPRESSIONS:"12",
    PAGE_VIEWS:"6", AD_REQUESTS:"20", MATCHED_AD_REQUESTS:"13", ACTIVE_VIEW_MEASURABILITY:"0.93",
    ACTIVE_VIEW_VIEWABILITY:"0.6", ACTIVE_VIEW_TIME:"2500"};
  const headers=[...query.getAll("dimensions"),...metrics].map(name=>name==="ESTIMATED_EARNINGS"?{name,currencyCode:"USD"}:{name});
  const row = headers.map(({name})=>({value:values[name],extra:"fixture-detail"}));
  const rows=[{cells:row}];
  if (dimension === "PAGE_URL") {
    for (const s of ["https://chrisizworski.com/soo-locks/?token=fixture","https://elsewhere.example/soo-locks/",
      "https://chrisizworski.com/not-a-public-tool/","https://user@chrisizworski.com/soo-locks/"]) {
      rows.push({cells:[{value:s},...row.slice(1)]});
    }
  }
  return {...fixture(url), headers, rows, totalMatchedRows:String(rows.length)};
}

function adGoogle(calls, edit=r=>r) {
  return async (url,opts) => {
    if (url===_internal.JWKS_URL) return keys(url,opts);
    if (url==="https://oauth2.googleapis.com/token") return Response.json({access_token:"fixture-access"});
    const u = new URL(url);
    calls.push({url:u,opts});
    const r = edit(advertisingFixture(url),u.searchParams);
    return r instanceof Response ? r : Response.json(r);
  };
}

test("production POST offers one fixed aggregate profile behind the existing collector gate",async()=>{
  const saved={...process.env}, savedFetch=global.fetch,calls=[];
  const invoke=async (profile, token="Bearer "+sign(), days="58")=>{
    const res={headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;}};
    await handler({query:{view:"earnings",filters:"ignored"},method:"POST",headers:{
      authorization:token,"x-report-profile":profile,"x-report-days":days}},res);
    assert.match(res.headers["Cache-Control"],/no-store/);
    assert.doesNotMatch(JSON.stringify(res.body),/fixture|pub-|Bearer|https:|elsewhere|not-a-public/);
    return res;
  };
  try {
    Object.assign(process.env,env,{GROWTH_ADSENSE_PAGE_BREAKDOWN:"on"});
    global.fetch=adGoogle(calls);
    assert.equal((await invoke("advertising-v1","Bearer wrong")).code,401);
    assert.equal((await invoke("other")).code,400);
    assert.equal((await invoke("advertising-v1",undefined,"56")).code,400);
    assert.equal(calls.length,0);
    const res=await invoke("advertising-v1");
    assert.equal(res.code,200);
    // Two extra channel reports only while the first fully tracked day
    // falls inside (but does not start) the current 28-day window.
    const {current28,prior28}=res.body.windows;
    const sampling=current28.startDate < "2026-12-17" && current28.endDate >= "2026-12-17";
    assert.equal(calls.length,sampling?15:13);
    assert.equal(calls.filter(c=>c.url.searchParams.get("dimensions")==="URL_CHANNEL_NAME").length,sampling?6:4);
    assert.equal(Boolean(current28.channelSample),sampling);
    assert.equal(prior28.channelSample,undefined);
    for (const {url,opts} of calls) {
      assert.equal(url.origin,"https://adsense.googleapis.com");
      assert.equal(opts.redirect,"error");
      assert.equal(opts.headers.authorization,"Bearer fixture-access");
      assert.equal(url.searchParams.get("reportingTimeZone"),"GOOGLE_TIME_ZONE");
      const filters=url.searchParams.get("dimensions")==="PAGE_URL"
        ? ["DOMAIN_NAME==chrisizworski.com","PRODUCT_CODE==AFC"]
        : ["OWNED_SITE_DOMAIN_NAME==chrisizworski.com"];
      if (url.searchParams.get("dimensions")==="URL_CHANNEL_NAME") {
        const scopes=url.searchParams.getAll("filters");
        assert.equal(scopes.length,1);
        const names=scopes[0].split(",");
        assert.equal(new Set(names).size,9);
        assert.ok(names.every(n=>/^URL_CHANNEL_NAME==chrisizworski\.com(?:\/[a-z0-9-]+)*$/.test(n)));
        assert.equal(url.searchParams.get("languageCode"),"en");
      } else assert.deepEqual(url.searchParams.getAll("filters"),filters);
      assert.equal(url.searchParams.get("currencyCode"),"USD");
    }
    assert.deepEqual(current28.reports.pages.rows.map(r=>r.key),["/soo-locks/"]);
    assert.equal(prior28.reports.pages.status,"outside_retention");
    assert.equal(current28.reports.formats.rows[0].ACTIVE_VIEW_TIME,"2500");
    assert.equal(prior28.reports.devices.rows[0].PAGE_VIEWS,"6");
    assert.equal(prior28.reports.coverage.status,"reported");
  } finally {
    _internal.clearJwksCache();
    global.fetch=savedFetch;
    for(const key of [...Object.keys(env),"GROWTH_ADSENSE_PAGE_BREAKDOWN"])delete process.env[key];
    Object.assign(process.env,saved);
  }
});

test("independent projections reject date, metric, warning, truncation and duplicate faults",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  const now=new Date("2026-03-10T06:30:00Z");
  for (const edit of [
    r=>{r.headers[1].currencyCode="EUR";}, r=>{r.warnings=["fixture"];}, r=>{r.totalMatchedRows="2";},
    r=>{r.endDate={};},r=>{r.rows[0].cells[1].value="NaN";},r=>{r.rows[0].cells[0].value="not/a/code";},
    r=>{r.rows[0].cells.at(-2).value="1.01";}, r=>{r.rows.push(r.rows[0]);r.totalMatchedRows="2";}
  ]) {
    const result=await archiveAdvertising(59,{env,now,fetchImpl:adGoogle([],r=>{
      if(r.headers[0].name==="AD_FORMAT_CODE")edit(r);
      return r;
    })});
    assert.equal(result.windows.current28.endDate,"2026-03-05");
    assert.equal(result.windows.current28.reports.pages.status,"outside_retention");
    assert.deepEqual(result.windows.current28.reports.formats,{status:"unavailable"});
    assert.equal(result.windows.current28.reports.visibility.status,"reported");
  }
  const r=await archiveAdvertising(58,{env:{...env,GROWTH_ADSENSE_PAGE_BREAKDOWN:"off"},now,
    fetchImpl:adGoogle([], (raw,q)=>q.get("dimensions")==="AD_FORMAT_CODE" && q.getAll("metrics").includes("ACTIVE_VIEW_TIME")
      ? Response.json({error:"fixture"},{status:400}) : raw)});
  assert.deepEqual(r.windows.current28.reports.formats.rows,[{key:"ON_PAGE",ESTIMATED_EARNINGS:"1.20",IMPRESSIONS:"12"}]);
  assert.equal(r.windows.current28.reports.pages.status,"disabled");
});

test("a rejected page window stays unavailable beside a separately dated comparison", async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  const now=new Date("2026-03-10T06:30:00Z"), calls=[];
  const fetchImpl=adGoogle(calls,(r,q)=>{
    if (q.get("dimensions")==="PAGE_URL" && r.startDate.day===7)
      r.warnings=["fixture-sensitive-warning"];
    return r;
  });
  const result=await archiveAdvertising(58,{env,now,fetchImpl});
  const {current28,prior28}=result.windows;
  assert.deepEqual(current28.reports.pages,{status:"unavailable",reason:"provider_warning"});
  assert.equal(current28.startDate,"2026-02-07");
  assert.equal(current28.pageSample.startDate,"2026-02-14");
  assert.equal(current28.pageSample.endDate,"2026-03-06");
  assert.equal(current28.pageSample.pages.rows[0].key,"/soo-locks/");
  assert.equal(current28.pageSample.visibility.status,"reported");
  assert.equal(prior28.pageSample,undefined);
  for (const {url} of calls.filter(c=>c.url.searchParams.get("dimensions")==="PAGE_URL"))
    assert.deepEqual(url.searchParams.getAll("filters"),["DOMAIN_NAME==chrisizworski.com","PRODUCT_CODE==AFC"]);
  assert.doesNotMatch(JSON.stringify(result),/fixture|https:|Bearer|pub-/);
});

test("no fallback for disabled, quota, permission or obsolete windows and no raw diagnostics",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  const now=new Date("2026-12-16T12:00:00Z");
  for(const [days,off,code] of [[58,true,0],[65,false,0],[58,false,403],[58,false,429],[58,false,400]]) {
    const calls=[];
    const fetchImpl=adGoogle(calls,(r,q)=>q.get("dimensions")==="PAGE_URL"
      ? Response.json({error:"fixture"},{status:code||400}) : r);
    const result=await archiveAdvertising(days,{env:{...env,GROWTH_ADSENSE_PAGE_BREAKDOWN:off?"off":"on"},now,fetchImpl});
    const {current28,prior28}=result.windows;
    assert.equal(prior28.pageSample,undefined);
    if (code===400) {
      assert.deepEqual(current28.pageSample.pages,{status:"unavailable",reason:"request_rejected"});
      assert.equal(calls.filter(c=>c.url.searchParams.get("dimensions")==="PAGE_URL").length,8);
    }
    else assert.equal(current28.pageSample,undefined);
    if(!code)assert.equal(calls.filter(c=>c.url.searchParams.get("dimensions")==="PAGE_URL").length,0);
    assert.doesNotMatch(JSON.stringify(result),/fixture|Bearer|pub-|https:/);
  }
});

test("repeated page rejection retries a closed HTTPS cohort, preserves AFC and validates results",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  const now=new Date("2026-12-16T12:00:00Z");
  for (const second of [400,403,429]) {
    const calls=[];
    const fetchImpl=adGoogle(calls,(r,q)=>{
      if (q.get("dimensions")!=="PAGE_URL" || q.get("filters").startsWith("PAGE_URL==")) return r;
      return Response.json({error:"fixture-private"},{status:q.getAll("metrics").includes("ACTIVE_VIEW_TIME")?400:second});
    });
    const result=await archiveAdvertising(58,{env,now,fetchImpl});
    const page=calls.map(c=>c.url.searchParams).filter(q=>q.get("dimensions")==="PAGE_URL");
    assert.equal(page.length,second===400?3:2);
    for (const q of page) {
      const filters=q.getAll("filters");
      assert.equal(filters.length,2);
      assert.equal(filters[1],"PRODUCT_CODE==AFC");
      if (q!==page[2]) assert.equal(filters[0],"DOMAIN_NAME==chrisizworski.com");
      else {
        const urls=filters[0].split(",");
        assert.ok(urls.includes("PAGE_URL==https://chrisizworski.com/soo-locks/"));
        assert.ok(urls.length<=64 && urls.every(u=>/^PAGE_URL==https:\/\/chrisizworski\.com\/(?:[a-z0-9-]+\/)+$/.test(u)));
        assert.deepEqual(q.getAll("metrics"),page[0].getAll("metrics"));
      }
    }
    const pages=result.windows.current28.reports.pages;
    if(second===400) assert.deepEqual(pages.rows.map(row=>row.key),["/soo-locks/"]);
    else assert.equal(pages.reason,second===403?"permission":"rate_limit");
    assert.doesNotMatch(JSON.stringify(result),/fixture|https:|Bearer|pub-/);
  }
});

test("an exact URL retry stops both windows on a transport or authorization failure",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  for (const status of [401,403,429,503,null]) {
    const calls=[];
    const fetchImpl=adGoogle(calls,(r,q)=>{
      if (q.get("dimensions")!=="PAGE_URL") return r;
      if (!q.get("filters").startsWith("PAGE_URL==")) return Response.json({},{status:400});
      if (status===null) throw new Error("fixture-private");
      return Response.json({error:"fixture-private"},{status});
    });
    const {windows}=await archiveAdvertising(58,{env,now:new Date("2026-12-16T12:00:00Z"),fetchImpl});
    assert.equal(calls.filter(c=>c.url.searchParams.get("dimensions")==="PAGE_URL").length,3);
    assert.equal(windows.current28.pageSample,undefined);
    assert.equal(windows.current28.reports.pages.reason,
      status===429?"rate_limit":[401,403].includes(status)?"permission":"unavailable");
    assert.doesNotMatch(JSON.stringify(windows),/fixture-private/);
  }
});

test("missing page rows and count with validated headers means no evidence, never a zero",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  for (const empty of [undefined,[]]) {
    const calls=[];
    const fetchImpl=adGoogle(calls,(r,q)=>{
      if (["PAGE_URL","AD_FORMAT_CODE"].includes(q.get("dimensions"))) {
        delete r.totalMatchedRows;
        r.rows=empty;
      }
      return r;
    });
    const {windows}=await archiveAdvertising(58,{env,now:new Date("2026-12-16T12:00:00Z"),fetchImpl});
    assert.deepEqual(windows.current28.reports.pages,{status:"empty"});
    assert.deepEqual(windows.current28.reports.formats,{status:"unavailable"});
    assert.equal(windows.current28.pageSample,undefined);
    assert.equal(calls.filter(c=>c.url.searchParams.get("dimensions")==="PAGE_URL").length,1);
  }
});

test("reject all incomplete rows and require independently validated URL scope or dated sample",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  for (const recovery of ["cohort","sample","never","denied"]) {
    const calls=[];
    const fetchImpl=adGoogle(calls,(r,q)=>{
      if (q.get("dimensions")!=="PAGE_URL") return r;
      const exact=q.get("filters").startsWith("PAGE_URL==");
      if (exact && recovery==="denied") return Response.json({},{status:403});
      if ((recovery==="cohort" && exact) || (recovery==="sample" && r.startDate.day===23)) return r;
      r.rows[0].cells[1].value="98765.4321";
      if (exact) r.totalMatchedRows="17";
      else delete r.totalMatchedRows;
      return r;
    });
    const {windows}=await archiveAdvertising(58,{env,now:new Date("2026-12-16T12:00:00Z"),fetchImpl});
    const {reports,pageSample}=windows.current28;
    assert.doesNotMatch(JSON.stringify(windows),/98765\.4321|fixture|https:/);
    assert.ok(calls.filter(c=>c.url.searchParams.get("dimensions")==="PAGE_URL").length<=4);
    if (recovery==="cohort") {
      assert.equal(reports.pages.rows[0].ESTIMATED_EARNINGS,"1.20");
      assert.equal(pageSample,undefined);
    } else if (recovery==="denied") {
      assert.deepEqual(reports.pages,{status:"unavailable",reason:"permission"});
      assert.equal(pageSample,undefined);
    } else {
      assert.deepEqual(reports.pages,{status:"unavailable",reason:"row_count"});
      assert.equal(pageSample.startDate,"2026-11-23");
      assert.equal(pageSample.endDate,"2026-12-13");
      if (recovery==="sample") {
        assert.equal(pageSample.pages.rows[0].ESTIMATED_EARNINGS,"1.20");
        assert.equal(pageSample.visibility.status,"reported");
      } else assert.deepEqual(pageSample.pages,{status:"unavailable",reason:"row_count"});
    }
  }
});

test("channel totals and format splits project fixed prefixes only, independently of pages",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  const now=new Date("2026-12-16T12:00:00Z");
  const calls=[];
  const result=await archiveAdvertising(58,{env,now,fetchImpl:adGoogle(calls,(r,q)=>{
    if(q.get("dimensions")!=="URL_CHANNEL_NAME")return r;
    for (const name of ["chrisizworski.com","other.example/soo-locks",
      "chrisizworski.com/soo-locks?fixture","chrisizworski.com/another-tool","chrisizworski.com.evil/soo-locks"]) {
      r.rows.push({cells:[{value:name},...r.rows[0].cells.slice(1)]});
    }
    if(q.getAll("dimensions").length===4) {
      for (const column of [1,2,3]) {
        const item=structuredClone(r.rows[0]);
        item.cells[column].value="SECRET";
        r.rows.push(item);
      }
    }
    r.totalMatchedRows=String(r.rows.length);
    return r;
  })});
  for (const {reports} of Object.values(result.windows)) {
    assert.deepEqual(reports.channels.rows.map(x=>x.key),["/soo-locks/","/"]);
    assert.equal(reports.channels.rows[0].PAGE_VIEWS,"6");
    const segments=reports.channelSegments.rows;
    assert.equal(segments.length,2);
    assert.equal(segments[0].method,"auto");
    assert.equal(segments[0].device,"HighEndMobile");
    assert.equal(segments[0].format,"ON_PAGE");
    assert.equal(segments[0].ACTIVE_VIEW_VIEWABILITY,"0.6");
    assert.equal(segments[0].PAGE_VIEWS,undefined);
  }
  assert.doesNotMatch(JSON.stringify(result),/SECRET|evil|another-tool|fixture|example|Bearer|pub-/);
  const off=[];
  await archiveAdvertising(58,{env:{...env,GROWTH_ADSENSE_PAGE_BREAKDOWN:"off"},now,fetchImpl:adGoogle(off)});
  assert.ok(!off.some(c=>c.url.searchParams.has("dimensions","URL_CHANNEL_NAME")));
});

test("channel failures remain isolated, scope stays fixed and a reduced split never implies Auto ads",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  const now=new Date("2026-12-16T12:00:00Z");
  for(const bad of ["duplicate","count","headers","currency","dates","warning",400,403,429]) {
    const calls=[];
    const res=await archiveAdvertising(58,{env,now,fetchImpl:adGoogle(calls,(r,q)=>{
      if(q.get("dimensions")!=="URL_CHANNEL_NAME" || q.getAll("dimensions").length!==4)return r;
      if (bad==="duplicate") { r.rows.push(r.rows[0]); r.totalMatchedRows="2"; }
      if (bad==="count") r.totalMatchedRows="3";
      if (bad==="headers") r.headers.reverse();
      if (bad==="currency") r.headers[4].currencyCode="EUR";
      if (bad==="dates") r.endDate.day=0;
      if (bad==="warning") r.warnings=["fixture"];
      if (typeof bad==="number") return Response.json({error:"fixture"},{status:bad});
      return r;
    })});
    const {channels,channelSegments,visibility}=res.windows.current28.reports;
    assert.equal(channels.status,"reported");
    assert.equal(visibility.status,"reported");
    const splits=calls.map(c=>c.url.searchParams).filter(q=>q.getAll("dimensions").length>1);
    assert.ok(splits.every(q=>q.get("filters")==="OWNED_SITE_DOMAIN_NAME==chrisizworski.com" ||
       q.get("filters").startsWith("URL_CHANNEL_NAME==chrisizworski.com,")));
    if (bad===400 || bad==="warning") {
      assert.equal(channelSegments.rows[0].method,"all");
      assert.equal(splits.length,6);
    } else {
      assert.equal(channelSegments.status,"unavailable");
      assert.equal(splits.length,2);
    }
  }
});

test("temporary channel comparison uses only fully tracked days and expires at the first full window",async()=>{
  const {archiveAdvertising}=await import("../lib/growth/auto-ingest.mjs");
  for(const [day,end] of [["2026-12-19",null],["2026-12-20","2026-12-17"],
     ["2027-01-15","2027-01-12"],["2027-01-16",null]]) {
    const calls=[];
    const {windows}=await archiveAdvertising(58,{env,now:new Date(day+"T12:00:00Z"),fetchImpl:adGoogle(calls)});
    assert.equal(windows.prior28.channelSample,undefined);
    const sample=windows.current28.channelSample;
    if(end) {
      assert.equal(sample.startDate,"2026-12-17");
      assert.equal(sample.endDate,end);
      assert.equal(sample.channels.status,"reported");
      assert.equal(sample.channelSegments.status,"reported");
    } else assert.equal(sample,undefined);
    assert.equal(calls.filter(c=>c.url.searchParams.get("dimensions")==="URL_CHANNEL_NAME").length,end?6:4);
  }
});
