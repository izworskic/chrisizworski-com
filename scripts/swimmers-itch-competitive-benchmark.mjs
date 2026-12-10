import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

const playwrightPath=process.env.PLAYWRIGHT_MODULE;
if(!playwrightPath)throw new Error('PLAYWRIGHT_MODULE is required.');
const require=createRequire(import.meta.url);
const {chromium}=require(playwrightPath);
const output=path.resolve('build/swimmers-itch-evidence/competitive');
const browserPath=process.env.CHROME_PATH||undefined;
fs.mkdirSync(output,{recursive:true});
const references=[
  {id:'swimmersitch-com',name:'SwimmersItch.com',url:'https://swimmersitch.com/',
    action:'Check Your Lake',decision:'Search your specific lake',
    fit:'Direct swimmer-itch education and community case reporting.',
    limit:'Community reports are not verified parasite measurements or a shoreline-wind assessment.'},
  {id:'michigan-beachguard',name:'Michigan BeachGuard',url:'https://www.michigan.gov/egle/maps-data/mienviroportal/beachguard',
    action:'Check for beach closures and advisories',decision:"If the beach you're looking for is not listed in BeachGuard",
    fit:'Official Michigan beach closures and water-quality advisories.',
    limit:'Beach water-quality notices do not measure swimmer-itch parasites or local wind alignment.'},
  {id:'glen-lake-association',name:'Glen Lake Association',url:'https://www.glenlakeassociation.org/swimmers-itch/',
    action:'Prevention is key',decision:'Avoid Swimming in Onshore Winds',
    fit:'Lake-specific swimmer-itch research, prevention and reporting guidance.',
    limit:'Glen Lake-specific education is not statewide or a live parasite-risk service.'},
  {id:'michigan-beach-report',name:'Michigan Beach Report',url:'https://chrisizworski.com/great-lakes-beaches/',
    action:'Find beaches',decision:'Affected beaches are flagged and excluded from today',
    fit:'Great Lakes beach discovery, weather, water and official notice context.',
    limit:'The product covers Great Lakes beaches, not inland-lake swimmer-itch history.'},
  {id:'shorefeel',name:'ShoreFeel',url:'https://chrisizworski.com/great-lakes-water-temperature/',
    action:'Lake Superior',decision:'Temperatures are satellite-derived whole-lake surface means',
    fit:'NOAA-derived whole-lake surface-temperature comparison.',
    limit:'A lakewide mean is not a beach thermometer, inland-lake reading or parasite measurement.'}
];
const round=value=>Math.round(value);
async function firstAttached(locator){
  await locator.first().waitFor({state:'attached',timeout:18000});
  const count=await locator.count();
  for(let i=0;i<count;i++){
    const item=locator.nth(i);
    if(await item.isVisible().catch(()=>false))return item;
  }
  return locator.first();
}
async function benchmark(reference,width,height){
  const context=await browser.newContext({viewport:{width,height},ignoreHTTPSErrors:true});
  const page=await context.newPage();
  page.setDefaultTimeout(18000);
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error.message||error)));
  const started=performance.now();
  let status=null;
  try{
    const response=await page.goto(reference.url,{waitUntil:'domcontentloaded',timeout:30000});
    status=response?.status()??null;
    const heading=await firstAttached(page.locator('h1'));
    await heading.waitFor({state:'visible',timeout:18000});
    const recognitionMs=round(performance.now()-started);
    const headingText=(await heading.innerText()).trim();
    const firstScreenPath=output+'/'+reference.id+'-'+width+'-first-screen.png';
    await page.screenshot({path:firstScreenPath,fullPage:false});
    const action=await firstAttached(page.getByText(reference.action,{exact:false}));
    const actionFirstScreen=await action.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {top:Math.round(r.top),bottom:Math.round(r.bottom),visible:r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight};
    });
    if(!actionFirstScreen.visible)await action.scrollIntoViewIfNeeded();
    await action.waitFor({state:'visible',timeout:18000});
    const actionCueMs=round(performance.now()-started);
    const decision=await firstAttached(page.getByText(reference.decision,{exact:false}));
    await decision.scrollIntoViewIfNeeded();
    await decision.waitFor({state:'visible',timeout:18000});
    const decisionGuidanceMs=round(performance.now()-started);
    const decisionPath=output+'/'+reference.id+'-'+width+'-decision.png';
    await page.screenshot({path:decisionPath,fullPage:false});
    return {id:reference.id,name:reference.name,url:reference.url,width,height,status:status===200?'PASS':'HTTP_'+status,
      heading:headingText,recognitionMs,withinFiveSeconds:recognitionMs<=5000,
      firstActionVisible:actionFirstScreen.visible,firstActionRect:actionFirstScreen,actionCueMs,
      decisionGuidanceMs,withinFifteenSeconds:decisionGuidanceMs<=15000,
      taskCue:reference.decision,capabilityFit:reference.fit,limitation:reference.limit,
      pageErrors:errors,firstScreenScreenshot:firstScreenPath,decisionScreenshot:decisionPath};
  }catch(error){
    return {id:reference.id,name:reference.name,url:reference.url,width,height,status:'NOT_MEASURED',
      elapsedMs:round(performance.now()-started),capabilityFit:reference.fit,limitation:reference.limit,
      error:String(error.message||error),pageErrors:errors};
  }finally{
    await context.close();
  }
}
const browser=await chromium.launch({headless:true,executablePath:browserPath,args:['--no-sandbox','--disable-dev-shm-usage']});
const results=[];
try{
  for(const width of [390,1440]){
    const height=width===390?844:900;
    for(const reference of references)results.push(await benchmark(reference,width,height));
  }
}finally{await browser.close();}
const localPath=path.resolve('build/swimmers-itch-evidence/browser/report.json');
const local=JSON.parse(fs.readFileSync(localPath,'utf8'));
const ownTool=[390,1440].map(width=>{
  const row=(local.results||[]).find(item=>item.width===width);
  return row?{width,recognitionContentAvailableMs:row.firstScreenAvailableMs,
    decisionGuidanceContentAvailableMs:row.decisionGuidanceAvailableMs,
    quickPickLabelsOneLine:row.quickPickLayout?.every(item=>item.lines===1)??false,
    method:'local deterministic browser fixtures; automated content availability, not human recognition'}:
    {width,status:'NOT_MEASURED'};
});
const complete=results.length===10&&results.every(item=>item.status==='PASS'&&Number.isFinite(item.recognitionMs)&&Number.isFinite(item.decisionGuidanceMs));
const report={schemaVersion:1,evaluatedAt:new Date().toISOString(),status:complete?'COMPLETE':'INCOMPLETE',
  task:'Identify the product purpose, find its primary task cue and locate decision-relevant swimmer-itch, beach or water guidance.',
  method:'Synthetic Playwright page-content availability at 390x844 and 1440x900. Timings begin before navigation and stop when the relevant heading or text is visible; decision text may require scrolling. This is not a human recognition, comprehension or task-completion study.',
  thresholds:{recognitionContentAvailabilityMs:5000,decisionGuidanceAvailabilityMs:15000},
  ownTool,results,
  interpretation:'The five references serve adjacent but different jobs. Their task cues are not semantically interchangeable; capability fit and stated limitations must be considered alongside the timings.',
  limitations:['No human participants or blind usability study.','External pages can change between runs; timestamps and screenshots are retained.','The local guide uses deterministic fixtures for browser content-availability timing; it is not live-source performance.','A visible notice or a reported case is not a complete swimmer-itch risk measurement.']};
