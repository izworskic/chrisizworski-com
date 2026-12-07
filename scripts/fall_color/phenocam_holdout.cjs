"use strict";
// Research only. Use measured GCC proxy outcomes at sites withheld from predictors.
// Not observed visitor-visible color, and not a replay of historic data arrival.
// Source IDs are candidates; only explicit DB ROI and qualified dates accepted.
const { _internal }=require("../../lib/fall-color/phenocam.js");
const fs=require("node:fs"),crypto=require("node:crypto");
const base="https://phenocam.nau.edu/data/archive/";
const candidates=["kempnrs","sanford","umbs","willowcreek","downerwoods","NEON.D05.STEI.DP1.00033","NEON.D05.TREE.DP1.00033","NEON.D05.UNDE.DP1.00033"];
const existing=new Set(["kempnrs","sanford"]);
const med=a=>{const s=[...a].sort((a,b)=>a-b);return s.length?(s[(s.length-1)>>1]+s[s.length>>1])/2:null;};
const doy=s=>{const t=Date.parse(s+"T00:00:00Z");return Number.isFinite(t)?Math.floor((t-Date.UTC(+s.slice(0,4),0,0))/86400000):NaN;};
const valid=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
async function get(site){
 const options=[1000,2000];let attempts=[];
 for(const roi of options){
  const url=base+site+"/ROI/"+site+"_DB_"+roi+"_1day.csv";
  try{
   const r=await fetch(url,{signal:AbortSignal.timeout(25000),headers:{"User-Agent":"chrisizworski.com offline phenology research"}});
   if(!r.ok){attempts.push({roi,status:r.status});continue;}
   const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>12*1024*1024)throw Error("size limit");
   const str=bytes.toString("utf8"),lines=str.split(/\r?\n/).filter(l=>l&&!l.startsWith("#"));
   const h=lines.shift()?.split(",").map(x=>x.trim().replace(/^"|"$/g,""))||[];
   const di=h.indexOf("date"),gi=h.indexOf("gcc_90"),ni=h.indexOf("image_count");
   if(di<0||gi<0){attempts.push({roi,status:"schema"});continue;}
   const groups=new Map();for(const line of lines){
    const p=line.split(",").map(x=>x.trim().replace(/^"|"$/g,"")),date=p[di],gcc=Number(p[gi]);
    if(!valid(date)||date>"2026-12-06"||!Number.isFinite(gcc)||gcc<=.2||gcc>=.6||(ni>=0&&Number(p[ni])<3))continue;
    const a=groups.get(date)||[];a.push({date,gcc,y:+date.slice(0,4),doy:doy(date)});groups.set(date,a);
   }
   const rows=[...groups.values()].filter(a=>a.length===1).map(a=>a[0]).sort((a,b)=>a.date.localeCompare(b.date));
   if(!rows.length){attempts.push({roi,status:"no rows"});continue;}
   return {site,roi,url,sha256:crypto.createHash("sha256").update(bytes).digest("hex"),rows,attempts,latest:rows.at(-1).date,quality:"DB ROI GCC90; provisional source; duplicate and invalid dates excluded"};
  }catch(e){attempts.push({roi,status:String(e.message).slice(0,160)});}
 }
 return {site,rows:[],attempts};
}
// A retrospective proxy outcome: first sustained (3 of 5 observed days) 50%
// summer-to-late-autumn GCC decline, with seasonal coverage and minimum amplitude.
function outcome(rows,y){
 const z=rows.filter(r=>r.y===y),summer=z.filter(r=>r.doy>=196&&r.doy<=227),fall=z.filter(r=>r.doy>=228&&r.doy<=320),late=z.filter(r=>r.doy>=298&&r.doy<=320);
 if(summer.length<15||fall.length<55||late.length<12)return null;
 const hi=med(summer.map(r=>r.gcc)),lo=med(late.map(r=>r.gcc));
 if(hi-lo<.025)return null;
 const mid=(hi+lo)/2;
 for(let i=0;i+4<fall.length;i++){const a=fall.slice(i,i+5);if(a[4].doy-a[0].doy<=7&&a[0].gcc<=mid&&a.filter(r=>r.gcc<=mid).length>=3)return a[0].doy;}
 return null;
}
function sourceShift(site,y,issue){
 // Keep only actual observations <= issue minus two days. Future years and later
 // current-season measurements must never influence the source offset.
 const rows=site.rows.filter(r=>r.y<y||(r.y===y&&r.doy<=issue-2));
 const recent=rows.filter(r=>r.y===y).at(-1);
 if(!recent||issue-recent.doy>14)return null;
 const o=_internal.offsetForSite(rows,issue,y);
 return Number.isFinite(o?.shift)?o.shift:null;
}
function evaluate(sites){
 const trials=[];
 for(const target of sites){
  const training=[];for(let y=2010;y<=2023;y++){const o=outcome(target.rows,y);if(o!==null)training.push(o);}
  if(training.length<4)continue;
  const baseline=med(training);
  for(let y=2024;y<=2026;y++){
   const observed=outcome(target.rows,y);if(observed===null)continue;
   for(const issue of [260,270,278]){
    if(observed<=issue)continue; // genuine future target
    const independent=sites.filter(s=>s.site!==target.site);
    const legacy=independent.filter(s=>existing.has(s.site)).map(s=>sourceShift(s,y,issue)).filter(Number.isFinite);
    const expanded=independent.map(s=>sourceShift(s,y,issue)).filter(Number.isFinite);
    trials.push({target:target.site,y,issue,lead:observed-issue,observed,baseline,legacy:baseline-(med(legacy)||0),expanded:baseline-(med(expanded)||0),legacyN:legacy.length,expandedN:expanded.length});
   }
  }
 }
 // Aggregate each held-out target/year equally so repeated issue dates do not inflate N.
 const groups=new Map();for(const r of trials){const key=r.target+":"+r.y;const a=groups.get(key)||[];a.push(r);groups.set(key,a);}
 const eligible=groups.size>=12&&new Set(trials.map(t=>t.target)).size>=3;
 const score=k=>{const vals=[...groups.values()].map(a=>a.reduce((s,r)=>s+Math.abs(r[k]-r.observed),0)/a.length);return vals.length?Math.round(vals.reduce((s,v)=>s+v,0)/vals.length*100)/100:null;};
 return {state:eligible?"EXPLORATORY_PROXY_ONLY":"INSUFFICIENT_EVIDENCE",targetSiteYears:groups.size,targetSites:new Set(trials.map(t=>t.target)).size,issueTrials:trials.length,legacyAnchored:trials.filter(t=>t.legacyN>0).length,expandedAnchored:trials.filter(t=>t.expandedN>0).length,maeDays:eligible?{climatology:score("baseline"),existingAnchors:score("legacy"),expandedAnchors:score("expanded")}:null,trials,forecastEligible:false};
}
async function main(){
 const sites=[];for(const id of candidates)sites.push(await get(id));
 const coverage=sites.map(({rows,...s})=>({...s,count:rows.length,qualifiedYears:[...new Set(rows.map(r=>r.y))].filter(y=>outcome(rows,y)!==null),liveCandidate:!!s.latest&&Date.parse("2026-12-06")-Date.parse(s.latest)<=14*86400000}));
 const benchmark=evaluate(sites.filter(s=>s.rows.length));
 const report={version:1,asOf:"2026-12-06",source:"PhenoCam provisional DB daily GCC90, not a measured leaf-color peak",rights:"Research-only; review site-specific acknowledgments and current fair-use terms before live adoption. https://phenocam.nau.edu/webcam/fairuse_statement/ ; https://doi.org/10.5194/essd-17-6531-2025",coverage,benchmark};
 fs.writeFileSync("phenocam-research.json",JSON.stringify(report,null,2));
 console.log(JSON.stringify({...report,benchmark:{...benchmark,trials:undefined}}));
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={outcome,sourceShift,evaluate};
