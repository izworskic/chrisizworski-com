// Candidate advisory; no writes, approval, deployment or release certification.
export function assess(s) {
  const fail=(why)=>({version:1,phase:"UNKNOWN",nextAction:"Re-read authoritative GitHub evidence; do not claim a pass or merge.",blockers:[why],mergeAuthorized:false});
  const sha=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x);
  if(!s||s.complete!==true||!s.pr||!s.recheck||!Array.isArray(s.checks)||!Array.isArray(s.comments)||!Array.isArray(s.openPRs))return fail("Incomplete evidence.");
  const p=s.pr, q=s.recheck;
  if(typeof p.repo!=="string"||!Number.isInteger(p.number)||p.number<1||!sha(p.head)||!sha(p.base)||!["open","closed"].includes(p.state)||typeof p.merged!=="boolean"||!sha(s.mainBefore)||!sha(s.mainAfter))return fail("Malformed PR identity.");
  if(q.repo!==p.repo||q.number!==p.number||q.head!==p.head||q.base!==p.base||q.state!==p.state||q.merged!==p.merged||q.draft!==p.draft||q.mergeable!==p.mergeable||q.branch!==p.branch||q.mergeCommit!==p.mergeCommit||s.mainBefore!==s.mainAfter)return fail("Head, base, main or PR state changed during collection.");
  const out={version:1,repo:p.repo,pr:p.number,head:p.head,base:p.base,branch:p.branch??null,phase:"UNKNOWN",nextAction:"",blockers:[],mergeAuthorized:false,review:"NOT_VERIFIED",requiredChecks:{},evidence:{pr:`https://github.com/${p.repo}/pull/${p.number}`,checks:`https://github.com/${p.repo}/commit/${p.head}/checks`},openPRCount:s.openPRs.length};
  function stop(phase,action,why){out.phase=phase;out.nextAction=action;if(why)out.blockers.push(why);return out}
  if(p.merged){if(p.state!=="closed"||!sha(p.mergeCommit))return fail("Missing merged commit.");out.mergeCommit=p.mergeCommit;return stop("POST_MERGE","Verify exact merged revision, deployment or documented no-deploy scope, public behavior and Sentinel evidence where applicable.","Merge does not prove deployment or production acceptance.")}
  if(p.state==="closed")return stop("CLOSED","Reconcile closed PR with owner; do not reopen automatically.");
  if(p.base!==s.mainAfter)return stop("BASE_DRIFT","Reconcile the historical PR base with current main; verify merge-base and exact-head CI evidence before proceeding.","PR base differs from current main; no automatic rebase or merge.");
  if(p.draft===true)return stop("DRAFT","Complete candidate preparation and request owner-appropriate review.");
  if(p.mergeable!==true)return stop("BLOCKED","Refresh mergeability and reconcile conflicts before continuing.","Mergeability unknown or false.");
  const required=["verify","public-audit / build-and-audit","protect-existing-winners"];
  const groups=new Map();
  for(const c of s.checks){if(!c||typeof c.name!=="string"||typeof c.app!=="string"||c.head!==p.head||!["queued","in_progress","completed","waiting","requested","pending"].includes(c.status))return fail("Malformed, stale or unsupported check evidence.");const k=c.app+":"+c.name;const a=groups.get(k)||[];a.push(c);groups.set(k,a)}
  for(const name of required){const a=groups.get("github-actions:"+name)||[];out.requiredChecks[name]=a.length===1&&a[0].status==="completed"?a[0].conclusion??"UNKNOWN":a.length===1?a[0].status:a.length===0?"MISSING":"AMBIGUOUS"}
  if([...groups.values()].some(a=>a.length>1))return stop("BLOCKED","Inspect duplicate check runs and identify authoritative attempt.","Ambiguous repeated checks; no automatic selection.");
  const bad=s.checks.filter(c=>c.status==="completed"&&!["success","skipped","neutral"].includes(c.conclusion));
  if(bad.length)return stop("CI_FAILED","Inspect failed/cancelled check evidence; repair or retry within existing authority.",bad.map(c=>c.name+":"+c.conclusion).join(", "));
  if(required.some(n=>["MISSING","AMBIGUOUS","skipped","neutral","UNKNOWN"].includes(out.requiredChecks[n])))return stop("BLOCKED","Resolve missing, skipped or ambiguous required checks.","Core verification must conclude success.");
  if(s.checks.some(c=>c.status!=="completed")||required.some(n=>out.requiredChecks[n]!=="success"))return stop("CI_PENDING","Re-read the same PR and exact-head checks; do not create a duplicate PR.");
  const summaries=s.comments.filter(c=>c&&c.author==="chatgpt-codex-connector[bot]"&&typeof c.body==="string"&&c.body.includes("<!-- codex-pull-request-review-summary -->"));
  if(summaries.length===1){const match=summaries[0].body.match(/<!-- codex-review-state:v1 (\{[^\n]*\}) -->/);try{const review=match&&JSON.parse(match[1]).code_review;if(review?.commit_sha===p.head&&review.status==="completed"){out.review=review.has_any_findings===false&&review.has_unresolved_findings===false?"EXACT_HEAD_NO_FINDINGS":review.has_unresolved_findings===true?"UNRESOLVED_FINDINGS":"NOT_VERIFIED";if(out.review!=="NOT_VERIFIED")out.evidence.review=summaries[0].url??null}else if(review?.commit_sha===p.head&&review.status==="running")out.review="RUNNING";else if(review?.commit_sha&&review.commit_sha!==p.head)out.review="STALE"}catch{}}
  // Structured receipts from any reviewer are locators, never approval. Exact-head blocking
  // findings from any reviewer block, even when another provider reports none.
  const receipts=[],warnings=[];
  for(const c of s.comments){
    if(!c||typeof c.body!=="string"||!c.body.includes("<!-- engineering-review:v1 "))continue;
    const trusted=typeof c.author==="string"&&c.author.trim()!==""&&typeof c.url==="string"&&c.url.startsWith(`https://github.com/${p.repo}/pull/${p.number}#issuecomment-`);
    for(const m of c.body.matchAll(/<!-- engineering-review:v1 (\{[^\n]*?\}) -->/g)){
      let r;try{r=JSON.parse(m[1])}catch{warnings.push("Malformed engineering-review marker"+(trusted?" at "+c.url:"")+"; reconcile manually.");continue}
      if(!r||r.repo!==p.repo||r.pr!==p.number)continue;
      if(!trusted){warnings.push("Receipt marker without a verifiable comment URL was ignored.");continue}
      receipts.push({author:c.author,url:c.url,head:r.head,risk:r.risk,independence:r.independence,verdict:r.verdict});
    }
  }
  const exact=receipts.filter(r=>r.head===p.head);
  const priorBlocking=receipts.filter(r=>r.head!==p.head&&r.verdict!=="no-blocking-findings");
  if(priorBlocking.length)warnings.push("Earlier-head receipt reported findings ("+priorBlocking.map(r=>r.url).join(", ")+"); confirm each is resolved in the current head.");
  const blocking=exact.filter(r=>r.verdict!=="no-blocking-findings");
  if(blocking.length){out.review="EXACT_HEAD_BLOCKING_FINDINGS";out.evidence.review=blocking[0].url;out.blockers.push(...warnings);return stop("REVIEW_REQUIRED","Fix and verify the exact-head findings from every reviewer, then obtain review of the new head.",blocking.map(r=>r.url).join(", "))}
  if(out.review==="UNRESOLVED_FINDINGS"||summaries.length>1){out.blockers.push(...warnings);return stop("REVIEW_REQUIRED","Obtain or reconcile an eligible exact-head review receipt under change-intake.",out.review)}
  const qualifying=exact.filter(r=>["low","moderate","high","critical"].includes(r.risk)&&["independent","same-agent"].includes(r.independence)&&(r.risk==="low"||r.independence==="independent"));
  if(out.review!=="EXACT_HEAD_NO_FINDINGS"&&qualifying.length){
    if(new Set(qualifying.map(r=>r.url)).size!==qualifying.length){out.blockers.push(...warnings);return stop("REVIEW_REQUIRED","Inspect duplicated receipt evidence; do not count one comment twice.","Duplicate receipt evidence.")}
    const codexRunning=out.review==="RUNNING";
    out.review="ALTERNATIVE_RECEIPT_UNVERIFIED";out.evidence.review=qualifying[0].url;
    out.receipts=qualifying.map(r=>({author:r.author,url:r.url,declaredRisk:r.risk,declaredIndependence:r.independence}));
    if(qualifying.some(r=>r.independence==="same-agent"))warnings.push("SAME-AGENT receipt is valid only for verified low risk with explicit owner authorization.");
    if(codexRunning)warnings.push("An automatic Codex review is still running at this head; reconcile any findings it posts before merge. It is not required.");
    out.blockers.push(...warnings);
    return stop("REVIEW_RECEIPT_NEEDS_VERIFICATION","Authenticate each reviewer and substantive exact-head receipt, classify the cumulative diff yourself (declared risk and independence are self-reported; the shared owner GitHub account proves neither), reconcile findings and all owner/OS gates manually. Do not request Codex solely because its summary is absent.","Candidate receipt is not certified review or merge authorization.");
  }
  out.blockers.push(...warnings);
  if(out.review!=="EXACT_HEAD_NO_FINDINGS")return stop("REVIEW_REQUIRED","Obtain or reconcile an eligible exact-head review receipt under change-intake.",out.review);
  return stop("MANUAL_GATE_REVIEW","Check scope-specific gates, review independence/risk, skipped checks, creator identity, preview/no-deploy scope and explicit owner merge approval. Re-read head before any separate manual merge.","This advisory cannot grant approval or certify all release requirements.");
}
