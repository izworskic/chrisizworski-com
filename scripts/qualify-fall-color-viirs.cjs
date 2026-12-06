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
async function runTransfer(url,output,token,probe=false){
 const {execFile}=require("node:child_process");
 const {promisify}=require("node:util");
 try{
  const args=[path.join(__dirname,"fall_color","viirs_transfer.py"),url,output];
  if(probe)args.push("--probe");
  const {stdout}=await promisify(execFile)("python3",args,{env:{...process.env,EARTHDATA_TOKEN:token},timeout:190000,maxBuffer:65536});
  return JSON.parse(stdout);
 }catch{return {status:"TRANSFER_HELPER_FAILURE"};}
}
async function retrieve(entry,listing,dir,token){
 if(listing.status!=="LISTED")return {status:"NOT_ATTEMPTED",reason:"not-listed"};
 const filename=path.join(dir,entry.filename);
 try{await fs.access(filename);return {status:"NOT_ATTEMPTED",reason:"already-present"};}catch(e){if(e.code!=="ENOENT")throw e;}
 const url=new URL(entry.index+entry.filename);
 // Use the exact direct archive URL documented by NASA for bearer-token downloads.
 return runTransfer(url.toString(),filename,token);
}
async function main(){
 const [day,dir,flag,...rest]=process.argv.slice(2);
 if(!day||!dir||rest.length||(flag&&flag!=="--download"))throw Error("usage: node scripts/qualify-fall-color-viirs.cjs YYYY-MM-DD LOCAL_OUTPUT_DIR [--download]");
 const download=flag==="--download",token=process.env.EARTHDATA_TOKEN?.trim();
 if(download&&token){
  const diagnostic={present:true,containsWhitespace:/\s/.test(token),hasBearerPrefix:/^Bearer\s/i.test(token),jwtShape:token.split(".").length===3,expiration:"unknown"};
  if(diagnostic.jwtShape){try{const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));if(Number.isFinite(claims.exp))diagnostic.expiration=claims.exp*1000<=Date.now()?"expired":"not-expired";}catch{diagnostic.jwtShape=false;}}
  console.log(JSON.stringify({credentialDiagnostic:diagnostic}));
 }
 if(download&&!token)throw Error("EARTHDATA_TOKEN is required for explicit download");
 const entries=planNrt(day,REGIONS);
 await fs.mkdir(dir,{recursive:true});
 const results=[];
 const credentialProbe=download?await runTransfer('https://nrt3.modaps.eosdis.nasa.gov/archive/geoMetaMODIS/README',path.join(dir,'probe-unused'),token,true):null;
 if(credentialProbe)console.log(JSON.stringify({credentialProbe}));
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
  console.log(JSON.stringify({product:entry.product,tile:entry.tile,nominalDate:entry.nominalDate,indexHost:new URL(selected.index).hostname,primary,listing:listing.status,indexHttp:listing.http??null,indexEntries:listing.indexEntries??null,matchingTileNames:listing.matchingTileNames??[],download:downloadResult.status,downloadHttp:downloadResult.http??null,redirectHost:downloadResult.redirectHost??null,errorKind:downloadResult.errorKind??null,trace:downloadResult.trace??[],bytes:downloadResult.bytes??null,sha256:downloadResult.sha256??null}));
 }
 const output={schema:"fall-color-viirs-qualification-v1",generatedAt:new Date().toISOString(),nominalDate:day,credentialProbe,scope:"anchor tiles only; not calibrated or extracted",results};
 const stamp=new Date().toISOString().replace(/[:.]/g,"-");
 const report=path.join(dir,"viirs-"+day+"-"+stamp+".json");
 await fs.writeFile(report,JSON.stringify(output,null,2)+"\n",{flag:"wx"});
 console.log(JSON.stringify({report,listed:results.filter(r=>r.listing.status==="LISTED").length,retrieved:results.filter(r=>r.download.status==="BYTES_RETRIEVED").length,pixelEvidence:false}));
 if(results.some(r=>r.listing.status!=="LISTED"||(download&&r.download.status!=="BYTES_RETRIEVED")))process.exitCode=2;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={readBounded};
