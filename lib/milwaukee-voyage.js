'use strict';
// Milwaukee only; optional crew-broadcast voyage field in the existing area response.
// AIS ETA carries no year. Position freshness is not voyage-message freshness.
const {utcMs}=require('./ais-movement');
const ALIASES=new Set(['MILWAUKEE','USMKE','US MKE','MILWAUKEE WI','MILWAUKEE WISCONSIN']),SOURCE=new Set(['aishub','aisstream']);
const norm=s=>typeof s==='string'?s.trim().toUpperCase().replace(/\s+/g,' '):'';
const destination=s=>ALIASES.has(norm(s));
function eta(raw,now){
 if(typeof raw!=='string'||!Number.isFinite(now))return null;
 const m=raw.trim().match(/^(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?:\s*(?:UTC|Z))?$/i);if(!m)return null;
 const [,mo,day,hour,minute]=m.map(Number);
 if(mo<1||mo>12||day<1||day>31||hour>23||minute>59)return null;
 const y=new Date(now).getUTCFullYear(),candidates=[];
 for(const year of [y,y+1]){const t=Date.UTC(year,mo-1,day,hour,minute),d=new Date(t);if(d.getUTCMonth()===mo-1&&d.getUTCDate()===day&&t>=now&&t-now<=7*86400000)candidates.push(t);}
 return candidates.length===1?{utc:new Date(candidates[0]).toISOString(),yearInferred:true,reportedAt:null}:null;
}
function attachMilwaukeeVoyage(raw,data,now){
 if(!Array.isArray(raw?.features)||!Array.isArray(data?.vessels))return data;
 const eligible=new Map(data.vessels.filter(v=>SOURCE.has(v.source)&&destination(v.destination)&&Number.isInteger(v.shipType)&&v.shipType>=70&&v.shipType<=89).map(v=>[v.mmsi,v])),groups=new Map();
 for(const f of raw.features){const p=f?.properties||{},v=eligible.get(String(p.mmsi??f?.id??''));if(!v||f?.type!=='Feature'||f.geometry?.type!=='Point'||!Array.isArray(f.geometry.coordinates)||!SOURCE.has(p.source)||utcMs(p.seen)!==utcMs(v.seen)||f.geometry.coordinates[0]!==v.lon||f.geometry.coordinates[1]!==v.lat)continue;const g=groups.get(v.mmsi)||[];g.push(p);groups.set(v.mmsi,g);}
 for(const v of eligible.values()){const g=groups.get(v.mmsi)||[];if(!g.length||g.some(p=>!destination(p.destination)||norm(p.destination)!==norm(v.destination)||p.source!==v.source))continue;
  const values=g.map(p=>eta(p.eta,now));if(values.some(x=>!x)||new Set(values.map(x=>x.utc)).size!==1)continue;v.reportedEta=values[0];
 }
 return data;
}
module.exports={eta,attachMilwaukeeVoyage,destination};