fs.writeFileSync(path.join(output,'competitive-benchmark.json'),JSON.stringify(report,null,2)+'\n');
const lines=['# Swimmer’s itch competitive task-cue benchmark','',
  'Evaluated: '+report.evaluatedAt,'',
  'Method: '+report.method,'',
  '| Reference | Width | Recognition (ms) | Action cue (ms) | Action in first screen | Guidance (ms) | 5s / 15s |',
  '|---|---:|---:|---:|---|---:|---|'];
for(const item of results){
  lines.push('| '+item.name+' | '+item.width+' | '+(item.recognitionMs??'—')+' | '+(item.actionCueMs??'—')+' | '+(item.firstActionVisible?'Yes':'No')+' | '+(item.decisionGuidanceMs??'—')+' | '+(item.withinFiveSeconds?'5s yes':'5s no')+' / '+(item.withinFifteenSeconds?'15s yes':'15s no')+' |');
}
lines.push('','## Local guide baseline','',
  '| Width | First-screen content (ms) | Decision guidance (ms) | Quick-pick labels |','|---:|---:|---:|---|');
for(const item of ownTool)lines.push('| '+item.width+' | '+(item.recognitionContentAvailableMs??'—')+' | '+(item.decisionGuidanceContentAvailableMs??'—')+' | '+(item.quickPickLabelsOneLine?'One line':'Not verified')+' |');
lines.push('','## Capability fit','');
for(const item of references)lines.push('- **'+item.name+'**: '+item.fit+' Limitation: '+item.limit);
lines.push('','## Interpretation','',report.interpretation,'','## Limitations','',...report.limitations.map(item=>'- '+item));
fs.writeFileSync(path.join(output,'competitive-benchmark.md'),lines.join('\n')+'\n');
console.log(JSON.stringify({status:report.status,results:results.map(x=>({name:x.name,width:x.width,status:x.status,recognitionMs:x.recognitionMs,actionCueMs:x.actionCueMs,firstActionVisible:x.firstActionVisible,decisionGuidanceMs:x.decisionGuidanceMs})),ownTool}));
if(!complete)process.exitCode=1;
