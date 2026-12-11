'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const fixture=JSON.parse(fs.readFileSync(path.join(process.cwd(),'tests/fixtures/xc-consolidation-contrast-targets.json'),'utf8'));
const base=process.env.XC_TEST_URL||'http://127.0.0.1:4173/michigan-cross-country-skiing/';
function rgb(value){
  const match=value.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
  if(!match)return null;
  if(match[4]!==undefined&&Number(match[4])===0)return null;
  return [Number(match[1]),Number(match[2]),Number(match[3])];
}
function lum(color){
  const channels=color.map(value=>value/255).map(value=>value<=.04045?value/12.92:Math.pow((value+.055)/1.055,2.4));
  return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
}
function ratio(a,b){
  const values=[lum(a),lum(b)].sort((x,y)=>y-x);
  return (values[0]+.05)/(values[1]+.05);
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage();
  await page.route('**/_vercel/**',route=>route.abort());
  const results=[];
  for(const width of [360,390,768,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto(base,{waitUntil:'domcontentloaded'});
    const rows=await page.evaluate(targets=>{
      function parse(value){
        const match=value.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
        if(!match)return null;
        if(match[4]!==undefined&&Number(match[4])===0)return null;
        return [Number(match[1]),Number(match[2]),Number(match[3])];
      }
      return targets.flatMap(target=>Array.from(document.querySelectorAll(target.selector)).map(element=>{
        const style=getComputedStyle(element);
        let node=element,background=null;
        while(node&&!background){
          const candidate=getComputedStyle(node);
          background=parse(candidate.backgroundColor);
          node=node.parentElement;
        }
        return {selector:target.selector,label:target.label,text:(element.innerText||element.textContent||'').trim().slice(0,90),color:parse(style.color),background:background,fontSize:parseFloat(style.fontSize),fontWeight:style.fontWeight,minRatio:target.minRatio||4.5};
      }));
    },fixture.selectors);
    for(const row of rows){
      if(!row.color||!row.background)throw new Error('Unable to resolve solid foreground/background for '+row.selector+' at '+width);
      const large=row.fontSize>=24||(Number(row.fontWeight)>=700&&row.fontSize>=18.67);
      const threshold=large?3:(row.minRatio||4.5);
      const actual=ratio(row.color,row.background);
      results.push({width,selector:row.selector,label:row.label,ratio:Number(actual.toFixed(2)),threshold,text:row.text});
      if(actual+0.01<threshold)throw new Error('Contrast '+actual.toFixed(2)+' < '+threshold+' for '+row.selector+' at '+width);
    }
  }
  const out=path.join(process.cwd(),'artifacts','xc-weekend-browser');
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,'contrast-review.json'),JSON.stringify({viewports:[360,390,768,1440],results},null,2));
  await browser.close();
  console.log(JSON.stringify({checked:results.length,minimum:Math.min(...results.map(row=>row.ratio)),result:'PASS'},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
