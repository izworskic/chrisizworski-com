// Pure aggregation for matched, blinded observations. No private metrics or identities.
const kinds=['human','expert','synthetic'];
const median=a=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),m=Math.floor(b.length/2);return b.length%2?b[m]:(b[m-1]+b[m])/2;};
const rate=(n,d)=>d?n/d*100:null;
const validScore=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
const string=s=>typeof s==='string'&&s.trim().length>0;
export function summarizeValidation(rows){
 if(!Array.isArray(rows))throw new TypeError('observations must be an array');
 const ids=new Set();
 for(const row of rows){
  if(!row||!kinds.includes(row.kind)||!string(row.reviewer)||!string(row.product)||!string(row.round)||!string(row.task)||!string(row.evidence))throw new Error('invalid or unevidenced observation');
  const key=JSON.stringify([row.kind,row.reviewer.trim().toLowerCase(),row.product,row.round,row.task]);if(ids.has(key))throw new Error('duplicate matched observation');ids.add(key);
  if(!['challenger','control','tie','not-measured'].includes(row.preference))throw new Error('invalid preference');
  for(const k of ['challengerEVS','controlEVS'])if(row[k]!=null&&!validScore(row[k]))throw new Error('invalid score');
  if(row.taskCompleted!=null&&typeof row.taskCompleted!=='boolean')throw new Error('invalid task outcome');
  if(row.blind!==true&&row.preference!=='not-measured')throw new Error('unblinded preference');
  if(row.plantedVeto!=null&&(!string(row.plantedVeto)||!['detected','missed','not-measured'].includes(row.defectResult)))throw new Error('invalid planted defect result');
  if(row.mediocreAccepted!=null&&typeof row.mediocreAccepted!=='boolean')throw new Error('invalid mediocre acceptance result');
 }
 const summarize=a=>{
  const paired=a.filter(x=>x.blind===true&&validScore(x.challengerEVS)&&validScore(x.controlEVS));
  const decisive=a.filter(x=>x.preference==='challenger'||x.preference==='control'),wins=decisive.filter(x=>x.preference==='challenger').length;
  const tasks=a.filter(x=>typeof x.taskCompleted==='boolean'),defects=a.filter(x=>x.plantedVeto&&x.defectResult!=='not-measured'),mediocre=a.filter(x=>typeof x.mediocreAccepted==='boolean');
  const groups=new Map();for(const x of paired){const k=JSON.stringify([x.product,x.round,x.task]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
  const challengerDisagreements=[],controlDisagreements=[];for(const g of groups.values())for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){challengerDisagreements.push(Math.abs(g[i].challengerEVS-g[j].challengerEVS));controlDisagreements.push(Math.abs(g[i].controlEVS-g[j].controlEVS));}
  return {observations:a.length,pairedScoreCount:paired.length,medianPairedGain:median(paired.map(x=>x.challengerEVS-x.controlEVS)),reviewerPairs:challengerDisagreements.length,medianAbsoluteDisagreement:challengerDisagreements.length?Math.max(median(challengerDisagreements),median(controlDisagreements)):null,medianChallengerDisagreement:median(challengerDisagreements),medianControlDisagreement:median(controlDisagreements),decisivePreferenceCount:decisive.length,challengerWins:wins,challengerPreferencePercent:rate(wins,decisive.length),ties:a.filter(x=>x.preference==='tie').length,preferenceNotMeasured:a.filter(x=>x.preference==='not-measured').length,taskCount:tasks.length,taskCompletionPercent:rate(tasks.filter(x=>x.taskCompleted).length,tasks.length),plantedDefectCount:defects.length,detectedDefects:defects.filter(x=>x.defectResult==='detected').length,defectDetectionPercent:rate(defects.filter(x=>x.defectResult==='detected').length,defects.length),mediocreCount:mediocre.length,mediocreAcceptancePercent:rate(mediocre.filter(x=>x.mediocreAccepted).length,mediocre.length)};
 };
 return {byKind:Object.fromEntries(kinds.map(k=>[k,summarize(rows.filter(x=>x.kind===k))])),byProduct:Object.fromEntries([...new Set(rows.map(x=>x.product))].sort().map(p=>[p,Object.fromEntries(kinds.map(k=>[k,summarize(rows.filter(x=>x.kind===k&&x.product===p))]))])),limitation:'Descriptive paired results only. No release decision, independence verification, causal inference, human result from synthetic data, or revenue claim.'};
}
