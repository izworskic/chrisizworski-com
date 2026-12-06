#!/usr/bin/env node
"use strict";
// Explicit offline evidence run; no schedule, deployment integration or runtime consumer.
const fs=require("node:fs/promises"), path=require("node:path"), crypto=require("node:crypto");
const {REGIONS}=require("../lib/fall-color/regions");
const {planNrt,inspectIndex}=require("../lib/fall-color/viirs-qualification");
const LIMIT=160*1024*1024, INDEX_LIMIT=8*1024*1024;
async function readBounded(response,limit,onChunk){
 const declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error("size-limit");
 if(!response.body)throw Error("missing-body");
 let size=0;
 for await(const chunk of response.body){
  size+=chunk.length;
  if(size>limit)throw Error("size-limit");
  await onChunk(chunk);
 }
 if(!size)throw Error("empty-body");
 return size;
}
async function lookup(entry,token){
 try{
  const origin=new URL(entry.index).origin;
  if(!["https://nrt3.modaps.eosdis.nasa.gov","https://nrt4.modaps.eosdis.nasa.gov"].includes(origin))throw Error("unapproved-host");
  // NASA documents machine-readable directory listings using the .json suffix.
  const url=entry.index.replace(/\/$/,"")+".json";
  const headers=token?{Authorization:"Bearer "+token,Accept:"application/json"}:{Accept:"application/json"};
  const r=await fetch(url,{headers,redirect:"error",signal:AbortSignal.timeout(30000)});
  if(!r.ok)return {status:"INDEX_HTTP_ERROR",http:r.status,pixelEvidence:false};
  const chunks=[];
  await readBounded(r,INDEX_LIMIT,chunk=>chunks.push(Buffer.from(chunk)));
  const j=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const rows=Array.isArray(j)?j:j.content;
  if(!Array.isArray(rows))return {status:"INDEX_SCHEMA_UNKNOWN",pixelEvidence:false};
  const hits=rows.filter(x=>x&&x.name===entry.filename);
  const sizes=hits.map(x=>Number(x.size));
  return {status:hits.length===1&&sizes[0]>0?"LISTED":hits.length>1?"AMBIGUOUS":"NOT_LISTED",filename:entry.filename,downloadUrl:hits.length===1&&sizes[0]>0?entry.index+entry.filename:null,pixelEvidence:false,indexEntries:rows.length,matchingTileNames:rows.filter(x=>typeof x?.name==="string"&&x.name.includes("."+entry.tile+".")).slice(0,4).map(x=>x.name.replace(/[^A-Za-z0-9._-]/g,"").slice(0,150))};
 }catch{return {status:"INDEX_UNAVAILABLE_OR_INVALID_JSON",pixelEvidence:false};}
}
async function retrieve(entry,listing,dir,token){
 if(listing.status!=="LISTED")return {status:"NOT_ATTEMPTED",reason:"not-listed"};
 const filename=path.join(dir,entry.filename),temporary=filename+".partial";
 // Refuse to overwrite prior bytes, even if a later provider revision exists.
 try{await fs.access(filename);return {status:"NOT_ATTEMPTED",reason:"already-present"};}catch(e){if(e.code!=="ENOENT")throw e;}
 let file,created=false;
 try{
  file=await fs.open(temporary,"wx");created=true;
  // Use the official LANCE content API, not the browser archive route.
  let url=new URL(entry.index+entry.filename);
  url.pathname=url.pathname.replace(/^\/archive\//,"/api/v2/content/archives/");
  const allowed=new Set(["https://nrt3.modaps.eosdis.nasa.gov","https://nrt4.modaps.eosdis.nasa.gov"]);
  const signal=AbortSignal.timeout(180000);
  let r;
  for(let i=0;i<4;i++){
   if(!allowed.has(url.origin)||url.username||url.password)return {status:"REDIRECT_BLOCKED"};
   r=await fetch(url,{headers:{Authorization:"Bearer "+token},redirect:"manual",signal});
   if(![301,302,303,307,308].includes(r.status))break;
   const next=r.headers.get("location");
   await r.body?.cancel();
   if(!next)return {status:"REDIRECT_MISSING_LOCATION",http:r.status};
   const target=new URL(next,url);
   if(!allowed.has(target.origin))return {status:"REDIRECT_BLOCKED",http:r.status,redirectHost:target.hostname};
   if(i===3)return {status:"REDIRECT_LIMIT",http:r.status};
   url=target;
  }
  if(!r.ok)return {status:"DOWNLOAD_HTTP_ERROR",http:r.status};
  const hash=crypto.createHash("sha256");let prefix=Buffer.alloc(0);
  const bytes=await readBounded(r,LIMIT,async chunk=>{
   hash.update(chunk);
   if(prefix.length<8)prefix=Buffer.concat([prefix,Buffer.from(chunk)]).subarray(0,8);
   await file.writeFile(chunk);
  });
  if(!prefix.equals(Buffer.from([137,72,68,70,13,10,26,10])))return {status:"INVALID_HDF5_SIGNATURE"};
  await file.sync();await file.close();file=null;
  await fs.link(temporary,filename);
  return {status:"BYTES_RETRIEVED",filename:entry.filename,bytes,sha256:hash.digest("hex"),retrievedAt:new Date().toISOString(),etag:r.headers.get("etag"),pixelEvidence:false};
 }catch(e){return {status:"DOWNLOAD_UNAVAILABLE",errorKind:e?.name==="TimeoutError"?"timeout":e?.name==="TypeError"?"transport":"local-or-transfer"};}
 finally{if(file)await file.close().catch(()=>{});if(created)await fs.unlink(temporary).catch(()=>{});}
}
async function main(){
 const [day,dir,flag,...rest]=process.argv.slice(2);
 if(!day||!dir||rest.length||(flag&&flag!=="--download"))throw Error("usage: node scripts/qualify-fall-color-viirs.cjs YYYY-MM-DD LOCAL_OUTPUT_DIR [--download]");
 const download=flag==="--download",token=process.env.EARTHDATA_TOKEN;
 if(download&&!token)throw Error("EARTHDATA_TOKEN is required for explicit download");
 const entries=planNrt(day,REGIONS);
 await fs.mkdir(dir,{recursive:true});
 const results=[];
 // At most four downloads, sequential, no retries.
 for(const entry of entries){
  // Lookup each exact candidate independently; bounded, at most four requests.
  let selected=entry;
  let listing=await lookup(entry,token);
  const primary={status:listing.status,http:listing.http??null};
  // NASA documents nrt3 and nrt4 as standalone systems. Never forward a token to an arbitrary host.
  if(listing.status!=="LISTED"){
   const backup={...entry,index:entry.index.replace("https://nrt3.modaps.eosdis.nasa.gov/","https://nrt4.modaps.eosdis.nasa.gov/")};
   selected=backup; listing=await lookup(backup,token);
  }
  const downloadResult=download?await retrieve(selected,listing,dir,token):{status:"NOT_ATTEMPTED"};
  results.push({...selected,primary,listing,download:downloadResult});
  // Only allowlisted status fields; never print authorization headers, response bodies or tokens.
  console.log(JSON.stringify({product:entry.product,tile:entry.tile,nominalDate:entry.nominalDate,indexHost:new URL(selected.index).hostname,primary,listing:listing.status,indexHttp:listing.http??null,indexEntries:listing.indexEntries??null,matchingTileNames:listing.matchingTileNames??[],download:downloadResult.status,downloadHttp:downloadResult.http??null,redirectHost:downloadResult.redirectHost??null,errorKind:downloadResult.errorKind??null,bytes:downloadResult.bytes??null,sha256:downloadResult.sha256??null}));
 }
 const output={schema:"fall-color-viirs-qualification-v1",generatedAt:new Date().toISOString(),nominalDate:day,scope:"anchor tiles only; not calibrated or extracted",results};
 const stamp=new Date().toISOString().replace(/[:.]/g,"-");
 const report=path.join(dir,"viirs-"+day+"-"+stamp+".json");
 await fs.writeFile(report,JSON.stringify(output,null,2)+"\n",{flag:"wx"});
 console.log(JSON.stringify({report,listed:results.filter(r=>r.listing.status==="LISTED").length,retrieved:results.filter(r=>r.download.status==="BYTES_RETRIEVED").length,pixelEvidence:false}));
 if(results.some(r=>r.listing.status!=="LISTED"||(download&&r.download.status!=="BYTES_RETRIEVED")))process.exitCode=2;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={readBounded};
