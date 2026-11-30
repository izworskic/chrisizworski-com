"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {buildCommercialScorecard,shippingPaths} = require("../lib/growth/commercial-scorecard");
const p = "https://chrisizworski.com/duluth-canal-park/";
const now = new Date("2026-11-30T12:00:00Z");
// Synthetic fixtures only. No real site figures.
function snapshot() {
  const window = {start:"2026-11-01",end:"2026-11-28",prevStart:"2026-10-04",prevEnd:"2026-10-31"};
  const reportWindow = {startDate:window.start,endDate:window.end};
  return {generatedAt:"2026-11-30T11:00:00Z",window,status:{gsc:{state:"ok"},ga4:{state:"ok"},adsense:{state:"ok",pageAttribution:"available"}},sources:{
    gsc:{records:[{page:p,clicks:12,impressions:300,position:8}]},
    previous:{records:[{page:p,clicks:8,impressions:200,position:9}]},
    ga4:{reportWindow,partialExport:false,records:[{page:p,views:50,sessions:40,activeUsers:300,returningUsers:60}]},
    adsense:{reportWindow,sitewide:false,partialAttribution:false,records:[{page:p,earnings:2.5}]}
  }};
}
const row = snap => buildCommercialScorecard(snap,now).rows.find(r=>r.path==="/duluth-canal-park/");
test("matched private scorecard reports per-page evidence but never assumes handoffs or reliability",()=>{
  const s=snapshot(), r=row(s);
  assert.equal(r.search.ctrPercent.value,4); assert.equal(r.clickChange.value,4);
  assert.equal(r.returningSharePercent.value,20);assert.equal(r.adRevenueUsd.value,2.5);
  assert.equal(r.ownedToolHandoffs.value,null);assert.equal(r.reliability.value,null);
  assert.equal(buildCommercialScorecard(s,now).rows.length,shippingPaths.length+2);
  assert.equal(buildCommercialScorecard(s,now).rows.find(x=>x.path==="/soo-locks/").search.clicks.value,null);
});
test("stale, mismatched, capped, duplicate and under-sampled data cannot become a measured metric",()=>{
  let s=snapshot();s.generatedAt="2026-11-20T12:00:00Z";assert.equal(row(s).search.clicks.value,null);
  s=snapshot();s.window.prevEnd="2026-10-30";assert.equal(row(s).clickChange.value,null);
  s=snapshot();s.sources.ga4.reportWindow={startDate:"2026-10-01",endDate:"2026-10-28"};assert.equal(row(s).views.value,null);
  s=snapshot();s.sources.ga4.records[0].activeUsers=100;assert.equal(row(s).returningSharePercent.value,null);
  s=snapshot();s.sources.ga4.records[0].returningUsers=null;assert.equal(row(s).returningUsers.value,null);
  s=snapshot();s.status.adsense.pageAttribution="partial";assert.equal(row(s).adRevenueUsd.value,null);
  s=snapshot();s.sources.gsc.records.push({...s.sources.gsc.records[0]});assert.equal(row(s).search.clicks.value,null);
  s=snapshot();s.sources.gsc.records[0].clicks=0;assert.equal(row(s).search.clicks.value,0);
});


test("covered-destination handoffs require the exact scope, status and matching window",()=>{
  const s=snapshot();
  s.sources.ga4.records[0].ownedToolHandoffs=7;
  assert.equal(row(s).ownedToolHandoffs.value,null);
  s.sources.ga4.commercialMetrics={scope:"shipping-owned-destination-ids-v1",reportWindow:{...s.sources.ga4.reportWindow},status:{handoffs:{state:"ok"}}};
  assert.equal(row(s).ownedToolHandoffs.value,7);
  s.sources.ga4.commercialMetrics.status.handoffs.state="unavailable";
  assert.equal(row(s).ownedToolHandoffs.value,null);
  s.sources.ga4.commercialMetrics.status.handoffs.state="ok";
  s.sources.ga4.commercialMetrics.reportWindow.endDate="2026-11-27";
  assert.equal(row(s).ownedToolHandoffs.value,null);
});
