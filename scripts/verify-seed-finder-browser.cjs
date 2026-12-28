'use strict';
// Browser acceptance for /seed-finder/: real Chrome, fixture data served in place of the
// seed-finder-data branch so every scenario is deterministic. Covers the first answer,
// crop and variety searches, filters, A to B to A, a slow earlier search (the race fixed in
// #2093), stale and failed data, no-JS, keyboard and five widths.
// Run: NODE_PATH=<dir with playwright> CHROME_PATH=/usr/bin/google-chrome node scripts/verify-seed-finder-browser.cjs
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),fs=require('node:fs');
const assert=require('node:assert/strict');
const PORT=Number(process.env.SEED_FINDER_BROWSER_PORT || 8766),BASE=`http://127.0.0.1:${PORT}`,OUT=process.env.SEED_FINDER_BROWSER_OUTPUT || 'artifacts/seed-finder-browser';
const DATA='https://raw.githubusercontent.com/izworskic/chrisizworski-com/seed-finder-data/seed-finder/';

const offer=(s,o)=>({s,n:o.n||'Cherokee Purple',t:o.t||'Cherokee Purple Tomato',u:`https://example.com/${s}`,p:o.p,sd:o.sd,ps:o.sd?Math.round(o.p/o.sd*1e4)/1e4:undefined,z:o.z||[['Packet',o.p,o.sd??null]],d:o.d,o:o.o,h:o.h,e:o.e,op:o.op,a:o.a});
const crops={
 tomato:{crop:'tomato',label:'Tomato',varieties:[
  {n:'Cherokee Purple',k:'cherokee purple',c:3,o:[
   offer('baker-creek',{p:3.5,sd:25,e:1,op:1,d:[80,80]}),
   offer('territorial',{p:4.95,sd:20,o:1,e:1,op:1,z:[['20 seeds',4.95,20],['100 seeds',14.95,100,0]]}),
   offer('nichols',{p:3.95,e:1,op:1,a:0})]},
  {n:'Sungold',k:'sungold',c:2,o:[offer('johnnys',{n:'Sungold',t:'Sungold Tomato',p:5.95,sd:15,h:1,d:[57,57]}),offer('territorial',{n:'Sungold',t:'Sungold F1',p:6.25,sd:10,h:1})]}]},
 pepper:{crop:'pepper',label:'Pepper',varieties:[
  {n:'Jimmy Nardello',k:'jimmy nardello',c:2,o:[offer('baker-creek',{n:'Jimmy Nardello',t:'Jimmy Nardello Pepper',p:3.75,sd:25,e:1,op:1}),offer('johnnys',{n:'Jimmy Nardello',t:'Jimmy Nardello',p:5.25,sd:30,o:1,op:1})]}]}};
const index=(ageDays,now=Date.now())=>({schema:1,generatedAt:new Date(now-ageDays*864e5).toISOString(),
 stores:[['baker-creek','Baker Creek Heirloom Seeds','MO'],['johnnys',"Johnny's Selected Seeds",'ME'],['territorial','Territorial Seed','OR'],['nichols','Nichols Garden Nursery','OR']].map(([id,name,state])=>({id,name,state,site:`https://example.com/${id}`,offers:100,ok:true})),
 crops:[{crop:'tomato',label:'Tomato',varieties:2,offers:5},{crop:'pepper',label:'Pepper',varieties:1,offers:2}],
 names:[['Cherokee Purple','tomato',3],['Sungold','tomato',2],['Jimmy Nardello','pepper',2]]});

