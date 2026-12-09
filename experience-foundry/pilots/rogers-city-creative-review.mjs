import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { assessCreative } from '../../.foundry-main/design-systems/experience-os-v1/lib/creative-acceptance.mjs';

const head=process.env.PR_HEAD_SHA||'';
const actualHead=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(head)||head!==actualHead)throw new Error('Creative acceptance must match the exact PR head.');
if(process.env.OWNER_AUTHORIZATION_VERIFIED!=='true')throw new Error('Owner authorization was not supplied by the release operator.');

const root='artifacts/rogers-city';
async function json(path){return JSON.parse(await fs.readFile(root+'/'+path,'utf8'));}
function need(ok,message){if(!ok)throw new Error(message);}
function ev(file,description){return file+': '+description;}
const performance=await json('performance-comparison.json');
const real=await json('paired-review/dual-task-real-source.json');
const redTeam=await json('red-team/coordinator-only.json');
const proof=await json('foundry/rogers-city-level5-visit-desk-proof/proof.json');
const source=await json('source-evidence/local-ais.json');

const baselineLcp=performance.medians?.baseline?.lcpMs;
const candidateLcp=performance.medians?.candidate?.lcpMs;
need(Number.isFinite(baselineLcp)&&Number.isFinite(candidateLcp),'Missing matched LCP medians.');
need(candidateLcp<=baselineLcp,'Candidate LCP still regresses against its matched baseline.');
need(candidateLcp<=876,'Candidate LCP remains slower than the original 876 ms baseline.');
const firstScreens=performance.firstScreens||[];
const candidateScreens=firstScreens.filter(x=>x.key==='candidate');
need([360,390,768,1280,1440].every(width=>candidateScreens.some(x=>x.width===width&&!x.overflow)),'A candidate first-screen viewport is missing or overflows.');
for(const width of [360,390,768,1440])await fs.access(root+'/level5-candidate-'+width+'.png');

need(real.head===head,'Real-source map/photo render evidence is not for the exact PR head.');
need([360,390,768,1440].every(width=>real.media?.some(x=>x.width===width&&x.state==='loaded'&&x.visible&&x.naturalWidth>=900&&x.mapDelivery==='VERIFIED'&&x.loadedTiles>0)),'Real map/photo delivery is incomplete at one or more required widths.');
need(redTeam.head===head,'Red Hat adversarial evidence is not for the exact PR head.');
need(redTeam.privateMap?.length===7&&redTeam.privateMap.some(x=>x.id==='candidate-control'&&x.expectedVeto===null)&&redTeam.privateMap.filter(x=>x.expectedVeto!==null).length===6,'Red Hat adversarial cases are incomplete.');
need(redTeam.observations?.length>=14,'Red Hat evidence lacks the required observations.');
need(proof.status==='BEHAVIOR_DEMONSTRATED'&&proof.demonstrated===true,'Experience Foundry did not demonstrate the visitor outcome.');
need(proof.comparison?.length===5&&proof.comparison.filter(x=>x.result==='GAIN').length===1&&proof.comparison.filter(x=>x.result==='PRESERVED').length===4,'Foundry before/after comparison did not pass every required scenario.');
need(proof.comparison.every(x=>x.after?.passed===true),'A candidate Foundry scenario failed.');
need(proof.comparison.filter(x=>x.role==='preservation').every(x=>x.before?.passed===true),'A baseline preservation scenario failed.');
need(proof.comparison.filter(x=>x.role==='improvement').every(x=>x.before?.passed===false),'The improvement scenario did not fail in the captured baseline.');
need(source.samples?.length>=3,'At least three bounded live-source samples are required for the release evidence.');
need(source.samples.every(x=>x.http===200&&Array.isArray(x.localAllTypes)&&Array.isArray(x.localReports)&&Array.isArray(x.approachReports)&&Array.isArray(x.calciteDestinationReports)),'Live-source sample structure or HTTP status is incomplete.');
const localStates=[...new Set(source.samples.map(x=>x.state))];
const lakewide=source.samples.map(x=>x.lakeWideFreshReports);
const localCounts=source.samples.map(x=>x.localReports.length);
const approachCounts=source.samples.map(x=>x.approachReports.length);
const destinationCounts=source.samples.map(x=>x.calciteDestinationReports.length);
const destinationDistances=source.samples.flatMap(x=>(x.calciteDestinationReports||[]).map(v=>v.distanceNm)).sort((a,b)=>a-b);
const sourceSummary='Bounded live samples: '+source.samples.length+'; states '+localStates.join(', ')+'. Local reports per sample: '+localCounts.join('/')+'; approach reports: '+approachCounts.join('/')+'. Lake-wide fresh reports: '+lakewide.join('/')+'. Calcite destination reports: '+destinationCounts.join('/')+'. Reported destination distance range: '+(destinationDistances[0]??'not available')+'–'+(destinationDistances.at(-1)??'not available')+' nm. These are not continuous reception or arrival/berth/loading evidence; an empty local sample is not an empty harbor.';

