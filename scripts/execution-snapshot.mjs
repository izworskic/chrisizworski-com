// Read-only collection shared by the CLI and deterministic tests; no approval authority.
const sha = x => typeof x === "string" && /^[0-9a-f]{40}$/.test(x);
export async function collectExecution(api, repo, n) {
  if (!Number.isSafeInteger(n) || n < 1) throw Error("Invalid PR");
  function pr(raw) {
    if (raw.number !== n || raw.base?.repo?.full_name !== repo || raw.head?.repo?.full_name !== repo || raw.base?.ref !== "main" || !sha(raw.head.sha) || !sha(raw.base.sha)) throw Error("Unexpected PR identity");
    return {repo,number:raw.number,head:raw.head.sha,base:raw.base.sha,branch:raw.head.ref,state:raw.state,merged:raw.merged,draft:raw.draft,mergeable:raw.mergeable,mergeCommit:raw.merge_commit_sha};
  }
  async function bounded(path) {
    const rows=await api(path+(path.includes("?")?"&":"?")+"per_page=100");
    if(!Array.isArray(rows)||rows.length>=100) throw Error("Incomplete collection");
    return rows;
  }
  const mainBefore=(await api("/commits/main")).sha;
  const p=pr(await api("/pulls/"+n));
  const [c, rows, open] = await Promise.all([
    api("/commits/"+p.head+"/check-runs?filter=latest&per_page=100"),
    bounded("/issues/"+n+"/comments"),
    bounded("/pulls?state=open")
  ]);
  if(!Array.isArray(c.check_runs)||c.total_count!==c.check_runs.length||c.check_runs.length>=100) throw Error("Incomplete checks");
  const comments=rows.map(x=>({author:x.user?.login,body:x.body,url:x.html_url,edited:typeof x.updated_at==="string"&&x.updated_at!==x.created_at}));
  const recheck=pr(await api("/pulls/"+n));
  const mainAfter=(await api("/commits/main")).sha;
  return {complete:true,pr:p,recheck,mainBefore,mainAfter,checks:c.check_runs.map(x=>({name:x.name,head:x.head_sha,status:x.status,conclusion:x.conclusion,app:x.app?.slug})),comments,openPRs:open.map(x=>x.number)};
}
export function formatExecution(report, brief) {
  return JSON.stringify(report,null,brief?0:2);
}
