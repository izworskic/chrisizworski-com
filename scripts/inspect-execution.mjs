#!/usr/bin/env node
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { assess } from "./execution-reliability.mjs";
import { collectExecution, formatExecution } from "./execution-snapshot.mjs";
const repo = "izworskic/chrisizworski-com";
const maxBytes=16*1024*1024;
const exec=promisify(execFile);
async function ghApi(path) {
  const {stdout}=await exec("gh",["api","--method","GET","repos/"+repo+path],{encoding:"utf8",timeout:30000,maxBuffer:maxBytes});
  return JSON.parse(stdout);
}
async function directApi(path) {
  // Fixed GitHub origin and repository; never follow redirects with credentials.
  const token=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;
  if(!token) throw Error("No existing authorized token");
  const response=await fetch("https://api.github.com/repos/"+repo+path,{
    method:"GET",redirect:"error",signal:AbortSignal.timeout(30000),
    headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}
  });
  if(!response.ok||!response.body) throw Error("GitHub read failed");
  const chunks=[];let length=0;
  for await(const chunk of response.body){length+=chunk.length;if(length>maxBytes)throw Error("Oversized response");chunks.push(chunk)}
  return JSON.parse(Buffer.concat(chunks,length).toString("utf8"));
}
let brief=false;
try {
  const [mode,arg,...flags]=process.argv.slice(2);
  brief=flags.includes("--brief");
  const direct=flags.includes("--api");
  if(new Set(flags).size!==flags.length||flags.some(f=>!["--brief","--api"].includes(f))||!arg||!(mode==="--pr"&&/^[1-9][0-9]{0,8}$/.test(arg)||mode==="--snapshot"&&!direct)) throw Error("Usage: --pr NUMBER [--brief] [--api] | --snapshot FILE [--brief]");
  const s=mode==="--pr"?await collectExecution(direct?directApi:ghApi,repo,Number(arg)):JSON.parse(readFileSync(arg,"utf8"));
  const report=assess(s);
  report.input=mode==="--pr"?"live-github-read":"offline-untrusted-snapshot";
  report.observedAt=new Date().toISOString();
  console.log(formatExecution(report,brief));
  if(["UNKNOWN","BLOCKED","BASE_DRIFT","CI_FAILED"].includes(report.phase))process.exitCode=2;
} catch {
  // Never echo subprocess stderr, response bodies, credentials or arbitrary file content.
  console.log(formatExecution({version:1,phase:"UNKNOWN",mergeAuthorized:false,nextAction:"Check GitHub access, arguments and collection completeness. If gh is unavailable, use --api with an existing authorized token or equivalent authorized connector evidence. No release claim."},brief));
  process.exitCode=2;
}