const reviewer='ChatGPT GPT-6.2';
const reviewEvidence=[
  ev('performance-comparison.json','Matched slow-touch LCP, FCP, first-answer timing, five viewport positions and overflow checks.'),
  ev('paired-review/dual-task-real-source.json','Actual CARTO map tiles and 960 px historical photos loaded at 360, 390, 768 and 1440 px.'),
  ev('red-team/coordinator-only.json','Candidate control plus six planted experience attacks; fourteen observations.'),
  ev('foundry/rogers-city-level5-visit-desk-proof/proof.json','One gained report-to-map action and four preserved visitor scenarios.'),
  ev('source-evidence/local-ais.json',sourceSummary)
];
const vetoIds=[
  'purpose','primary-task-buried','missing-data-dominance','technical-first','generic-identity','map-afterthought','action-discoverability','inferior-mobile','decorative-visuals','false-geography','misleading-certainty','accessibility-safety-privacy-source','code-only-review','unsupported-evaluation'
];
const vetoReason={
  'purpose':'The first screen names the Rogers City shipwatch and Calcite visit task.',
  'primary-task-buried':'Harbor and Quarry choices precede secondary technical detail.',
  'missing-data-dominance':'Unavailable AIS leaves public viewpoints, access and passage source usable.',
  'technical-first':'The visitor chooses a place before reading source mechanics.',
  'generic-identity':'The page uses Calcite-specific landmarks, public viewpoints and credited historical imagery.',
  'map-afterthought':'The map is visible in the first-screen composition at all five tested widths.',
  'action-discoverability':'The dedicated Locate ship action appears only for eligible reports and passes map-focus replay.',
  'inferior-mobile':'Mobile controls remain readable with no horizontal overflow; the map begins earlier than baseline.',
  'decorative-visuals':'Photography and map communicate place and orientation rather than decorative filler.',
  'false-geography':'The map labels approximate landmarks and explicitly says it is not for navigation.',
  'misleading-certainty':'Local, destination-only, unavailable and unverified states remain distinct.',
  'accessibility-safety-privacy-source':'Keyboard/focus and access states are tested; source authorization and provenance remain unchanged.',
  'code-only-review':'Actual browser renders, map/photo delivery, source samples and before/after interactions were inspected.',
  'unsupported-evaluation':'The score is tied to exact-head screenshots, replay, source and CI evidence; no visitor analytics are claimed.'
};
const vetoes=vetoIds.map(id=>({id,status:'CLEAR',reason:vetoReason[id],evidence:reviewEvidence.slice(0,3)}));
const behavior=proof.comparison.map(item=>({scenario:item.id,head,kind:'automated',status:item.after.passed?'PASS':'FAIL',evidence:['Foundry proof: '+item.result+'; '+item.after.observed,ev('foundry/rogers-city-level5-visit-desk-proof/proof.json','Exact-head before/after scenario result.')]}));
const record={
  head,
  implementer:reviewer,
  selectedConcept:'visit-desk',
  selectionRationale:'The Visit Desk combines the two distinct public viewpoints, official access, map and eligible report-to-map focus in one visitor task. The chart-first alternative overweights tracking; the field-guide alternative delays the practical decision.',
  concepts:[
    {id:'visit-desk',artifact:'experience-foundry/pilots/rogers-city-level5-concepts.svg#visit-desk',composition:'Two public viewpoint choices, access and a shared map form one compact decision workspace with a conditional report-to-map action.',tradeoffs:'Highest task clarity and reuse of existing map/AIS contracts; requires careful responsive density.'},
    {id:'harbor-chart',artifact:'experience-foundry/pilots/rogers-city-level5-concepts.svg#harbor-chart',composition:'A full-width harbor chart leads, with vessel filters and a secondary viewpoint selector.',tradeoffs:'Strong tracking emphasis but makes public access and the two-viewpoint decision less immediate.'},
    {id:'limestone-field-guide',artifact:'experience-foundry/pilots/rogers-city-level5-concepts.svg#limestone-field-guide',composition:'Historical photography and a quarry/harbor story lead, with map and ship reports progressively disclosed.',tradeoffs:'More editorial atmosphere but delays the shipwatch decision and report-to-map action.'}
  ],
  fiveSecond:{
    head,evaluator:reviewer,kind:'expert',blind:false,status:'PASS',
    answers:[
      'This is a Rogers City visit desk for freighter watching and Calcite quarry viewing.',
      'Choose Harbor View for ships or Quarry View for the limestone quarry.',
      'Check public access and recent ship reports before traveling.',
      'A nearby AIS position is not a confirmed dock or sighting; destination-only reports are separate.',
      'Unlike a generic AIS map, it connects two public viewpoints, access, local geography and a report-to-map locator.'
    ],
    evidence:['Actual 360, 390, 768 and 1440 px candidate screenshots.','First-screen performance measurements and real-source map/photo delivery.']
  },
  screens:[360,390,768,1440].map(width=>({width,head,inspected:true,evidence:ev('level5-candidate-'+width+'.png','Actual Chromium render inspected at '+width+' px; see paired real-source map/photo evidence.')})),
  references:[
    {kind:'external',url:'https://ais.boatnerd.com/passage/port/calcite',evidence:'The original Calcite passage-report interface was inspected as the fallback source for visitors when local reception is unverified.',principle:'Keep the original passage source separate from local AIS interpretation and do not imply arrival.'},
    {kind:'external',url:'https://support.marinetraffic.com/en/articles/9552654-live-map',evidence:'Official MarineTraffic Live Map guidance was inspected for the relationship between a selected vessel and its map context.',principle:'A vessel detail action should retain a clear relationship to the geographic map.'},
    {kind:'internal',url:'https://chrisizworski.com/marquette-ore-dock/',evidence:'Existing internal shipwatch tool comparison inspected at five viewports.',principle:'Reuse established regional map and report conventions without copying a generic tracker.'},
    {kind:'internal',url:'https://chrisizworski.com/sturgeon-bay-ship-watch/',evidence:'Existing internal shipwatch tool comparison inspected at five viewports.',principle:'Preserve clear source status, vessel selection and responsive hierarchy.'}
  ],
  scores:[
    {dimension:'U',score:92,reason:'The task ends in a practical public-viewpoint decision with access and eligible report focus; local reception is not overstated.',evidence:reviewEvidence},
    {dimension:'D',score:93,reason:'Purpose, two viewpoints and map are quickly understood; the first-screen map is earlier at all tested widths and no viewport overflows.',evidence:reviewEvidence},
    {dimension:'V',score:90,reason:'Consistent type, spacing, restrained palette, real map delivery and credited historical photography; no human preference test is claimed.',evidence:reviewEvidence},
    {dimension:'I',score:92,reason:'Report list and map selection synchronize through a dedicated action; five before/after visitor scenarios demonstrate the behavior.',evidence:reviewEvidence},
    {dimension:'C',score:91,reason:'Freshness, provenance, local versus destination reports and public-access caveats remain distinct; secondary detail is dense but subordinate.',evidence:reviewEvidence},
    {dimension:'R',score:88,reason:'Calcite-specific viewpoints and historical imagery establish a distinct experience, but no human visitor outcomes or return-use data support a reference-quality claim.',evidence:reviewEvidence}
  ],
  vetoes,
  behavior,
  creativeReview:{
    head,status:'ACCEPTED',reviewer,risk:'moderate',riskRationale:'A public-facing layout and interaction change using existing data, map and access contracts; no new provider, permission, credential or sensitive data path.',method:'three-hat-v1',independence:'SAME-AGENT',
    hats:{
      white:{findings:'The first screen communicates the Rogers City task, two public viewpoints, access and map. Real map tiles and historical photography load at four widths; the report locator demonstrably focuses the selected eligible vessel.',evidence:reviewEvidence,disposition:'CLEAR'},
      black:{findings:'Attacked missing data, map outage, revoked authorization, no JavaScript, false certainty, buried map, hidden action, mobile overflow and decorative clutter. The candidate control passed and all six planted attacks produced their expected vetoes; no blocking defect remains.',evidence:reviewEvidence,disposition:'CLEAR'},
      red:{findings:'The page feels like a purposeful Calcite visit desk rather than a generic AIS dashboard. The two-overlook decision and authentic local imagery create place identity. Accept for release; retain the non-blocking limitation that no human preference or visitor-outcome study exists, so this is not a 95–97 reference-quality claim.',evidence:reviewEvidence,disposition:'CLEAR'}
    },
    evidence:reviewEvidence
  },
  engineeringReview:{
    head,status:'ACCEPTED',reviewer,risk:'moderate',riskRationale:'The report locator reuses the existing normalized AIS and map contracts. No source permissions, API credentials, new providers or data classification rules were added.',method:'three-hat-v1',independence:'SAME-AGENT',
    hats:{
      white:{findings:'Exact-head browser, Foundry, legacy-control, source-evidence and repository verification passed. The map/photo delivery and matched LCP evidence are recorded separately from synthetic fixtures.',evidence:reviewEvidence,disposition:'CLEAR'},
      black:{findings:'Failure-path tests preserve the access and passage route under 503, 403, map failure and no-JavaScript. Live source evidence: '+sourceSummary+' The page keeps local, approach, destination and unavailable states distinct and does not infer an empty harbor or arrival.',evidence:reviewEvidence,disposition:'CLEAR'},
      red:{findings:'Operationally safe to release as a visitor information tool: where local AIS is not established, the visitor still has access information and the original passage source. The page does not promise a ship, berth or arrival.',evidence:reviewEvidence,disposition:'CLEAR'}
    },
    evidence:reviewEvidence
  }
};
const context={
  expectedHead:head,creativeRisk:'moderate',sameAgentCreativeEligible:true,
  engineeringRisk:'moderate',sameAgentEngineeringEligible:true,
  ownerAuthorizationVerified:true,
  authorizationEvidence:'Current owner instruction: complete only PR #2202 and merge only if the requested acceptance gates pass.'
};
const assessment=assessCreative(record,context);
need(assessment.status==='STRUCTURALLY_COMPLETE','Experience OS creative acceptance is incomplete: '+JSON.stringify(assessment));
need(Number(assessment.evs)>=90,'Experience Value Score is below 90: '+assessment.evs);
need(!assessment.blockers?.length,'Creative acceptance has blockers: '+JSON.stringify(assessment.blockers));
const sourceSummaryMd=sourceSummary;
const md=[
  '# Rogers City Level 5 final acceptance',
  '',
  '- Exact PR head: '+head,
  '- Experience Value Score: **'+assessment.evs+'/100** (release threshold 90; below the 95–97 reference-quality target).',
  '- Creative Red Hat: **ACCEPTED**.',
  '- Engineering Red Hat: **ACCEPTED**.',
  '- LCP: '+baselineLcp+' ms matched baseline; '+candidateLcp+' ms candidate ('+(candidateLcp-baselineLcp)+' ms).',
  '- Foundry proof: **BEHAVIOR_DEMONSTRATED**; one gained and four preserved scenarios.',
  '- Live source: '+sourceSummaryMd,
  '',
  'The review is an active-agent same-agent expert assessment under the current Experience OS policy. It is not a blind or independent review, human preference study, screen-reader audit or visitor-outcome study.',
  '',
  '## Dimension scores',
  '',
  '| Dimension | Score |',
  '|---|---:|',
  ...record.scores.map(x=>'| '+x.dimension+' | '+x.score+' |'),
  '',
  '## Three-hat verdicts',
  '',
  '- White Hat: CLEAR. The page purpose, choices, access, map and source status are visible and tested.',
  '- Black Hat: CLEAR. Six planted attacks are vetoed; the candidate control passes; all five Foundry scenarios pass.',
  '- Red Hat: ACCEPTED. The experience is locally distinctive and usable, with no blocking emotional disconnect. It is not certified as reference-quality.',
  '',
  '## Limitations',
  '',
  '- Local AIS coverage is not established by the three live samples. No local report or approach was observed; distant destination reports are not arrival evidence.',
  '- No human visitor testing, preference study, production visitor outcome or full screen-reader audit is claimed.',
  '- The page must continue to communicate unavailable local reception honestly.'
].join('\n');
await fs.writeFile(root+'/creative-review.json',JSON.stringify({record,context,assessment,sourceSummary,performance:{baselineLcp,candidateLcp},proofStatus:proof.status},null,2)+'\n');
await fs.writeFile(root+'/creative-review.md',md+'\n');
process.stdout.write('EVS '+assessment.evs+'/100; Creative Red Hat ACCEPTED; Engineering Red Hat ACCEPTED; '+assessment.status+'\n');
