"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {paths, metrics, readPeriod, withinPageUrlWindow, collectRecoveryYield, buildRecoverySummary} = require("../lib/growth/adsense-recovery.js");
// All figures below are synthetic test inputs, not publisher measurements.
const current={startDate:"2026-11-01",endDate:"2026-11-28"};
const header=["PAGE_URL",...metrics];
const row=(url,e="2",v="100",r="200",m="150",i="120")=>({cells:[url,e,v,r,m,i].map(value=>({value}))});
const report=(rows, extra={})=>({index:n=>header.indexOf(n),data:{rows,totalMatchedRows:String(rows.length),...extra}});
const snap=(recoveryYield)=>({generatedAt:"2026-11-30T12:00:00Z",window:{start:current.startDate,end:current.endDate},
  status:{adsense:{state:"ok"}},sources:{adsense:{recoveryYield}}});
const now=new Date("2026-11-30T13:00:00Z");
test("current cohort aggregates only exact owned paths, strips URL queries and computes weighted ratios",async()=>{
  const seen=[];
  const result=await collectRecoveryYield({window:current,now,request:async opts=>{
    seen.push(opts);
    return report([row("https://chrisizworski.com/soo-locks/?x=synthetic"),row("http://www.chrisizworski.com/soo-locks","3","50","100","50","40"),
      row("https://chrisizworski.com.evil.example/soo-locks/"),row("https://chrisizworski.com/soo-locks/other/")]);
  }});
  assert.equal(seen.length,1);
  assert.equal(seen[0].limit,10000);
  assert.deepEqual(seen[0].dimensions,["PAGE_URL"]);
  assert.deepEqual(seen[0].metrics,metrics);
  const out=buildRecoverySummary(snap(result),now);
  assert.deepEqual(out.rows.map(r=>r.path),paths);
  assert.equal(out.rows[0].current.earnings,5);
  assert.equal(out.rows[0].current.requests,300);
  assert.equal(out.rows[0].current.coverage,200/300);
  assert.equal(out.rows[0].current.requestRpm,5/300*1000);
  assert.equal(out.rows[0].current.impressionsPer1000Pageviews,160/150*1000);
  assert.equal(out.rows[1].current.state,"not-measured");
  assert.equal(out.comparison.state,"not-measured");
  assert.ok(!JSON.stringify(out).includes("?x="));
});
test("zero denominators, invalid counts, duplicate rows, warnings and truncation cannot masquerade as measured",async()=>{
  const url="https://chrisizworski.com/soo-locks/";
  assert.equal(readPeriod(report([row(url),row(url)])).rows[0].state,"not-measured");
  assert.equal(readPeriod(report([row(url,"2","100","5","6")])).rows[0].state,"not-measured");
  assert.equal(readPeriod(report([row(url,"2","","200")])).rows[0].state,"not-measured");
  assert.equal(readPeriod(report([row(url)],{totalMatchedRows:"2"})).state,"not-measured");
  assert.equal(readPeriod(report([row(url)],{warnings:["partial"]})).state,"not-measured");
  const result=await collectRecoveryYield({window:current,now,request:async()=>report([row(url,"0","0","0","0","0")])});
  const out=buildRecoverySummary(snap(result),now).rows[0].current;
  assert.equal(out.state,"measured");
  assert.equal(out.coverage,null);
  assert.equal(out.requestRpm,null);
  assert.equal(out.pageRpm,null);
});
test("only a finalized 28-day window inside the last 30 days is queried; stale and mismatched snapshots fail closed",async()=>{
  assert.equal(withinPageUrlWindow(current,now),true);
  assert.equal(withinPageUrlWindow({startDate:"2026-10-01",endDate:"2026-10-28"},now),false);
  assert.equal(withinPageUrlWindow({startDate:"2026-11-02",endDate:"2026-11-28"},now),false);
  let calls=0;
  const old=await collectRecoveryYield({window:{startDate:"2026-10-01",endDate:"2026-10-28"},now,request:async()=>{calls++;return report([])}});
  assert.equal(calls,0);
  assert.equal(old.state,"not-measured");
  const result=await collectRecoveryYield({window:current,now,request:async()=>report([row("https://chrisizworski.com/soo-locks/")])});
  assert.equal(buildRecoverySummary(snap(result),new Date("2026-12-03T00:00:00Z")).rows[0].current.state,"not-measured");
  const mismatched={...result,window:{startDate:"2026-10-01",endDate:"2026-10-28"}};
  assert.equal(buildRecoverySummary(snap(mismatched),now).rows[0].current.state,"not-measured");
});
test("optional recovery report failure does not break existing site earnings or page attribution",async()=>{
  const {collectAdsense}=await import("../lib/growth/auto-ingest.mjs");
  const seen=[];
  const out=await collectAdsense({
    env:{GROWTH_ADSENSE_ACCOUNT:"pub-1234567890123456",GROWTH_ADSENSE_CLIENT_ID:"synthetic",
      GROWTH_ADSENSE_CLIENT_SECRET:"synthetic",GROWTH_ADSENSE_REFRESH_TOKEN:"synthetic"},
    window:current,now,tokenProvider:async()=>"synthetic-token",
    fetchImpl:async url=>{
      const u=new URL(url);seen.push(u);
      if(u.searchParams.getAll("metrics").includes("AD_REQUESTS"))return {ok:false,status:400,json:async()=>({})};
      const dim=u.searchParams.get("dimensions");
      const metricsRequested=u.searchParams.getAll("metrics");
      const data=dim==="DATE"
        ? {headers:[{name:"DATE"},{name:"ESTIMATED_EARNINGS",currencyCode:"USD"},{name:"PAGE_VIEWS"}],
            totalMatchedRows:"1",rows:[{cells:[current.startDate,"2","100"].map(value=>({value}))}]}
        : {headers:[{name:"PAGE_URL"},{name:"ESTIMATED_EARNINGS",currencyCode:"USD"},{name:"PAGE_VIEWS"}],
            totalMatchedRows:"1",rows:[{cells:["https://chrisizworski.com/soo-locks/","2","100"].map(value=>({value}))}]};
      assert.ok(metricsRequested.length>0);
      return {ok:true,json:async()=>data};
    }
  });
  assert.equal(out.total,2);
  assert.equal(out.records.length,1);
  assert.equal(out.records[0].earnings,2);
  assert.equal(out.recoveryYield.state,"not-measured");
  assert.equal(seen.length,3);
  assert.ok(seen.every(u=>u.searchParams.get("filters")==="OWNED_SITE_DOMAIN_NAME==chrisizworski.com"));
});
