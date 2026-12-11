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
      await page.waitForTimeout(60);
      const metrics=await page.evaluate(()=>{
        const action=document.querySelector('#guide-action-summary');
        const history=document.querySelector('#guide-history');
        const banner=document.querySelector('#swim-verdict-panel');
        const controls=document.querySelector('.dock-search');
        const status=document.querySelector('#swim-verdict');
        const insidePreventionDock=!!action?.closest('.dock-prevention');
        const ar=action?.getBoundingClientRect();
        const hr=history?.getBoundingClientRect();
        const quick=[...document.querySelectorAll('#frequent-lakes button')].map(button=>{
          const range=document.createRange();
          range.selectNodeContents(button);
          const r=button.getBoundingClientRect();
          return {label:button.textContent.trim(),lines:range.getClientRects().length,
            width:Math.round(r.width),height:Math.round(r.height),
            scrollWidth:button.scrollWidth,clientWidth:button.clientWidth};
        });
        return {width:innerWidth,height:innerHeight,actionFound:!!action,bannerBeforeControls:!!(banner&&controls&&(banner.compareDocumentPosition(controls)&Node.DOCUMENT_POSITION_FOLLOWING)),
          insidePreventionDock,hasBanner:!!banner,statusUnverified:status?.textContent.trim().toLowerCase()==='swimming status: unverified',
          actionTop:ar?Math.round(ar.top):null,actionBottom:ar?Math.round(ar.bottom):null,
          historyTop:hr?Math.round(hr.top):null,
          preventionBeforeHistory:!!(action&&history&&ar&&hr&&ar.top<hr.top),
          preventionVisibleBeforeScroll:!!(action&&ar&&ar.top>=0&&ar.bottom<=innerHeight&&ar.width>0&&ar.height>0),
          quickPicks:quick,documentWidth:document.documentElement.scrollWidth};
      });
      viewportMetrics.push(metrics);
    }
  }finally{await browser.close();}
  const prevention=viewportMetrics.length===4&&viewportMetrics.every(m=>m.actionFound&&(m.hasBanner?(m.bannerBeforeControls&&m.statusUnverified):m.insidePreventionDock)&&m.preventionBeforeHistory&&m.preventionVisibleBeforeScroll);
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
  const cases=[
    {id:'prevention-first-screen',passed:prevention,observed:'Rendered four-viewport prevention placement: '+observed(viewportMetrics.map(m=>({width:m.width,insidePreventionDock:m.insidePreventionDock,hasBanner:m.hasBanner,bannerBeforeControls:m.bannerBeforeControls,statusUnverified:m.statusUnverified,beforeHistory:m.preventionBeforeHistory,visible:m.preventionVisibleBeforeScroll,actionBottom:m.actionBottom,height:m.height})))},
    {id:'search-identity-sync',passed:searchSync,observed:'Executed the captured syncSearchSelection function against stale search state: '+observed(searchState||'syncSearchSelection is absent from this source snapshot.')},
    {id:'quick-picks-single-line',passed:quickPicks,observed:'Rendered quick-pick line count, fit and touch height at 360 and 1440 pixels: '+observed(pickMetrics.map(m=>({width:m.width,buttons:m.quickPicks})))},
    {id:'eight-lake-history',passed:eightLakeHistory,observed:'Historical evidence entries: '+(evidenceModule.EVIDENCE?.length||0)+'; all eight directory links present: '+homeLinks+'.'},
    {id:'safety-caveat',passed:safetyCaveat,observed:'The source retains prevention language, an explicit no-live-parasite limitation and the wind/temperature safety caveat: '+safetyCaveat+'.'},
    {id:'shoreline-map',passed:shorelineMap,observed:'The existing shoreline section and SVG map remain present: '+shorelineMap+'.'}
  ];
  process.stdout.write(JSON.stringify({cases}));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