(async()=>{
 const server=spawn('python3',['-u','-m','http.server',String(PORT),'--directory','public'],{stdio:['ignore','pipe','ignore']});
 const ready=new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);setTimeout(()=>reject(new Error('Test server did not start')),10000).unref()});
 let browser;
 const errors=[];
 try{
  await ready;
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  fs.mkdirSync(OUT,{recursive:true});
  // Data routes: fixture JSON, optional delay per crop, optional index failure or age.
  async function open(width,{ageDays=1,failIndex=false,failCrop=false,delay={},delayIndex=0,js=true,query='',now,saveData=false}={}){
   const ctx=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,javaScriptEnabled:js,reducedMotion:'reduce'});
   const page=await ctx.newPage();
   if(saveData)await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true,effectiveType:'3g',downlink:0.4,rtt:400}}));
   if(now)await page.clock.setFixedTime(now);
   page.on('pageerror',e=>errors.push(`${width}: ${e.message}`));
   await page.route('**/*',async route=>{
    const url=route.request().url();
    if(url.startsWith(BASE))return route.continue();
    if(url===DATA+'index.json'){
     if(delayIndex)await new Promise(r=>setTimeout(r,delayIndex));
     if(typeof failIndex==='function'?failIndex():failIndex)return route.fulfill({status:500,body:'error'});
     return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(index(ageDays,now))});
    }
    const m=url.match(/crops\/([a-z-]+)\.json$/);
    if(url.startsWith(DATA)&&m&&crops[m[1]]){
     if(typeof failCrop==='function'?failCrop(m[1]):failCrop)return route.fulfill({status:500,body:'error'});
     if(delay[m[1]])await new Promise(r=>setTimeout(r,delay[m[1]]));
     return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(crops[m[1]])});
    }
    return route.abort();
   });
   await page.goto(`${BASE}/seed-finder/${query}`,{waitUntil:'domcontentloaded'});
   return {ctx,page};
  }
  const overflow=page=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  const search=async(page,q)=>{await page.locator('#finder-q').fill(q);await page.locator('#finder-q').press('Enter');};

  for(const width of [360,390,768,1280,1440]){
   const {ctx,page}=await open(width);
   // First answer: status names the store count and date, search box is in the first screen.
   await page.locator('#finder-status').filter({hasText:/Prices read from 4 seed stores/}).waitFor();
   assert.doesNotMatch(await page.locator('#finder-status').getAttribute('class')||'',/stale/);
   const box=await page.locator('#finder-q').boundingBox();
   assert.ok(box&&box.y+box.height<=900,`search box in first screen at ${width}`);
   assert.equal(await page.locator('#finder-crops button').count(),2);
   assert.equal(await page.locator('#finder-popular li').count(),3);
   await page.screenshot({path:`${OUT}/start-${width}.png`,fullPage:false});
   // Variety answer: one table, listings ordered as the harvest ranked them, sold-out size marked.
   await search(page,'cherokee purple');
   await page.locator('#finder-results .variety').waitFor();
   const rows=page.locator('#finder-results .variety tbody tr');
   assert.equal(await rows.count(),3);
   assert.match(await page.locator('#finder-results .vsum:not([data-packet-answer])').first().innerText(),/3 stores\. Price per seed runs from 14¢ to 25¢\./);
   const answer=page.locator('[data-packet-answer]').first();
   assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H3','submitted search moves focus to its answer');
   assert.ok(await answer.evaluate(el=>el.getBoundingClientRect().top<innerHeight),'summary is on screen after submitting');
   assert.match(await answer.innerText(),/Lowest packet price: \$3\.50 at Baker Creek/);
   assert.match(await answer.innerText(),/Lowest per seed: 14¢ at Baker Creek/);
   assert.match(await answer.innerText(),/shipping and tax not included/);
   assert.match(await rows.nth(1).innerText(),/Territorial/);
   assert.match(await rows.nth(2).innerText(),/Sold out/);
   assert.match(page.url(),/\?q=cherokee%20purple$/);
   assert.ok(await overflow(page)<=1,`no page-level horizontal scroll at ${width}`);
   await rows.nth(1).locator('summary').click();
   assert.match(await rows.nth(1).locator('details').innerText(),/100 seeds: \$14\.95 \(15¢ per seed\), sold out/);
   await page.screenshot({path:`${OUT}/variety-${width}.png`,fullPage:true});
   if(width<=768){
    const table=page.getByRole('table',{name:'Retailer offers for Cherokee Purple'});
    const listing=rows.nth(1);
    const packFields=listing.getByRole('cell');
    assert.equal(await table.count(),1);
    assert.equal(await table.getByRole('columnheader').count(),6,'header associations remain exposed on mobile');
    assert.match(await listing.getByRole('link',{name:'Territorial Seed retailer listing'}).getAttribute('href'),/example\.com\/territorial/);
    assert.match(await packFields.nth(0).innerText(),/Smallest pack\s+\$4\.95\s+20 seeds/);
    assert.match(await packFields.nth(1).innerText(),/Seed count\s+20/);
    assert.match(await packFields.nth(2).innerText(),/Per seed\s+25¢/);
    await listing.scrollIntoViewIfNeeded();
    const sameView=await listing.evaluate(row=>{
     const controls=[row.querySelector('[data-seed-retailer]'),...Array.from(row.querySelectorAll('td')).slice(0,3),row.querySelector('[data-save-pack]')];
     return controls.every(el=>{
      const r=el.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth && el.contains(hit);
     }) && row.closest('.offer-wrap').scrollWidth <= row.closest('.offer-wrap').clientWidth+1;
    });
    assert.equal(sameView,true,`retailer, price, count, unit price and that exact pack’s Save action fit together at ${width}`);
    await page.screenshot({path:`${OUT}/complete-offer-${width}.png`});
   }
   // Saved list: exact pack, quantity, subtotals, persistence and ordered state.
   await page.locator('[data-save-name="Cherokee Purple"]').click();
   const shopping=page.locator('#seed-shopping');
   const retailer=shopping.getByRole('combobox',{name:/Retailer and pack size for Cherokee Purple/});
   await retailer.waitFor();
   assert.equal(await retailer.locator('option').count(),3,'only the two available pack sizes and placeholder');
   const selectedPack=shopping.locator('[data-shopping-selected-pack]');
   assert.equal(await selectedPack.textContent(),'','no selected-pack confirmation before choosing');
   await retailer.focus();
   await retailer.selectOption({index:1});
   assert.equal(await retailer.getAttribute('aria-describedby'),await selectedPack.getAttribute('id'));
   assert.match(await selectedPack.innerText(),/Baker Creek Heirloom Seeds · Packet/);
   assert.match(await selectedPack.innerText(),/25 seeds · \$3\.50 per pack/);
   assert.equal(await retailer.evaluate(el=>document.activeElement===el),true,'native select retains focus after changing');
   if(width===360||width===390){
    await retailer.selectOption({index:2});
    assert.match(await selectedPack.innerText(),/Territorial Seed · 20 seeds/);
    assert.match(await selectedPack.innerText(),/20 seeds · \$4\.95 per pack/);
    assert.doesNotMatch(await selectedPack.innerText(),/Baker Creek|100 seeds/,'replaces old selection and excludes sold-out pack');
    const packFits=await selectedPack.evaluate(p=>{
     const select=p.previousElementSibling.querySelector('select');
     const b=p.getBoundingClientRect(), native=select.getBoundingClientRect();
     const textFits=[...p.children].every(child=>{
      const range=document.createRange();range.selectNodeContents(child);
      return [...range.getClientRects()].every(l=>l.left>=b.left-1&&l.right<=b.right+1);
     });
     return b.top>=native.bottom && b.top-native.bottom<=16 && b.left>=0 && b.right<=innerWidth && textFits;
    });
    assert.equal(packFits,true,'entire wrapped confirmation fits next to the native picker');
    await retailer.selectOption({index:1});
   }
   await shopping.getByRole('spinbutton',{name:/Number of packs/}).fill('3');
   await shopping.getByRole('spinbutton',{name:/Number of packs/}).press('Tab');
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/Selected seed subtotal: \$10\.50/);
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/Baker Creek.*3 packs/);
   assert.match(await selectedPack.innerText(),/25 seeds · \$3\.50 per pack/,'quantity changes do not change per-pack identity or price');
   await page.screenshot({path:`${OUT}/shopping-${width}.png`,fullPage:true});
   assert.ok(await overflow(page)<=1,'shopping list fits viewport');
   await page.reload({waitUntil:'domcontentloaded'});
   await retailer.waitFor();
   assert.equal(await shopping.getByRole('spinbutton').inputValue(),'3');
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/\$10\.50/);
   await shopping.getByRole('checkbox',{name:/Mark Cherokee Purple ordered/}).check();
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/All saved varieties marked ordered/);
   await shopping.getByRole('button',{name:/Remove Cherokee Purple/}).click();
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/0 saved varieties/);
   await page.locator('#finder-results .variety').waitFor();
   // Filters change the answer: in stock drops the sold-out listing; organic keeps one.
   await page.locator('[data-finder-filter="instock"]').check();
   assert.equal(await rows.count(),2);
   await page.locator('[data-finder-filter="organic"]').check();
   assert.equal(await rows.count(),1);
   assert.match(await rows.first().innerText(),/Territorial/);
   assert.match(await answer.innerText(),/Lowest packet price: \$4\.95 at Territorial/);
   assert.doesNotMatch(await answer.innerText(),/Baker Creek/);
   await page.locator('[data-finder-filter="organic"]').uncheck();
   await page.locator('[data-finder-filter="instock"]').uncheck();
   assert.equal(await rows.count(),3);
   // Crop answer, then A to B to A with the chips.
   await page.locator('#finder-crops button',{hasText:'Tomato'}).click();
   await page.locator('#finder-results h2',{hasText:'Tomato'}).waitFor();
   assert.equal(await page.locator('#finder-results .crop-table tbody tr').count(),2);
   await page.locator('#finder-crops button',{hasText:'Pepper'}).click();
   await page.locator('#finder-results h2',{hasText:'Pepper'}).waitFor();
   assert.equal(await page.locator('#finder-q').inputValue(),'Pepper');
   await page.locator('#finder-crops button',{hasText:'Tomato'}).click();
   await page.locator('#finder-results h2',{hasText:'Tomato'}).waitFor();
   assert.equal(await page.locator('#finder-q').inputValue(),'Tomato');
   await page.screenshot({path:`${OUT}/crop-${width}.png`,fullPage:false});
   // Unknown word: a plain dead-end message, not an empty area.
   await search(page,'xyzzy');
   assert.match(await page.locator('#finder-results').innerText(),/No variety matches/);
   await ctx.close();
  }

  // Facts first: lazy verified example -> compare -> exact save -> cancel/confirm replacement.
  for (const width of [360,390,768]) {
   let cropReads=0;
   const {ctx,page}=await open(width,{failCrop:()=>{++cropReads;return false;}});
   await page.locator('#finder-status').filter({hasText:/Prices read from/}).waitFor();
   const example=page.locator('#finder-example');
   assert.equal(await example.evaluate(el=>el.compareDocumentPosition(document.querySelector('.filters'))&Node.DOCUMENT_POSITION_FOLLOWING),4);
   assert.match(await example.locator('summary').innerText(),/check latest Cherokee Purple prices/i);
   assert.equal(cropReads,0,'opening the tool does not fetch the example crop');
   await example.locator('summary').click();
   const exampleOffers=example.locator('#finder-example-offers');
   await exampleOffers.getByText(/25 seeds · \$3\.50\/pack · 14¢\/seed/).waitFor();
   assert.match(await exampleOffers.innerText(),/Territorial Seed · 20 seeds · \$4\.95\/pack · 25¢\/seed/);
   assert.equal(await exampleOffers.locator('li').count(),2);
   assert.equal(cropReads,1);
   await page.screenshot({path:OUT+'/promotion-example-'+width+'.png'});
   await example.getByRole('link',{name:'Compare Cherokee Purple'}).click();
   const table=page.getByRole('table',{name:'Retailer offers for Cherokee Purple'});
   await table.waitFor();
   assert.equal(await example.isVisible(),false);
   assert.equal(new URL(page.url()).searchParams.get('q'),'Cherokee Purple');
   assert.equal(cropReads,1,'the Compare link reuses the validated crop');
   assert.equal(await table.getByRole('button',{name:/^Save .*seed pack from/}).count(),2,'only current, counted, available packs have direct save');
   const baker=table.getByRole('button',{name:'Save 25-seed pack from Baker Creek Heirloom Seeds'});
   const bakerAction=baker.locator('..');
   assert.equal(await baker.evaluate(button=>{
    const unit=button.closest('tr').querySelector('td.per');
    return (unit.compareDocumentPosition(button)&Node.DOCUMENT_POSITION_FOLLOWING)===Node.DOCUMENT_POSITION_FOLLOWING&&
      unit.getBoundingClientRect().top<=button.getBoundingClientRect().top;
   }),true,'merchant price/count/unit facts are before the action in DOM and render');
   await baker.click();
   const feedback=table.getByRole('row').filter({hasText:'Baker Creek Heirloom Seeds'}).getByRole('status');
   await feedback.filter({hasText:'Saved 25-seed pack on this browser.'}).waitFor();
   assert.equal(await feedback.evaluate(el=>document.activeElement===el),true,'focus follows the non-button saved status');
   assert.equal(await baker.count(),0,'saved state is not an enabled lookalike button');
   assert.equal(await feedback.getAttribute('data-saved-pack-status'),'');
   await feedback.scrollIntoViewIfNeeded();
   await page.screenshot({path:OUT+'/promotion-saved-'+width+'.png'});
   await feedback.locator('..').getByRole('link',{name:'Open saved packets'}).click();
   const shop=page.locator('#seed-shopping'), exact=shop.locator('[data-shopping-selected-pack]');
   await exact.getByText(/25 seeds · \$3\.50 per pack/).waitFor();
   assert.match(await exact.innerText(),/Baker Creek Heirloom Seeds · Packet/);
   const territorial=table.getByRole('button',{name:'Save 20-seed pack from Territorial Seed'});
   await territorial.click();
   const territorialRow=table.getByRole('row').filter({hasText:'Territorial Seed'});
   const replacement=territorialRow.getByRole('status');
   await replacement.filter({hasText:/Replace 25-seed Packet from Baker Creek Heirloom Seeds with 20 seeds from Territorial Seed\?/}).waitFor();
   assert.match(await exact.innerText(),/25 seeds · \$3\.50 per pack/,'opening replacement has no write side effect');
   await replacement.scrollIntoViewIfNeeded();
   // Put the previous retailer's price where the old sticky generic Save covered it.
   // Both price strings and the exact replacement action must remain readable/hittable.
   const unobstructed=await table.evaluate(el=>{
    const previous=Array.from(el.tBodies[0].rows).find(row=>row.cells[0].textContent.includes('Baker Creek Heirloom Seeds'));
    const selected=Array.from(el.tBodies[0].rows).find(row=>row.cells[0].textContent.includes('Territorial Seed'));
    const amount=(row,price)=>{
     const cell=row.cells[1];
     const text=Array.from(cell.childNodes).find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()===price);
     if(!text)return null;
     const range=document.createRange();range.selectNodeContents(text);
     return {el:cell,range};
    };
    const old=amount(previous,'$3.50'), next=amount(selected,'$4.95');
    const replace=selected.querySelector('[data-replace-pack]');
    if(!old||!next||!replace)return false;
    window.scrollBy({top:old.range.getBoundingClientRect().top-17,behavior:'instant'});
    const hit=(node,r)=>r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&
     node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    const oldRect=old.range.getBoundingClientRect(), nextRect=next.range.getBoundingClientRect();
    const replaceRect=replace.getBoundingClientRect();
    const generic=el.closest('.variety').querySelector('.save-variety').getBoundingClientRect();
    const overlaps=(r,s)=>r.left<s.right&&s.left<r.right&&r.top<s.bottom&&s.top<r.bottom;
    return Math.abs(oldRect.top-17)<2&&hit(old.el,oldRect)&&hit(next.el,nextRect)&&hit(replace,replaceRect)&&
     [oldRect,nextRect,replaceRect].every(r=>!overlaps(r,generic));
   });
   assert.equal(unobstructed,true,'Baker Creek $3.50, Territorial $4.95 and exact replacement remain unobstructed during scroll at '+width);
   await page.screenshot({path:OUT+'/nonoverlap-replace-'+width+'.png'});
   await territorialRow.getByRole('button',{name:'Keep saved pack'}).click();
   await replacement.filter({hasText:'Kept the pack already saved.'}).waitFor();
   assert.equal(await territorial.evaluate(el=>document.activeElement===el),true);
   assert.match(await exact.innerText(),/25 seeds · \$3\.50 per pack/,'cancel keeps the original pack and cost');
   await territorial.click();
   await territorialRow.getByRole('button',{name:'Replace saved pack with 20-seed pack from Territorial Seed'}).click();
   await exact.getByText(/20 seeds · \$4\.95 per pack/).waitFor();
   assert.match(await exact.innerText(),/Territorial Seed/);
   assert.match(await territorialRow.getByRole('status').innerText(),/Saved 20-seed pack/);
   assert.equal(await baker.count(),1,'the previous selected offer is again offered as a save action');
   assert.match(await shop.locator('[data-shopping-summary]').innerText(),/1 saved variety/);
   assert.ok(await overflow(page)<=1);
   await page.reload({waitUntil:'domcontentloaded'});
   await exact.getByText(/20 seeds · \$4\.95 per pack/).waitFor();
   await ctx.close();
  }
  // Compact layout and opt-in data budget under a simulated constrained phone.
  for(const width of [360,390]){
   let cropReads=0;
   const {ctx,page}=await open(width,{saveData:true,delayIndex:420,delay:{tomato:560},failCrop:()=>{++cropReads;return false;}});
   const field=page.locator('#finder-q'), example=page.locator('#finder-example'), ledger=page.locator('#packet-ledger');
   await field.waitFor();
   assert.equal(await page.evaluate(()=>navigator.connection.saveData),true);
   await ledger.getByRole('heading',{name:'Same tomato, different value'}).waitFor();
   const initialLedger=await ledger.innerText();
   assert.match(initialLedger,/Past example, Dec 1, 2026/);
   assert.match(initialLedger,/MIgardener\s+\$2\.20 for 25 seeds\s+8\.8¢ per seed/);
   assert.match(initialLedger,/Burpee\s+\$7\.95 for 100 seeds\s+7\.95¢ per seed/);
   assert.match(initialLedger,/Past prices, before shipping and tax/);

   assert.equal(await page.locator('nav[aria-label="Garden tools and farm"] a').count(),5,'all useful navigation links remain available');
   const ready=await page.evaluate(()=>{
    const field=document.querySelector('#finder-q').getBoundingClientRect(), proof=document.querySelector('#packet-ledger').getBoundingClientRect(), facts=document.querySelector('.packet-ledger-packs').getBoundingClientRect();
    return field.top<350&&field.bottom<proof.top&&facts.bottom<500&&proof.bottom<540&&document.documentElement.scrollWidth<=innerWidth&&
     Array.from(document.querySelectorAll('.site-nav a')).every(link=>link.getBoundingClientRect().height>=44);
   });
   assert.equal(ready,true,'search and actual dated example facts are visible early at '+width);
   await page.locator('#finder-status').filter({hasText:/Prices read from/}).waitFor();
   assert.equal(cropReads,0,'cold start on Save Data never reads the example crop');
   assert.ok(await page.getByRole('group',{name:'Browse by crop',exact:true}).getByRole('button',{name:'Tomato',exact:true}).isVisible());
   assert.equal(await example.locator('#finder-example-offers').isVisible(),false);
   // Explicit navigation wins; there is precisely one search crop request.
   await search(page,'Tomato');
   await page.locator('#finder-results h2',{hasText:'Tomato'}).waitFor();
   assert.equal(cropReads,1);
   assert.equal(await ledger.isVisible(),false,'historical example does not compete with current results');
   await search(page,'');
   assert.equal(await ledger.innerText(),initialLedger);
   await example.getByText(/14¢\/seed/).waitFor();
   assert.equal(cropReads,1,'showing validated offers from a successfully loaded crop is cache-only');
   await page.screenshot({path:OUT+'/cached-proof-'+width+'.png'});
   await ctx.close();
  }

  // One verified example is enough, but not an excuse to list an unknown-count or sold-out comparable.
  {
   const {ctx,page}=await open(390);
   const oneOption={...crops.tomato,varieties:crops.tomato.varieties.map(v=>v.n==='Cherokee Purple'?{...v,o:v.o.map(o=>o.s==='territorial'?{...o,a:0}:o.s==='nichols'?{...o,a:undefined}:o)}:v)};
   await page.route(DATA+'crops/tomato.json',route=>route.fulfill({json:oneOption}));
   await page.locator('#finder-status').filter({hasText:/Prices read from/}).waitFor();
   const example=page.locator('#finder-example');
   await example.locator('summary').click();
   await example.getByText(/14¢\/seed/).waitFor();
   assert.equal(await example.locator('#finder-example-offers li').count(),1);
   await example.getByRole('link',{name:'Compare Cherokee Purple'}).click();
   const table=page.getByRole('table',{name:'Retailer offers for Cherokee Purple'});
   await table.waitFor();
   assert.equal(await table.getByRole('row').count(),4,'unpriced-by-seed and sold-out listings remain visible');
   assert.equal(await table.getByRole('button',{name:/^Save .*seed pack from/}).count(),1,'neither unknown count nor sold-out pack receives direct save');
   await ctx.close();
  }
  {
   const {ctx,page}=await open(390,{ageDays:30});
   await page.locator('#finder-status.stale').waitFor();
   assert.match(await page.locator('#packet-ledger').innerText(),/Past prices, before shipping and tax/);
   const example=page.locator('#finder-example');
   await example.locator('summary').click();
   await example.getByText(/A current example is not available/).waitFor();
   assert.equal(await example.getByRole('link',{name:/Compare Cherokee Purple/}).isVisible(),false);
   assert.equal(await example.locator('#finder-example-offers').isVisible(),false);
   await search(page,'Cherokee Purple');
   await page.getByRole('table',{name:'Retailer offers for Cherokee Purple'}).waitFor();
   assert.equal(await page.locator('[data-save-pack]').count(),0,'historical data cannot open direct save');
   await ctx.close();
  }

  // Decision edge case: the cheapest packet and lowest per seed can be different.
  // A sold-out bargain and duplicate listings must not masquerade as another store.
  {
   const {ctx,page}=await open(390);
   const special={crop:'tomato',label:'Tomato',varieties:[
    {n:'Cherokee Purple',o:[
     offer('nichols',{p:0.50,sd:100,a:0}),
     offer('baker-creek',{p:2,sd:10}),
     offer('baker-creek',{p:3,sd:10}),
     offer('territorial',{p:4,sd:100})]},
    {n:'Sungold',o:[offer('johnnys',{p:1,sd:20,a:0})]}]};
   await page.route(DATA+'crops/tomato.json',route=>route.fulfill({json:special}));
   await page.locator('#finder-status').filter({hasText:/Prices read from/}).waitFor();
   await search(page,'Cherokee Purple');
   const answer=page.locator('[data-packet-answer]').first();
   assert.match(await answer.innerText(),/Lowest packet price: \$2\.00 at Baker Creek/);
   assert.match(await answer.innerText(),/Lowest per seed: 4\.0¢ at Territorial/);
   assert.doesNotMatch(await answer.innerText(),/Nichols/);
   await search(page,'Tomato');
   const crop=page.locator('.crop-table tbody tr');
   assert.deepEqual(await crop.first().locator('td').allTextContents(),['3','$2.00–$4.00','4.0¢']);
   assert.match(await crop.nth(1).innerText(),/No in-stock pack/);
   await page.locator('[data-finder-filter="organic"]').check();
   assert.match(await page.locator('#finder-results').innerText(),/Nothing matches those filters/);
   await ctx.close();
  }

  // An index response must not erase a visitor's unsubmitted draft search.
  for (const failIndex of [false,true]) {
   const {ctx,page}=await open(390,{delayIndex:1200,failIndex});
   await page.locator('#finder-q').fill('Cherokee Pur');
   await page.locator('#finder-status').filter({hasText:failIndex?/did not load/:/Prices read from/}).waitFor();
   assert.equal(await page.locator('#finder-q').inputValue(),'Cherokee Pur');
   await ctx.close();
  }

  // A transient feed failure has an actionable fallback without a page reload.
  {
   let attempts=0;
   const {ctx,page}=await open(360,{failIndex:()=>++attempts===1,delayIndex:180});
   await page.locator('#finder-q').fill('Cherry');
   const retry=page.getByRole('button',{name:'Retry prices'});
   await retry.waitFor();
   assert.equal(await page.getByRole('link',{name:'Browse retailer websites'}).getAttribute('href'),'#finder-stores-heading');
   await page.screenshot({path:`${OUT}/index-retry-360.png`});
   await retry.click();
   await page.locator('#finder-status').filter({hasText:/Prices read from/}).waitFor();
   assert.equal(await page.locator('#finder-q').inputValue(),'Cherry');
   assert.equal(await retry.isVisible(),false);
   assert.equal(attempts,2);
   await ctx.close();
  }
  {
   let attempts=0;
   const {ctx,page}=await open(390,{failCrop:crop=>crop==='tomato'&&++attempts===1});
   await page.locator('#finder-status').filter({hasText:/Prices read from/}).waitFor();
   await search(page,'Cherokee Purple');
   await page.getByRole('button',{name:'Retry this search'}).waitFor();
   await page.screenshot({path:`${OUT}/search-retry-390.png`});
   await page.getByRole('button',{name:'Retry this search'}).click();
   await page.getByRole('table',{name:'Retailer offers for Cherokee Purple'}).waitFor();
   assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H3');
   assert.equal(attempts,2);
   assert.match(page.url(),/q=Cherokee%20Purple$/);
   await ctx.close();
  }

  // Hydrate the saved URL query once; background index recovery cannot overwrite a draft.
  {
   let attempts=0;
   const {ctx,page}=await open(390,{query:'?q=Tomato',failIndex:()=>++attempts<3,delayIndex:550});
   const input=page.locator('#finder-q');
   const retry=page.getByRole('button',{name:'Retry prices'});
   const status=page.locator('#finder-status');
   await input.fill('Pepper');
   await retry.waitFor();
   assert.equal(await input.inputValue(),'Pepper','initial failed deep-link load must retain an edited draft');
   await retry.click();
   await status.filter({hasText:/Loading the latest price read/}).waitFor();
   await input.fill('Pepper N');
   await retry.waitFor();
   assert.equal(await input.inputValue(),'Pepper N','a failed retry must retain edits typed during the request');
   assert.equal(await input.evaluate(el=>document.activeElement===el),true,'failed background recovery preserves focus');
   assert.equal(new URL(page.url()).searchParams.get('q'),'Tomato');
   await retry.click();
   await status.filter({hasText:/Loading the latest price read/}).waitFor();
   await input.fill('Pepper Jimmy');
   await input.press('Home');
   await page.locator('#finder-results h2',{hasText:'Tomato'}).waitFor();
   assert.equal(await input.inputValue(),'Pepper Jimmy','successful retry restores committed results without replacing the draft');
   assert.deepEqual(await input.evaluate(el=>[document.activeElement===el,el.selectionStart]),[true,0],'recovery preserves native focus and caret');
   assert.equal(new URL(page.url()).searchParams.get('q'),'Tomato');
   assert.equal(attempts,3);
   await input.press('Enter');
   await page.locator('#finder-results h3',{hasText:'Jimmy Nardello'}).waitFor();
   assert.equal(new URL(page.url()).searchParams.get('q'),'Pepper Jimmy','only explicit submission commits the draft');
   await ctx.close();
  }

  // An incoming guide link should expose the real price and the save action without scrolling.
  for(const width of [360,390,768,1280,1440]){
   const {ctx,page}=await open(width,{query:'?q=Cherokee%20Purple%20tomato'});
   const save=page.getByRole('button',{name:'Save variety',exact:true});
   await save.waitFor({timeout:5000});
   const box=await save.boundingBox();
   await page.screenshot({path:OUT+'/variety-'+width+'.png'});
   assert.ok(box.y+box.height<=844,'first screen at '+width+' ends at '+(box.y+box.height));
   assert.match(await page.locator('[data-packet-answer]').innerText(),/\$3.50/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
   await save.click();
   await page.getByRole('link',{name:'Plan when to start tomatoes in Michigan'}).click();
   await page.locator('#savedVarieties').waitFor({timeout:5000});
   assert.match(await page.locator('#savedVarieties').innerText(),/Cherokee Purple/);
   assert.doesNotMatch(page.url(),/Cherokee/);
   await page.selectOption('#citySel','grayling');
   assert.match(await page.locator('#cropTitle').innerText(),/Tomatoes near Grayling/);
   assert.equal(await page.locator('#cropSteps li').count(),3);
   await page.screenshot({path:OUT+'/local-plan-'+width+'.png'});
   const [file]=await Promise.all([page.waitForEvent('download',{timeout:5000}),page.locator('#cropDates').click()]);
   const calendar=fs.readFileSync(await file.path(),'utf8');
   assert.equal((calendar.match(/BEGIN:VEVENT/g)||[]).length,3);
   assert.match(calendar,/tomatoes near Grayling/);
   assert.match(calendar,/SUMMARY:Harden off tomatoes near Grayling/);
   assert.doesNotMatch(calendar,/undefined/);
   assert.doesNotMatch(calendar,/Cherokee|Pepper/);
   await page.reload();await page.locator('#cropDates').waitFor({timeout:5000});
   assert.equal(await page.inputValue('#citySel'),'grayling');
   await page.locator('#seasonLink').click();
   await page.locator('#sp-book').waitFor();
   assert.match(await page.locator('#sp-answer').innerText(),/Grayling/i);
   assert.match(await page.locator('#sp-crop option:checked').innerText(),/Cherokee Purple/);
   assert.doesNotMatch(page.url(),/Cherokee/);
   assert.ok(await overflow(page)<=1);
   await ctx.close();
  }
  // One packet from winter shopping through actual harvest. Local records
  // remain distinct from estimates, other packets, and a second bed.
  {
   const {ctx,page}=await open(390,{now:new Date('2026-12-18T17:00:00Z'),query:'?q=Cherokee%20Purple%20tomato'});
   page.setDefaultTimeout(6000);
   const byId=id=>page.locator('#'+id);
   const step=name=>page.locator('[data-step="'+name+'"]').click();
   const action=name=>byId('sp-book').getByRole('button',{name,exact:true}).click();
   const record=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fvfFieldJournalV1')));
   const revisit=async day=>{
    await page.clock.setFixedTime(new Date(day+'T17:00:00Z'));
    await page.goto(BASE+'/michigan-gardening/');
    await byId('sp-book').waitFor();
   };
   const selected=()=>page.locator('#sp-crop option:checked').innerText();
   const town=async value=>{
    await byId('sp-change').click();await byId('sp-place').fill(value);await byId('sp-place').press('Enter');
   };
   await page.getByRole('button',{name:'Save variety',exact:true}).click();
   await search(page,'Sungold');
   await page.getByRole('button',{name:'Save variety',exact:true}).click();
   await page.locator('.shopping-item').filter({hasText:'Sungold'}).getByRole('link',{name:/through harvest/}).click();
   await byId('sp-book').waitFor();
   assert.match(await selected(),/Sungold/);
   assert.doesNotMatch(page.url(),/Sungold/);
   assert.match(await byId('sp-answer').innerText(),/Mar 14 to Mar 28, 2027/);
   await byId('sp-days').fill('57');await action('Check timing');
   assert.match(await byId('sp-extra').innerText(),/Jul 5, 2027/);
   await town('Adrian');
   assert.match(await byId('sp-extra').innerText(),/No typical fall frost/);
   await town('Grayling');
   assert.match(await byId('sp-answer').innerText(),/Apr 15 to Apr 29/);
   await town('Atlantis');
   assert.match(await byId('sp-error').innerText(),/Grayling/);
   await byId('sp-place').fill('48706');await byId('sp-place').press('Enter');
   await page.screenshot({path:OUT+'/garden-winter.png'});
   await revisit('2027-03-20');
   assert.match(await selected(),/Sungold/);
   await page.locator('.sp-tray summary').click();
   await byId('sp-sown').fill('2027-03-19');await action('Save date');
   assert.equal(await record(),null);
   await revisit('2027-05-28');
   assert.match(await byId('sp-extra').innerText(),/Started indoors Mar 19/);
   await page.screenshot({path:OUT+'/garden-spring.png'});
   await action('Record a planting');
   assert.equal(await byId('fj-plant-date').inputValue(),'');
   assert.equal(await byId('fj-packet').inputValue(),'57');
   assert.match(await byId('fj-start-note').innerText(),/Mar 19, 2027/);
   assert.match(await byId('fj-crop').inputValue(),/Sungold/);
   assert.equal(await byId('fj-town').inputValue(),'bay-city');
   assert.equal(await record(),null);
   const plant=async bed=>{
    await byId('fj-bed').fill(bed);
    await byId('fj-plant-date').fill('2027-05-27');
    await page.locator('#fj-plant-form button').click();
   };
   await plant('East bed');
   // A shopping list is disposable. The planted crop must survive it.
   assert.equal((await record()).plantings[0].guideCropId,'tomatoes');
   await page.evaluate(()=>localStorage.removeItem('ciz:seed-finder:shopping:v1'));
   await revisit('2027-07-26');
   assert.match(await selected(),/East bed/);
   assert.match(await byId('sp-extra').getByRole('link',{name:'Inspect for pests'}).getAttribute('href'),/crop=tomatoes&zip=48706/);
   await page.screenshot({path:OUT+'/garden-summer.png'});
   await action('Record a note');
   await byId('fj-note').fill('First cluster starting to turn.');
   await page.locator('#fj-entry-form button').click();
   await step('plant');await action('Record a planting');await plant('West bed');
   await revisit('2027-10-01');
   assert.match(await selected(),/West bed/);
   assert.match(await byId('sp-answer').innerText(),/No weighed harvest/);
   await byId('sp-crop').selectOption({label:'Sungold · tomato · East bed · May 27, 2027'});
   await action('Log a harvest');
   assert.equal(await byId('fj-kind').inputValue(),'harvest-weight');
   await byId('fj-usable-weight').fill('2');await byId('fj-discard-weight').fill('0.5');
   await page.locator('#fj-entry-form button').click();
   const data=await record();
   assert.equal(data.entries.length,2);
   assert.ok(data.entries.every(e=>e.plantingId===data.plantings[0].id));
   await page.locator('#fj-entry-form .sp-back').click();
   assert.ok(await byId('sp-answer').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
   await page.reload();
   assert.match(await selected(),/East bed/);
   assert.match(await byId('sp-answer').innerText(),/2 lb usable/);
   // The global Journal shortcut must also respect the chosen bed, even
   // though the last planted bed is West. Never transfer an unsaved note.
   await page.locator('.farm-path a[href="#field-journal"]').click();
   assert.equal(await byId('fj-selected').inputValue(),data.plantings[0].id);
   await byId('fj-note').fill('Unfinished East bed note');
   page.once('dialog',dialog=>dialog.dismiss());
   await byId('fj-selected').selectOption(data.plantings[1].id);
   assert.equal(await byId('fj-selected').inputValue(),data.plantings[0].id);
   assert.equal(await byId('fj-note').inputValue(),'Unfinished East bed note');
   await page.locator('.farm-path a[href="#garden-season"]').click();
   assert.doesNotMatch(page.url(),/Sungold|East|West/);
   assert.ok(await overflow(page)<=1);
   await page.screenshot({path:OUT+'/garden-harvest.png'});
   await byId('sp-crop').selectOption({label:'Sungold · tomato · West bed · May 27, 2027'});
   assert.match(await byId('sp-answer').innerText(),/No weighed harvest/);
   await ctx.close();
  }
  // Start on the publication homepage, save a local plan, follow the
  // calendar and come back through the same navigation as other tools.
  {
   const {ctx,page}=await open(390,{now:new Date('2026-12-15T17:00:00Z')});
   page.setDefaultTimeout(7000);
   await page.goto(BASE+'/');
   const gardenLinks=page.locator('#home-shelf-garden a[href="/michigan-gardening/"]');
   assert.equal(await gardenLinks.and(page.locator('[data-placement="home-featured"]')).count(),1);
   const allGardenTools=gardenLinks.and(page.locator('[data-placement="home-shelf-garden"]'));
   assert.equal(await allGardenTools.count(),1);
   assert.match(await allGardenTools.innerText(),/See all garden tools/i);
   await allGardenTools.click();
   await page.locator('#sp-book').waitFor();
   assert.ok(await page.locator('#sp-actions').evaluate(el=>el.getBoundingClientRect().bottom<=844));
   await page.screenshot({path:OUT+'/garden-home-390.png'});
   await page.locator('#sp-change').click();
   await page.locator('#sp-place').fill('Grayling');
   await page.locator('#sp-place').press('Enter');
   for(const label of ['Carrots','Peppers']){
    await page.locator('#sp-crop').selectOption({label});
    await page.locator('#sp-save').click();
   }
   assert.equal(await page.locator('#sp-items button').count(),2);
   assert.match(await page.locator('#sp-items').innerText(),/40°F/);
   assert.match(await page.locator('#sp-items').innerText(),/Apr 15 to Apr 29, 2027/);
   await page.locator('#sp-count').click();
   await page.screenshot({path:OUT+'/garden-saved-390.png'});
   await page.locator('#sp-items button').filter({hasText:'Peppers'}).click();
   await page.locator('[data-step="plant"]').click();
   await page.locator('.farm-path a[href="#garden-tools"]').click();
   assert.match(await page.locator('#sp-frost').getAttribute('href'),/station=grayling/);
   await page.locator('#sp-calendar').click();
   await page.locator('#citySel').waitFor();
   assert.equal(await page.locator('#citySel').inputValue(),'grayling');
   assert.match(page.url(),/crop=peppers/);
   await page.locator('.farm-path a').first().click();
   await page.locator('#sp-book').waitFor();
   assert.equal(await page.locator('#sp-crop option:checked').innerText(),'Peppers');
   assert.equal(await page.locator('[data-step=plant]').getAttribute('aria-pressed'),'true');
   assert.match(await page.locator('#sp-change').innerText(),/Grayling/);
   await page.locator('#garden-find').fill('watering');
   const journalMatch=page.locator('[data-hub-search-results] a[href="#field-journal"]');
   await journalMatch.click();
   await page.locator('#field-journal[open]').waitFor();
   await page.locator('#field-journal > summary').click();
   assert.equal(await page.locator('#field-journal').evaluate(e=>e.open),false);
   assert.equal(new URL(page.url()).hash,'#field-journal');
   await journalMatch.press('Enter');
   assert.ok(await page.locator('#field-journal').evaluate(e=>e.open));
   await page.locator('.farm-path a[href="#garden-month-title"]').click();
   assert.ok(await page.locator('#garden-month-title').isVisible());
   await ctx.close();
  }
  // From Chris's guide to a planned date, then a real observation in the existing journal.
  for (const width of [360,390,768,1280]) {
   const {ctx,page}=await open(width,{now:new Date('2027-08-25T18:00:00Z')});
   const byId=id=>page.locator('#'+id);
   await page.goto(BASE+'/heirloom-tomatoes-michigan/');
   await byId('tp-planner').waitFor();
   assert.match(await byId('tp-out').innerText(),/Jul 23 – Jul 31/);
   await byId('tp-later').focus();
   await page.keyboard.press('Enter');
   assert.match(await byId('tp-out').innerText(),/Aug 6 – Aug 14/);
   await byId('tp-sooner').click();
   await byId('tp-place').selectOption('adrian');
   assert.match(await byId('tp-out').innerText(),/Fall reference unavailable/);
   await byId('tp-place').selectOption('bay-city');
   await byId('tp-summary').click();
   assert.equal(await page.locator('.tp-choose').count(),10);
   await page.locator('.tp-choose').filter({hasText:'Aunt Ruby'}).click();
   assert.match(await byId('tp-out').innerText(),/Aug 20/);
   assert.ok(await overflow(page)<=1,'full variety name fits the viewport');
   await byId('tp-variety').selectOption('Stupice');
   await page.locator('#tp-planner details').first().locator('summary').click();
   await byId('tp-away-start').fill('2027-07-28');
   assert.ok(await byId('tp-save').isDisabled());
   await byId('tp-away-end').fill('2027-08-04');
   assert.match(await byId('tp-out').innerText(),/during your trip/);
   await page.locator('#tp-planner').screenshot({path:OUT+'/tomato-plan-'+width+'.png'});
   await byId('tp-save').click();
   const storage=await page.evaluate(()=>[localStorage.fvfTomatoPlansV1,localStorage.getItem('fvfFieldJournalV1')]);
   assert.doesNotMatch(storage[0],/07-28|08-04/);
   assert.equal(storage[1],null);
   await page.locator('#tp-message a').click();
   const home=byId('tomato-plans');
   await home.getByRole('button',{name:'Record actual transplant'}).click();
   assert.equal(await byId('fj-plant-date').inputValue(),'');
   assert.equal(await byId('fj-crop').inputValue(),'Stupice tomato · Bay City');
   await byId('fj-bed').fill('Waterfront');
   await byId('fj-plant-date').fill('2027-06-15');
   await page.locator('#fj-plant-form button').click();
   await home.getByText(/Revised first pick.*Aug 6 – Aug 14/).waitFor();
   await home.getByRole('button',{name:'Log first ripe tomato'}).click();
   assert.equal(await byId('fj-kind').inputValue(),'first-ripe-harvest');
   await byId('fj-entry-date').fill('2027-08-15');
   await page.locator('#fj-entry-form button').click();
   await home.getByText(/61 days after transplant/).waitFor();
   await page.reload();
   await home.getByText(/61 days after transplant/).waitFor();
   assert.ok(await overflow(page)<=1,'saved tomato plan fits the viewport');
   await home.screenshot({path:OUT+'/tomato-home-'+width+'.png'});
   page.once('dialog',dialog=>dialog.accept());
   await home.getByRole('button',{name:'Remove plan'}).click();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.fvfFieldJournalV1).entries.length),1);
   await ctx.close();
  }
  // Exercise the existing public guide handoff instead of pinning the q parser's syntax.
  {
   const {ctx,page}=await open(390);
   await page.goto(BASE+'/heirloom-tomatoes-michigan/',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Compare Cherokee Purple seed prices'}).click();
   await page.locator('#finder-results h3').filter({hasText:/Cherokee Purple Tomato/}).waitFor();
   assert.equal(new URL(page.url()).searchParams.get('q'),'Cherokee Purple tomato');
   assert.equal(await page.locator('#finder-results .variety').count(),1);
   await ctx.close();
  }

  // Saved identity is crop + variety, not a broad search or a different crop's match.
  {
   const {ctx,page}=await open(390,{query:'?q=Cherokee%20Purple'});
   await page.locator('[data-save-name="Cherokee Purple"]').click();
   const shopping=page.locator('#seed-shopping');
   const view=shopping.getByRole('button',{name:'View seed: Cherokee Purple (tomato)'});
   await view.click();
   await page.locator('#finder-results h3').filter({hasText:/Cherokee Purple Tomato/}).waitFor();
   assert.match(page.url(),/q=Cherokee%20Purple&crop=tomato$/);
   assert.equal(await page.locator('#finder-results .variety').count(),1);
   assert.equal(await shopping.evaluate(el=>el.open),false);
   assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H3');
   await page.screenshot({path:`${OUT}/saved-focus-390.png`,fullPage:false});
   await page.locator('[data-finder-filter="organic"]').check();
   await page.waitForFunction(()=>document.querySelectorAll('#finder-results tbody tr').length===1);
   assert.equal(await page.locator('#finder-results tbody tr').count(),1);
   assert.match(page.url(),/&crop=tomato$/);
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#finder-results .variety').waitFor();
   assert.equal(await page.locator('#finder-results .variety').count(),1);
   assert.equal(await shopping.evaluate(el=>el.open),false);
   await page.getByRole('button',{name:'Back to saved seeds'}).click();
   assert.equal(await shopping.evaluate(el=>el.open),true);
   assert.equal(await page.evaluate(()=>document.activeElement.tagName),'SUMMARY');
   assert.equal(new URL(page.url()).search,'');
   await view.waitFor();
   await page.goto(BASE+'/seed-finder/?q=Missing&crop=pepper');
   await page.getByText('This variety is not in the latest price feed.',{exact:false}).waitFor();
   assert.equal(await page.locator('#finder-results .variety').count(),0);
   assert.ok(await page.getByRole('button',{name:'Back to saved seeds'}).isVisible());
   await ctx.close();
  }

  // Saved list: destination opt-in, shipping-inclusive answer, and missing store coverage.
  for(const width of [390,1280]) {
   const {ctx,page}=await open(width,{query:'?q=Cherokee%20Purple',now:Date.parse('2026-12-04')});
   await page.locator('[data-save-name="Cherokee Purple"]').click();
   const shopping=page.locator('#seed-shopping');
   await shopping.getByText('Compare one retailer',{exact:true}).click();
   const destination=shopping.getByRole('checkbox',{name:/Shipping to the contiguous U.S./});
   assert.equal(await destination.isChecked(),false);
   assert.equal(await shopping.getByText(/Lowest estimate shown/).count(),0);
   await destination.check();
   await shopping.getByText('Lowest estimate shown: Baker Creek · $3.50',{exact:true}).waitFor();
   await shopping.getByText('Baker Creek · $3.50',{exact:true}).click();
   await shopping.getByText(/Seeds \$3.50 \+ standard shipping \$0.00/).waitFor();
   await shopping.getByRole('link',{name:'Check Baker Creek shipping policy'}).waitFor();
   await shopping.getByText("Johnny's · Not ranked",{exact:true}).click();
   await shopping.getByText(/Cherokee Purple · tomato: no eligible in-stock packet/).waitFor();
   await page.screenshot({path:`${OUT}/single-retailer-${width}.png`,fullPage:false});
   const qty=shopping.getByRole('spinbutton',{name:/Number of packs/});
   await qty.fill('2');await qty.press('Tab');
   await shopping.getByText('Lowest estimate shown: Baker Creek · $7.00',{exact:true}).waitFor();
   assert.ok(await overflow(page)<=1);
   await shopping.getByRole('checkbox',{name:/Mark Cherokee Purple ordered/}).check();
   assert.equal(await shopping.getByText('Compare one retailer',{exact:true}).isVisible(),false);
   await ctx.close();
  }

  // Multi-retailer planning and return: compare two varieties, then reject stale or failed feeds.
  {
   const {ctx,page}=await open(390,{query:'?q=Cherokee%20Purple'});
   const shopping=page.locator('#seed-shopping');
   await page.locator('[data-save-name="Cherokee Purple"]').click();
   await shopping.getByRole('combobox',{name:/Cherokee Purple/}).selectOption({index:1});
   await search(page,'Sungold');
   await page.locator('[data-save-name="Sungold"]').click();
   await shopping.getByRole('combobox',{name:/Sungold/}).selectOption({index:1});
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/\$9\.45/);
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/Johnny/);
   // A later visit to the same browser has the selections but cannot quote stale costs.
   await page.route(DATA+'index.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(index(30))}));
   await page.reload({waitUntil:'domcontentloaded'});
   await shopping.getByText(/Price feed is stale or undated/).first().waitFor();
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/No confirmed subtotal yet/);
   const staleAnswer=page.locator('[data-packet-answer]').first();
   assert.match(await staleAnswer.innerText(),/for reference only/);
   assert.doesNotMatch(await staleAnswer.innerText(),/Lowest packet price/);
   assert.equal(await shopping.getByRole('combobox').count(),0);
   assert.equal(await shopping.locator('[data-shopping-selected-pack]').count(),0,'stale options do not imply a current selection');
   assert.match(await shopping.locator('[data-shopping-body]').innerText(),/Last saved:.*\$3\.50/);
   await page.route(DATA+'index.json',route=>route.fulfill({status:500,body:'error'}));
   await page.reload({waitUntil:'domcontentloaded'});
   await page.locator('#finder-status',{hasText:/did not load/}).waitFor();
   assert.equal(await page.locator('#finder-example').isVisible(),false,'an unavailable example stays hidden on deep-linked saved results');
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/Current prices unavailable/);
   assert.equal(await shopping.locator('[data-shopping-selected-pack]').count(),0,'no false current identity when the feed fails');
   assert.match(await shopping.locator('[data-shopping-body]').innerText(),/Last saved:/);
   await page.screenshot({path:`${OUT}/shopping-unavailable.png`,fullPage:true});
   page.on('dialog',d=>d.accept());
   await shopping.getByRole('button',{name:'Clear saved list'}).click();
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/0 saved varieties/);
   await ctx.close();
  }


  // Weekly price observation: existing saved choice survives a price update, historical
  // observation loads only on request, and an unresolved hold removes it from the subtotal.
  {
   const {ctx,page}=await open(390,{query:'?q=Cherokee%20Purple'});
   const shopping=page.locator('#seed-shopping');
   await page.locator('[data-save-name="Cherokee Purple"]').click();
   await shopping.getByRole('combobox',{name:/Cherokee Purple/}).selectOption({index:1});
   const prior=index(7),next=index(0),commit='a'.repeat(40);
   next.priceHistorySchema=1;
   next.priceQuality={observedAt:next.generatedAt,heldStores:[],heldPackets:[],quarantinedStores:[]};
   const changed=JSON.parse(JSON.stringify(crops.tomato));
   changed.generatedAt=next.generatedAt;
   changed.varieties[0].o[0].p=3;
   changed.varieties[0].o[0].z[0][1]=3;
   const json=(route,data)=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   await page.route(DATA+'index.json',route=>json(route,next));
   await page.route(DATA+'crops/tomato.json',route=>json(route,changed));
   await page.route(DATA+'price-history/index.json',route=>json(route,{schema:1,currentObservedAt:next.generatedAt,snapshots:[{observedAt:prior.generatedAt,commit}]}));
   const archive='https://raw.githubusercontent.com/izworskic/chrisizworski-com/'+commit+'/seed-finder/';
   await page.route(archive+'index.json',route=>json(route,prior));
   await page.route(archive+'crops/tomato.json',route=>json(route,crops.tomato));
   await page.reload({waitUntil:'domcontentloaded'});
   await shopping.getByText(/Previously \$3\.50/).waitFor();
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/\$3\.00/);
   await shopping.getByRole('button',{name:'Recent packet price history'}).click();
   await shopping.getByText(/\$3\.50 per pack, 25 seeds/).waitFor();
   next.priceQuality.heldPackets=[JSON.stringify(['baker-creek','https://example.com/baker-creek','Packet'])];
   await page.reload({waitUntil:'domcontentloaded'});
   await shopping.getByText(/Previous selection is not confirmed/).waitFor();
   assert.match(await shopping.locator('[data-shopping-summary]').innerText(),/No confirmed subtotal yet/);
   assert.equal(await shopping.getByRole('combobox',{name:/Cherokee Purple/}).locator('option').count(),2);
   await ctx.close();
  }

  // Race (#2093 review): tomato answers slowly, pepper was asked last and must stay.
  {
   const {ctx,page}=await open(390,{delay:{tomato:1500}});
   await page.locator('#finder-status').filter({hasText:/Prices read/}).waitFor();
   await search(page,'tomato');
   await search(page,'pepper');
   await page.locator('#finder-results h2',{hasText:'Pepper'}).waitFor();
   await page.waitForTimeout(2000);
   assert.match(await page.locator('#finder-results h2').innerText(),/Pepper/,'slow tomato response did not replace pepper');
   assert.equal(await page.locator('#finder-q').inputValue(),'pepper');
   await ctx.close();
  }
  // Deep link and keyboard: ?q= opens the answer; Tab reaches the box and Enter searches.
  {
   const {ctx,page}=await open(390,{query:'?q=Sungold'});
   await page.locator('#finder-results .variety h3',{hasText:'Sungold'}).waitFor();
   await page.locator('#finder-q').focus();
   await page.keyboard.press('Control+A');await page.keyboard.type('jimmy');await page.keyboard.press('Enter');
   await page.locator('#finder-results .variety h3',{hasText:'Jimmy Nardello'}).waitFor();
   await page.keyboard.press('Tab');
   const focused=await page.evaluate(()=>document.activeElement&&document.activeElement.outerHTML.slice(0,80));
   assert.ok(focused&&!/^<body/.test(focused),'focus moves to a control after the search box');
   await ctx.close();
  }
  // Stale data: older than two weekly runs is labelled, not passed off as this week's.
  {
   const {ctx,page}=await open(390,{ageDays:30});
   await page.locator('#finder-status.stale').waitFor();
   assert.match(await page.locator('#finder-status').innerText(),/30 days old/);
   await page.locator('#finder-example summary').filter({hasText:/Why latest prices aren’t available.*Older read:/}).waitFor();
   await page.screenshot({path:`${OUT}/stale-390.png`,fullPage:false});
   await ctx.close();
  }
  // Failed data: a plain message, and the static store list and method remain readable.
  {
   const {ctx,page}=await open(390,{failIndex:true});
   await page.locator('#finder-status',{hasText:/did not load/}).waitFor();
   await page.locator('#finder-example summary').filter({hasText:/Why latest prices aren’t available.*Store read unavailable/}).waitFor();
   assert.ok(await page.locator('#finder-stores li').count()>=19,'static store list survives a data failure');
   await page.screenshot({path:`${OUT}/failed-390.png`,fullPage:false});
   await ctx.close();
  }
  // No JavaScript: the fallback explains the tool and lists the stores with links.
  {
   const {ctx,page}=await open(390,{js:false});
   assert.ok(await page.locator('#finder-fallback').isVisible(),'no-JS fallback is visible');
   assert.ok(await page.locator('#finder-stores li a').count()>=19);
   assert.match(await page.locator('h1').innerText(),/seed/i);
   await page.screenshot({path:`${OUT}/nojs-390.png`,fullPage:true});
   await ctx.close();
  }
  assert.deepEqual(errors,[],'no page errors');
  console.log('Seed Finder browser scenarios passed at 360, 390, 768, 1280 and 1440 pixels, plus race, deep link, keyboard, stale, failed and no-JS states.');
 }finally{
  if(browser)await browser.close();
  server.kill();
 }
})().catch(e=>{console.error(e);process.exit(1);});
