'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const axe=require('axe-core');
const fixture=require('../tests/fixtures/xc-weekend-gradient-targets-ad427.json');
const baseUrl=process.env.XC_TEST_URL||'http://127.0.0.1:4173/michigan-cross-country-skiing/';
const outDir=path.join(process.cwd(),'artifacts','xc-weekend-contrast');
fs.mkdirSync(outDir,{recursive:true});
function parseColor(value){const nums=String(value).match(/[\d.]+/g);if(!nums||nums.length<3)return null;return {r:Number(nums[0]),g:Number(nums[1]),b:Number(nums[2]),a:nums.length>3?Number(nums[3]):1};}
function lum(v){v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);}
function ratio(a,b){const x=.2126*lum(a.r)+.7152*lum(a.g)+.0722*lum(a.b),y=.2126*lum(b.r)+.7152*lum(b.g)+.0722*lum(b.b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function composite(fg,bg,alpha){return {r:fg.r*alpha+bg.r*(1-alpha),g:fg.g*alpha+bg.g*(1-alpha),b:fg.b*alpha+bg.b*(1-alpha)};}
async function main(){
 let browser;
 const report={baseline:fixture.baseline,expectedHead:process.env.XC_EXPECTED_HEAD||process.env.GITHUB_SHA||'local',url:baseUrl,generatedAt:new Date().toISOString(),baselineSelectorCount:fixture.uniqueSelectorCount,viewports:[],failures:[]};
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});
  const page=await context.newPage();
  const response=await page.goto(baseUrl,{waitUntil:'domcontentloaded',timeout:30000});
  assert.ok(response&&response.ok(),'Page must load before contrast measurement');
  await page.addScriptTag({content:axe.source});
  const baselineSelectors=[...new Set(fixture.selectors)];
  for(const width of [360,390,768,1440]){
   await page.setViewportSize({width,height:width<600?844:1000});
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.waitForTimeout(80);
   const axeIncomplete=await page.evaluate(async()=>{const a=await window.axe.run(document,{runOnly:{type:'rule',values:['color-contrast']}});return a.incomplete.flatMap(v=>v.nodes.flatMap(n=>n.target||[]));});
   const selectors=[...new Set([...baselineSelectors,...axeIncomplete])];
   const captured=await page.evaluate((selectors)=>{
    const records=[],missing=[],saved=new Map(),targets=new Set();
    // Capture every original foreground first. Some selectors intentionally nest (e.g. a
    // paragraph and its links); masking a parent before reading the child would falsify it.
    for(const selector of selectors){
     const elements=[...document.querySelectorAll(selector)];
     if(!elements.length){missing.push(selector);continue;}
     for(const el of elements){
      targets.add(el);
      const beforeRecords=records.length;
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      let node;
      while((node=walker.nextNode())){
       if(!node.textContent.trim())continue;
       const parent=node.parentElement;if(!parent)continue;
       const style=getComputedStyle(parent);
       const range=document.createRange();range.selectNodeContents(node);
       const rects=[...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0).map(rect=>({x:rect.left+window.scrollX,y:rect.top+window.scrollY,width:rect.width,height:rect.height}));
       if(!rects.length)continue;
       let opacity=1;for(let p=parent;p;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity||1);
       records.push({selector,text:node.textContent.trim().slice(0,90),color:style.color,fontSize:parseFloat(style.fontSize),fontWeight:parseInt(style.fontWeight,10)||400,opacity,rects});
      }
      if(records.length===beforeRecords)missing.push(selector+' (no visible text line boxes)');
     }
    }
    // Second pass: hide glyph paint only, leaving gradients, images, overlays and layout intact.
    for(const el of targets)for(const target of [el,...el.querySelectorAll('*')]){
     if(!saved.has(target))saved.set(target,target.getAttribute('style'));
     target.style.setProperty('color','transparent','important');
     target.style.setProperty('-webkit-text-fill-color','transparent','important');
     target.style.setProperty('text-shadow','none','important');
    }
    window.__xcContrastRestore=[...saved.entries()].map(([el,style])=>({el,style}));
    return {records,missing,matched:selectors.length};
   },selectors);
   const image=PNG.sync.read(await page.screenshot({fullPage:true,animations:'disabled'}));
   await page.evaluate(()=>{
    for(const item of window.__xcContrastRestore||[]){if(item.style===null)item.el.removeAttribute('style');else item.el.setAttribute('style',item.style);}
    delete window.__xcContrastRestore;
   });
   const results=[];
   for(const item of captured.records){
    const fg=parseColor(item.color);
    if(!fg){report.failures.push({width,selector:item.selector,reason:'Unparseable foreground '+item.color});continue;}
    const required=(item.fontSize>=24||(item.fontSize>=18.66&&item.fontWeight>=700))?3:4.5;
    let minimum=Infinity,minBackground=null,samples=0;
    for(const rect of item.rects){
     const nx=11,ny=5;
     for(let ix=0;ix<nx;ix++)for(let iy=0;iy<ny;iy++){
      const x=Math.max(0,Math.min(image.width-1,Math.floor(rect.x+rect.width*(ix+.5)/nx)));
      const y=Math.max(0,Math.min(image.height-1,Math.floor(rect.y+rect.height*(iy+.5)/ny)));
      const offset=(y*image.width+x)*4;
      const bg={r:image.data[offset],g:image.data[offset+1],b:image.data[offset+2]};
      const effective=composite(fg,bg,Math.max(0,Math.min(1,fg.a*item.opacity)));
      const current=ratio(effective,bg);samples++;
      if(current<minimum){minimum=current;minBackground=bg;}
     }
    }
    const result={selector:item.selector,text:item.text,foreground:item.color,fontSize:item.fontSize,fontWeight:item.fontWeight,required,minRatio:Number(minimum.toFixed(4)),minBackground,samples,status:minimum>=required?'PASS':'FAIL'};
    results.push(result);
    if(result.status==='FAIL')report.failures.push({width,...result});
   }
   const selectorFailures=captured.missing.map(selector=>({width,selector,reason:'Baseline or axe-incomplete selector did not match any rendered element'}));
   report.failures.push(...selectorFailures);
   report.viewports.push({width,baselineTargets:fixture.uniqueSelectorCount,axeIncompleteTargets:axeIncomplete.length,uniqueTargets:selectors.length,matchedTargets:captured.matched,textRuns:captured.records.length,missingSelectors:captured.missing,results,pass:captured.missing.length===0&&results.length>0&&results.every(x=>x.status==='PASS')});
  }
  report.result=report.failures.length?'FAIL':'PASS';
 }catch(error){report.result='ERROR';report.error=String(error&&error.stack||error);report.failures.push({reason:String(error)});}
 finally{
  if(browser)await browser.close();
  fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report,null,2));
  process.stdout.write(JSON.stringify({result:report.result,baselineTargets:report.baselineSelectorCount,viewports:report.viewports.map(v=>({width:v.width,targets:v.uniqueTargets,textRuns:v.textRuns,pass:v.pass,failures:v.results.filter(x=>x.status==='FAIL').length,missing:v.missingSelectors.length})),failures:report.failures.slice(0,30),report:'artifacts/xc-weekend-contrast/report.json'},null,2)+'\n');
  if(report.result!=='PASS')process.exitCode=1;
 }
}
main();
