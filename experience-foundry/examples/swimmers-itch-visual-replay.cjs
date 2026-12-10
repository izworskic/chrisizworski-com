'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

function argument(name){
  const i=process.argv.indexOf(name);
  if(i<0||!process.argv[i+1])throw new Error('Missing '+name);
  return process.argv[i+1];
}
function observed(value){return typeof value==='string'?value:JSON.stringify(value);}
async function main(){
  const root=path.resolve(argument('--source-root'));
  const html=fs.readFileSync(path.join(root,'public/michigan-swimmers-itch/index.html'),'utf8');
  const css=fs.readFileSync(path.join(root,'public/michigan-swimmers-itch/shore.css'),'utf8');
  const js=fs.readFileSync(path.join(root,'public/michigan-swimmers-itch/shore.js'),'utf8');
  const evidenceModule=await import(pathToFileURL(path.join(root,'public/michigan-swimmers-itch/decision-evidence.mjs')).href);
  const rendered=html
    .replace(/<link rel=["']stylesheet["'] href=["']shore\.css["']\s*\/?>/i,'<style>'+css+'</style>')
    .replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>/gi,'');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  let viewportMetrics=[];
  try{
    const page=await browser.newPage({viewport:{width:360,height:844}});
    for(const [width,height] of [[360,844],[390,844],[768,900],[1440,900]]){
      await page.setViewportSize({width,height});
      await page.setContent(rendered,{waitUntil:'domcontentloaded'});
      await page.evaluate(()=>{const last=document.querySelector('#last-lake');last.hidden=false;last.textContent='Last lake · Lake Leelanau · Leelanau County';last.setAttribute('aria-label','Open last lake: Lake Leelanau, Leelanau County');});
      await page.waitForTimeout(60);
      const metrics=await page.evaluate(()=>{
        const action=document.querySelector('#guide-action-summary');
        const history=document.querySelector('#guide-history');
        const dock=action?.closest('.dock-prevention')||null;
        const ar=action?.getBoundingClientRect();
        const hr=history?.getBoundingClientRect();
        const decision=document.querySelector('.decision').getBoundingClientRect(),mapArea=document.querySelector('.maparea').getBoundingClientRect(),map=document.querySelector('#map').getBoundingClientRect(),last=document.querySelector('#last-lake'),lastRect=last.getBoundingClientRect(),lastStyle=getComputedStyle(last);
        const mobile=innerWidth<=680;
        const mapConnected=mobile?decision.height>0&&mapArea.top>=decision.bottom&&mapArea.top-decision.bottom<=3:Math.abs(mapArea.top-decision.top)<=8;
        const rememberedLabel={text:last.textContent.trim(),width:Math.round(last.clientWidth),scrollWidth:last.scrollWidth,height:Math.round(last.clientHeight),scrollHeight:last.scrollHeight,whiteSpace:lastStyle.whiteSpace,textOverflow:lastStyle.textOverflow};
        const quick=[...document.querySelectorAll('#frequent-lakes button')].map(button=>{
          const range=document.createRange();
          range.selectNodeContents(button);
          const r=button.getBoundingClientRect();
          return {label:button.textContent.trim(),lines:range.getClientRects().length,
            width:Math.round(r.width),height:Math.round(r.height),
            scrollWidth:button.scrollWidth,clientWidth:button.clientWidth};
        });
        return {width:innerWidth,height:innerHeight,actionFound:!!action,insidePreventionDock:!!dock,
          actionTop:ar?Math.round(ar.top):null,actionBottom:ar?Math.round(ar.bottom):null,
          historyTop:hr?Math.round(hr.top):null,
          preventionBeforeHistory:!!(action&&history&&ar&&hr&&ar.top<hr.top),
          preventionVisibleBeforeScroll:!!(action&&ar&&ar.top>=0&&ar.bottom<=innerHeight&&ar.width>0&&ar.height>0),
          mapVisibleBeforeScroll:map.top>=0&&map.bottom<=innerHeight,
          mapConnected,decisionBottom:decision.bottom,mapAreaTop:mapArea.top,mapTop:map.top,mapBottom:map.bottom,
          mapMode:mobile?'stacked':'paired',
          mapWidth:Math.round(map.width),mapHeight:Math.round(map.height),
          rememberedLabel,rememberedLabelFits:rememberedLabel.scrollWidth<=rememberedLabel.width+1&&rememberedLabel.scrollHeight<=rememberedLabel.height+1&&rememberedLabel.whiteSpace!=='nowrap'&&rememberedLabel.textOverflow!=='ellipsis',
          quickPicks:quick,documentWidth:document.documentElement.scrollWidth};
      });
      viewportMetrics.push(metrics);
    }
  }finally{await browser.close();}
  const prevention=viewportMetrics.length===4&&viewportMetrics.every(m=>m.actionFound&&m.insidePreventionDock&&m.preventionBeforeHistory&&m.preventionVisibleBeforeScroll);
  const pickMetrics=viewportMetrics;
  const quickPicks=pickMetrics.length===4&&pickMetrics.every(m=>m.quickPicks.length===4&&m.quickPicks.every(p=>p.lines===1&&p.scrollWidth<=p.clientWidth+1&&p.height>=44));
  const match=js.match(/function syncSearchSelection\(\)\s*\{[\s\S]*?\n\}/);
  let searchSync=false,searchState=null;
  if(match){
    const state={
      'lake-search':{value:'Higgins Lake',placeholder:'Search for a lake'},
      'lake-results':{cleared:false,replaceChildren(){this.cleared=true;}},
      'lake-more':{hidden:false},
      'search-status':{textContent:'Old search results for Higgins Lake'}
    };
    const $=id=>state[id];
    const put=(id,value)=>{state[id].textContent=value;};
    vm.runInNewContext(match[0]+'\nsyncSearchSelection();',{$,put});
    searchState={query:state['lake-search'].value,placeholder:state['lake-search'].placeholder,
      resultsCleared:state['lake-results'].cleared,moreHidden:state['lake-more'].hidden,
      status:state['search-status'].textContent};
    searchSync=searchState.query===''&&searchState.placeholder==='Search another lake'&&
      searchState.resultsCleared&&searchState.moreHidden&&searchState.status==='';
  }
  const slugs=['crystal-lake','higgins-lake','glen-lake','lake-leelanau','lime-lake','douglas-lake','platte-lake','burt-lake'];
  const homeLinks=slugs.every(slug=>html.includes('href="/michigan-swimmers-itch/'+slug+'/"'));
  const eightLakeHistory=Array.isArray(evidenceModule.EVIDENCE)&&evidenceModule.EVIDENCE.length===8&&homeLinks;
  const safetyCaveat=/No live parasite measurements/i.test(html)&&
    /Wind and temperature (?:do not|cannot) establish swimming safety/i.test(html)&&
    /Follow(?: posted)? warnings/i.test(html);
  const shorelineMap=html.includes('id="shoreline-map"')&&html.includes('id="map"');
  const hasDatasetTerms=['e6f0b7dfb22d4ed49a05969970441f4f','b76cee39fbef41f19f2a7a49bdbbc361'].every(id=>html.includes('https://www.arcgis.com/home/item.html?id='+id));
  const cases=[
    {id:'map-decision-first-screen',passed:viewportMetrics.filter(m=>m.width===360||m.width===390).every(m=>m.mapVisibleBeforeScroll&&m.mapConnected),observed:'Phone map visibility and connection: '+observed(viewportMetrics.filter(m=>m.width===360||m.width===390).map(m=>({width:m.width,decisionBottom:m.decisionBottom,mapAreaTop:m.mapAreaTop,mapTop:m.mapTop,mapBottom:m.mapBottom,connected:m.mapConnected,visible:m.mapVisibleBeforeScroll,mapWidth:m.mapWidth,mapHeight:m.mapHeight})))},
    {id:'tablet-paired-hierarchy',passed:viewportMetrics.find(m=>m.width===768)?.mapMode==='paired'&&viewportMetrics.find(m=>m.width===768)?.mapConnected&&viewportMetrics.find(m=>m.width===768)?.mapVisibleBeforeScroll&&viewportMetrics.find(m=>m.width===768)?.rememberedLabelFits,observed:'768px paired decision/map layout: '+observed(viewportMetrics.find(m=>m.width===768))},
    {id:'desktop-hierarchy',passed:viewportMetrics.find(m=>m.width===1440)?.mapMode==='paired'&&viewportMetrics.find(m=>m.width===1440)?.mapConnected&&viewportMetrics.find(m=>m.width===1440)?.mapVisibleBeforeScroll,observed:'1440px paired decision/map layout: '+observed(viewportMetrics.find(m=>m.width===1440))},
    {id:'remembered-lake-label',passed:viewportMetrics.every(m=>m.rememberedLabelFits),observed:'Full remembered lake label fit at all four widths: '+observed(viewportMetrics.map(m=>({width:m.width,...m.rememberedLabel,fit:m.rememberedLabelFits})))},
    {id:'keyboard-and-accessibility',passed:viewportMetrics.every(m=>m.documentWidth===m.width)&&html.includes('aria-labelledby="maptitle mapdesc"')&&html.includes('<details><summary>Method, data and limitations')&&css.includes(':focus-visible'),observed:'Reflow, map text alternative, native source disclosure and visible focus styling checked in the captured source; live keyboard/axe tests are in the browser acceptance workflow.'},
    {id:'study-and-rights-disclosure',passed:html.includes('<details class="source-detail"><summary>Study and observation details')&&hasDatasetTerms,observed:'Dedicated study disclosure present: '+html.includes('<details class="source-detail"><summary>Study and observation details')+'; both dataset terms linked: '+hasDatasetTerms},
    {id:'source-provenance',passed:html.includes('gisagocss.state.mi.us/arcgis/rest/services/OpenData/hydro/MapServer/17')&&html.includes('pmc.ncbi.nlm.nih.gov/articles/PMC6267424')&&html.includes('www.cdc.gov/swimmers-itch/about')&&safetyCaveat,observed:'State GIS, qPCR primary research and CDC prevention are linked with the explicit caveat that wind and temperature cannot establish swimming safety.'}
  ];
  process.stdout.write(JSON.stringify({cases}));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
