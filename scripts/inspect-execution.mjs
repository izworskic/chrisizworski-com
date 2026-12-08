#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { assess } from "./execution-reliability.mjs";
const repo = "izworskic/chrisizworski-com";
function api(path) {
  return JSON.parse(execFileSync("gh",["api","--method","GET","repos/"+repo+path],{encoding:"utf8",timeout:30000,maxBuffer:16*1024*1024,stdio:["ignore","pipe","pipe"]}));
}
function pr(raw) {
  if(raw.base?.repo?.full_name!==repo || raw.head?.repo?.full_name!==repo || raw.base?.ref!=="main") throw Error("Unexpected owning repository or fork.");
  return {repo,number:raw.number,head:raw.head.sha,base:raw.base.sha,branch:raw.head.ref,state:raw.state,merged:raw.merged,draft:raw.draft,mergeable:raw.mergeable,mergeCommit:raw.merge_commit_sha};
}
function bounded(path) {
  const rows=api(path+(path.includes("?")?"&":"?")+"per_page=100");
  if(!Array.isArray(rows)||rows.length>=100) throw Error("Incomplete or oversized API collection; inspect manually.");
  return rows;
}
function collect(n){
  const mainBefore=api("/commits/main").sha;
  const p=pr(api("/pulls/"+n));
  const c=api("/commits/"+p.head+"/check-runs?filter=latest&per_page=100");
  if(!Array.isArray(c.check_runs)||c.total_count!==c.check_runs.length||c.check_runs.length>=100) throw Error("Incomplete check collection.");
  const comments=bounded("/issues/"+n+"/comments").map(x=>({author:x.user?.login,body:x.body,url:x.html_url,edited:typeof x.updated_at==="string"&&x.updated_at!==x.created_at}));
  const openPRs=bounded("/pulls?state=open").map(x=>x.number);
  const recheck=pr(api("/pulls/"+n));
  const mainAfter=api("/commits/main").sha;
  return {complete:true,pr:p,recheck,mainBefore,mainAfter,checks:c.check_runs.map(x=>({name:x.name,head:x.head_sha,status:x.status,conclusion:x.conclusion,app:x.app?.slug})),comments,openPRs};
}
try {
  const [mode,arg,...rest]=process.argv.slice(2);
  if(rest.length||!arg||!(mode==="--pr"&&/^[1-9][0-9]{0,8}$/.test(arg)||mode==="--snapshot")) throw Error("Usage: node scripts/inspect-execution.mjs --pr NUMBER | --snapshot FILE");
  const s=mode==="--pr"?collect(Number(arg)):JSON.parse(readFileSync(arg,"utf8"));
  const report=assess(s);
  report.input=mode==="--pr"?"live-github-read":"offline-untrusted-snapshot";
  report.observedAt=new Date().toISOString();
  console.log(JSON.stringify(report,null,2));
  if(report.phase==="UNKNOWN"||report.phase==="BLOCKED"||report.phase==="BASE_DRIFT"||report.phase==="CI_FAILED")process.exitCode=2;
} catch {
  // Never echo gh stderr, response bodies, credentials or arbitrary file content.
  console.log(JSON.stringify({version:1,phase:"UNKNOWN",mergeAuthorized:false,nextAction:"Check gh access, arguments and collection completeness, then retry the same PR. No release claim."},null,2));
  process.exitCode=2;
}
