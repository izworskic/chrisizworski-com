"use strict";
const fs=require("node:fs"),path=require("node:path");
function assess(p,registry,exists,hub){
 const errors=[],ids=new Set(),routes=new Set(),w=p.weights;
 if(Object.keys(w).sort().join(",")!=="commercial,geography,integration,prediction,shared,visitor"||Object.values(w).some(x=>!Number.isFinite(x)||x<=0)||Object.values(w).reduce((a,b)=>a+b,0)!==100)errors.push("Invalid weights");
 if(!Number.isInteger(p.targets.june)||p.targets.june<=0)errors.push("Invalid geographic target");
 const shipping=registry.tools.filter(x=>x.cluster==="great-lakes-shipping"),route=x=>x.canonical.replace(/^https:\/\/chrisizworski\.com/,"");
 const m=hub.match(/const mapped=\[([^\]]*)\]/),s=hub.match(/const specialist=\{([^}]*)\}/);
 if(!m||!s)errors.push("Hub source format changed");
 const keys=new Set([...(m?.[1].match(/"[^"]+"/g)||[]).map(x=>x.slice(1,-1)),...Array.from((s?.[1]||"").matchAll(/([a-z][a-z-]*)\s*:/g),x=>x[1])]);
 for(const l of p.locations){
  if(ids.has(l.id)||routes.has(l.route))errors.push("Duplicate location "+l.id);ids.add(l.id);routes.add(l.route);
  const n=shipping.find(x=>x.id===l.id);if(!n||route(n)!==l.route)errors.push("Registry mismatch "+l.id);
  if(l.page!=="public"+l.route+"index.html"||!exists(l.page)||!l.next||!["forecast research","historical model","schedule","position"].includes(l.capability)||!l.evidence?.length||l.evidence.some(x=>!exists(x)))errors.push("Missing page or evidence "+l.id);
  for(const field of ["production","visitor","prediction","shared"]){const v=l[field];if(v!==null&&(!v||!["pass","fail"].includes(v.result)||!v.scope||!v.asOf||!v.evidence||!exists(v.evidence)))errors.push("Invalid receipt "+l.id+" "+field);}
 }
 for(const n of shipping)if(!ids.has(n.id)&&!p.support.some(x=>x.route===route(n)))errors.push("Unclassified shipping node "+n.id);
 for(const x of p.support)if(x.route?!exists("public"+x.route+"index.html"):!exists(x.evidence))errors.push("Missing support "+(x.route||x.name));
 const hk=p.locations.map(l=>l.hubKey).filter(Boolean);if(new Set(hk).size!==hk.length||hk.some(k=>!keys.has(k))||[...keys].some(k=>!hk.includes(k)))errors.push("Hub inventory mismatch");
 for(const c of p.candidates){if(ids.has(c.id)||!c.name||!c.region||!["candidate","qualified","deferred","rejected"].includes(c.state))errors.push("Invalid candidate "+c.id);ids.add(c.id);if(c.state==="qualified"&&["demand","rights","coverage","intent","viewpoint","season"].some(k=>typeof c.evidence?.[k]!=="string"||!exists(c.evidence[k])))errors.push("Missing qualification evidence "+c.id);}
 const qids=new Set();for(const q of p.queue){if(qids.has(q.id)||!["ready","blocked","claimed","done","deferred"].includes(q.state)||![q.impact,q.confidence,q.effort].every(x=>Number.isInteger(x)&&x>=1&&x<=5)||!q.evidence||!q.deliverable)errors.push("Invalid queue "+q.id);qids.add(q.id);}
 const n=p.locations.length,ratio=field=>n&&p.locations.every(l=>l[field]!==null)?p.locations.filter(l=>l[field]?.result==="pass").length/n:null;
 const score=(k,x)=>({weight:w[k],points:x===null?null:Math.round(w[k]*Math.max(0,Math.min(1,x))*100)/100});
 const dimensions={visitor:score("visitor",ratio("visitor")),geography:score("geography",n/p.targets.june),prediction:score("prediction",ratio("prediction")),shared:score("shared",ratio("shared")),commercial:score("commercial",null),integration:score("integration",n?hk.length/n:null)};
 const known=Object.values(dimensions).filter(x=>x.points!==null),knownPoints=Math.round(known.reduce((a,b)=>a+b.points,0)*100)/100,knownWeight=known.reduce((a,b)=>a+b.weight,0);
 const ready=p.queue.filter(q=>q.state==="ready").map(q=>({...q,priority:q.impact*q.confidence/q.effort})).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
 const capability={};for(const l of p.locations)capability[l.capability]=(capability[l.capability]||0)+1;
 return {errors,sourceLocations:n,productionVerified:p.locations.filter(l=>l.production?.result==="pass").length,productionUnknown:p.locations.filter(l=>l.production===null).length,hubLocations:hk.length,candidates:p.candidates.length,capability,dimensions,knownPoints,knownWeight,total:null,status:"partial-not-certified",ready,next:ready[0]?.id||null};
}
module.exports={assess};
if(require.main===module){const root=path.resolve(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8"),exists=p=>typeof p==="string"&&!path.isAbsolute(p)&&!p.split(/[\\/]/).includes("..")&&fs.existsSync(path.join(root,p));const result=assess(JSON.parse(read("docs/programs/great-lakes-maritime/portfolio.json")),JSON.parse(read("benchmarks/tool-network-registry.json")),exists,read("public/assets/freighters-waterways.js"));console.log(JSON.stringify(result,null,2));if(result.errors.length)process.exitCode=1;}
