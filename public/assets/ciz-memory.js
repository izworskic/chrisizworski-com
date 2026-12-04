((r,f)=>{'use strict';const a=f();if(typeof module==='object'&&module.exports)module.exports=a;else r.CizMemory=a;})(typeof self!=='undefined'?self:this,()=>{
'use strict';
const KEY_RE=/^ciz:[a-z0-9-]+:[a-z0-9-]+:v\d+$/,BAD=new Set(['__proto__','constructor','prototype']);
const dNorm=s=>String(s||'').trim().toLowerCase(),validIso=s=>typeof s==='string'&&s.length<=40&&Number.isFinite(Date.parse(s))?s:null;
const cleanBaseline=b=>{
 if(!b||typeof b!=='object'||Array.isArray(b))return null;
 const o={};let n=0;
 for(const k of Object.keys(b)){
  if(n>=16)break;
  const v=b[k];
  if(BAD.has(k)||k.length>48)continue;
  if(v===null||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v))){o[k]=v;n++;}
  else if(typeof v==='string'){o[k]=v.length>200?v.slice(0,200):v;n++;}
 }
 return n?o:null;
};
const cfg=(o={})=>{
 if(o&&o._c)return o;
 const n=Number.isInteger(o.maxItems)?Math.min(10,Math.max(1,o.maxItems)):5,L=Number.isInteger(o.maxIdLength)&&o.maxIdLength>0?o.maxIdLength:64,B=Number.isInteger(o.maxBytes)&&o.maxBytes>0?o.maxBytes:32768,fn=typeof o.normalizeId==='function'?o.normalizeId:dNorm;
 let A=null;if(o.validIds!=null){A=new Set();o.validIds.forEach(v=>{const x=fn(v);if(x)A.add(x);});}
 return {_c:1,n,L,B,fn,A};
};
const cid=(r,c)=>{if(r==null)return '';const s=c.fn(r);return !s||s.length>c.L||(c.A&&!c.A.has(s))?'':s;};
const san=(l,c)=>{
 if(!Array.isArray(l))return [];
 const S=new Set(),O=[];
 for(let i=0;i<l.length&&O.length<c.n;i++){
  const x=l[i],id=x&&typeof x==='object'?cid(x.id,c):'';
  if(id&&!S.has(id)){S.add(id);O.push({id,savedAt:validIso(x.savedAt),lastCheckedAt:validIso(x.lastCheckedAt),baseline:cleanBaseline(x.baseline)});}
 }
 return O;
};
const parse=(r,o)=>{const c=cfg(o);if(typeof r!=='string'||!r||r.length>c.B)return [];try{return san(JSON.parse(r),c);}catch(_){return [];}};
const add=(l,id,now,b,o)=>{
 const c=cfg(o),C=san(l,c),k=cid(id,c);if(!k)return C;
 const t=validIso(now),bl=cleanBaseline(b),i=C.findIndex(x=>x.id===k);
 if(i>=0){const p=C[i];return [{id:p.id,savedAt:p.savedAt,lastCheckedAt:p.lastCheckedAt!==null?p.lastCheckedAt:t,baseline:p.baseline!==null?p.baseline:bl},...C.filter((_,j)=>j!==i)].slice(0,c.n);}
 return [{id:k,savedAt:t,lastCheckedAt:t,baseline:bl},...C].slice(0,c.n);
};
const remove=(l,id,o)=>{const c=cfg(o),k=c.fn(id);return san(l,c).filter(x=>x.id!==k);};
const has=(l,id,o)=>{const c=cfg(o),k=c.fn(id);return san(l,c).some(x=>x.id===k);};
const markChecked=(l,id,t,b,o)=>{const c=cfg(o),C=san(l,c),k=c.fn(id),v=validIso(t);return !k||!v?C:C.map(x=>x.id!==k?x:{id:x.id,savedAt:x.savedAt,lastCheckedAt:v,baseline:b===undefined?x.baseline:cleanBaseline(b)});};
function createSavedList(o){
 if(!o||typeof o.key!=='string'||!KEY_RE.test(o.key))throw Error('Invalid key');
 const key=o.key,c=cfg(o);let mem=[],fail=false,st=null;
 try{st='storage'in o?o.storage:(typeof window!=='undefined'?window.localStorage:null);}catch(_){st=null;}
 const rm=()=>{try{st.removeItem(key);}catch(_){}};
 function read(){
  if(!st||fail)return mem.slice();
  try{
   const r=st.getItem(key);
   if(r==null)return fail?mem.slice():(mem=[]);
   if(typeof r!=='string'||r.length>c.B){rm();fail=false;return mem=[];}
   let p;try{p=JSON.parse(r);}catch(_){p=null;}
   if(!Array.isArray(p)){rm();fail=false;return mem=[];}
   fail=false;return (mem=san(p,c)).slice();
  }catch(_){return mem.slice();}
 }
 function write(l){
  const C=san(l,c);let j=C.length?JSON.stringify(C):'';
  while(C.length&&j.length>c.B){C.pop();j=C.length?JSON.stringify(C):'';}
  mem=C.slice();if(!st)return {ok:false,list:C};
  try{if(!C.length)st.removeItem(key);else st.setItem(key,j);fail=false;return {ok:true,list:C};}
  catch(_){fail=true;return {ok:false,list:C};}
 }
 return {
  key,parse:r=>parse(r,c),add:(l,i,n,b)=>add(l,i,n,b,c),remove:(l,i)=>remove(l,i,c),has:(l,i)=>has(l,i,c),
  markChecked:(l,i,t,b)=>markChecked(l,i,t,b,c),read,write,
  save:(i,n,b)=>write(add(read(),i,n,b,c)).list,forget:i=>write(remove(read(),i,c)).list,
  clear:()=>write([]).list,recordCheck:(i,t,b)=>write(markChecked(read(),i,t,b,c)).list,
  subscribe(fn){
   if(typeof fn!=='function'||typeof window==='undefined'||!window.addEventListener)return ()=>{};
   const h=e=>{if(!e||e.key===null||e.key===key){fail=false;fn(read());}};
   window.addEventListener('storage',h);return ()=>window.removeEventListener('storage',h);
  }
 };
}
return {KEY_RE,validIso,cleanBaseline,parse,add,remove,has,markChecked,createSavedList};
});
