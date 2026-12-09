"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {paths, metrics, readPeriod, collectRecoveryYield, buildRecoverySummary} = require("../lib/growth/adsense-recovery.js");
// All numbers below are synthetic test inputs, not publisher measurements.
const current={startDate:"2026-11-01",endDate:"2026-11-28"}, previous={startDate:"2026-10-04",endDate:"2026-10-31"};
const header=["PAGE_URL",...metrics];
const row=(url,e="2",v="100",r="200",m="150",i="120")=>({cells:[url,e,v,r,m,i].map(value=>({value}))});
const report=(rows, extra={})=>({index:n=>header.indexOf(n),data:{rows,totalMatchedRows:String(rows.length),...extra}});
const snap=(recoveryYield)=>({generatedAt:"2026-11-30T12:00:00Z",window:{start:current.startDate,end:current.endDate,
  prevStart:previous.startDate,prevEnd:previous.endDate},status:{adsense:{state:"ok"}},sources:{adsense:{recoveryYield}}});
const now=new Date("2026-11-30T13:00:00Z");
test("recovery cohort aggregates only exact owned paths, strips URL queries, computes weighted ratios",async()=>{
  const seen=[];
  const result=await collectRecoveryYield({current,previous,request:async opts=>{
    seen.push(opts);
    return report([row("https://chrisizworski.com/soo-locks/?x=synthetic"),row("http://www.chrisizworski.com/soo-locks","3","50","100","50","40"),
      row("https://chrisizworski.com.evil.example/soo-locks/"),row("https://chrisizworski.com/soo-locks/other/")]);
  }});
  assert.equal(seen.length,2);
  assert.ok(seen.every(x=>x.limit===10000 && x.dimensions.join()==="PAGE_URL" && x.metrics.join()===metrics.join()));
  const out=buildRecoverySummary(snap(result),now);
  assert.deepEqual(out.rows.map(r=>r.path),paths);
  assert.equal(out.rows[0].current.earnings,5);
  assert.equal(out.rows[0].current.requests,300);
  assert.equal(out.rows[0].current.coverage,200/300);
  assert.equal(out.rows[0].current.requestRpm,5/300*1000);
  assert.equal(out.rows[0].current.impressionsPer1000Pageviews,160/150*1000);
  assert.equal(out.rows[1].current.state,"not-measured");
  assert.ok(!JSON.stringify(out).includes("?x="));
});
test("zero denominators, invalid count, duplicate raw row, warnings and truncation cannot masquerade as measured",async()=>{
  const url="https://chrisizworski.com/soo-locks/";
  assert.equal(readPeriod(report([row(url),row(url)])).rows[0].state,"not-measured");
  assert.equal(readPeriod(report([row(url,"2","100","5","6")])).rows[0].state,"not-measured");
  assert.equal(readPeriod(report([row(url,"2","","200")])).rows[0].state,"not-measured");
  assert.equal(readPeriod(report([row(url)],{totalMatchedRows:"2"})).state,"not-measured");
  assert.equal(readPeriod(report([row(url)],{warnings:["partial"]})).state,"not-measured");
  const result=await collectRecoveryYield({current,previous,request:async()=>report([row(url,"0","0","0","0","0")])});
  const out=buildRecoverySummary(snap(result),now).rows[0].current;
  assert.equal(out.state,"measured");
  assert.equal(out.coverage,null);
  assert.equal(out.requestRpm,null);
  assert.equal(out.pageRpm,null);
});
test("unavailable prior report preserves current; stale and mismatched data are not measured",async()=>{
  const result=await collectRecoveryYield({current,previous,request:async opts=>{
    if(opts.window===previous)throw Error("synthetic failure");
    return report([row("https://chrisizworski.com/soo-locks/")]);
  }});
  const fresh=buildRecoverySummary(snap(result),now);
  assert.equal(fresh.rows[0].current.state,"measured");
  assert.equal(fresh.rows[0].previous.state,"not-measured");
  assert.equal(buildRecoverySummary(snap(result),new Date("2026-12-03T00:00:00Z")).rows[0].current.state,"not-measured");
  assert.equal(buildRecoverySummary(snap({...result,current:{...result.current,window:previous}}),now).rows[0].current.state,"not-measured");
  assert.equal(await collectRecoveryYield({current,previous:current,request:async()=>{throw Error("must not call")}}),null);
});
test("optional recovery report failures do not break existing site earnings or page attribution",async()=>{
  const {collectAdsense}=await import("../lib/growth/auto-ingest.mjs");
  const seen=[];
  const out=await collectAdsense({
    env:{GROWTH_ADSENSE_ACCOUNT:"pub-1234567890123456",GROWTH_ADSENSE_CLIENT_ID:"synthetic",
      GROWTH_ADSENSE_CLIENT_SECRET:"synthetic",GROWTH_ADSENSE_REFRESH_TOKEN:"synthetic"},
    window:current,previousWindow:previous,tokenProvider:async()=>"synthetic-token",
    fetchImpl:async url=>{
      const u=new URL(url);seen.push(u);
      if(u.searchParams.getAll("metrics").includes("AD_REQUESTS"))return {ok:false,status:400,json:async()=>({})};
      const dim=u.searchParams.get("dimensions");
      return {ok:true,json:async()=>({headers:[{name:dim},{name:"ESTIMATED_EARNINGS",currencyCode:"USD"},{name:"PAGE_VIEWS"}],
        totalMatchedRows:"1",rows:[{cells:[dim==="DATE"?current.startDate:"https://chrisizworski.com/soo-locks/","2","100"].map(value=>({value}))}]})};
    }
  });
  assert.equal(out.total,2);
  assert.equal(out.records.length,1);
  assert.equal(out.recoveryYield.current.state,"not-measured");
  assert.equal(out.recoveryYield.previous.state,"not-measured");
  assert.equal(seen.length,4);
  assert.ok(seen.every(u=>u.searchParams.get("filters")==="OWNED_SITE_DOMAIN_NAME==chrisizworski.com"));
});
