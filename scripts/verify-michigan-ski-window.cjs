'use strict';
// After generating ski pages, run with Playwright and CHROME_PATH. All
// requests are fulfilled in memory from build outputs or synthetic data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {RESORTS}=require('../lib/michigan-ski/resorts');
const {fixtureResponse}=require('../lib/michigan-ski-snow/fixtures');
const {report,at,bulletin}=require('../tests/platform/lift-cases.cjs');
const base='http://127.0.0.1:4118',url=base+'/michigan-ski-hills/nubs-nob/';
const root=path.resolve(__dirname,'../public');
const now=at('19:25');
async function check(browser,width,js=true){
  const context=await browser.newContext({viewport:{width,height:844},timezoneId:'America/Los_Angeles',javaScriptEnabled:js});
  const page=await context.newPage(),errors=[],requests=[];
  page.setDefaultTimeout(4000);
  page.on('pageerror',e=>errors.push(e.message));
  let official=await report(),failure=false;
  const snapshot=()=>({ok:true,generatedAt:official.checkedAt,resorts:RESORTS.map(r=>({...r,
    weather:{alerts:[],skiDays:{}},ranking:{components:{}},
    official:r.slug==='nubs-nob'?official:{status:'UNVERIFIED'}}))});
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!==base){errors.push(u.origin);return route.abort();}
    if(u.pathname.startsWith('/api/'))requests.push(u.pathname+u.search);
    if(u.pathname==='/api/michigan-ski')return failure?route.fulfill({status:503,body:'Unavailable'}):route.fulfill({json:snapshot()});
    if(u.pathname==='/api/michigan-ski-snow')return route.fulfill({json:fixtureResponse('missing')});
    const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    if(file.startsWith(root+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
    errors.push(u.pathname);
    return route.abort();
  });
  if(js)await page.clock.setFixedTime(new Date(now));
  await page.goto(url);
  const box=page.locator('#lift-window'),answer=box.locator('[role=status]');
  const see=async text=>answer.filter({hasText:text}).waitFor({state:'visible'});
  assert.equal(await box.getByRole('link').getAttribute('href'),'https://www.nubsnob.com/conditions-tables/');
  if(!js){
    assert.equal(await box.locator('details').isVisible(),false);
    assert.deepEqual(requests,[]);
    await context.close();
    return;
  }
  await see('Up to 2h 5m');
  assert.ok((await page.locator('#hill-live').innerText()).includes('4 reported trails'));
  const summary=box.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'lift-arrival');
  const field=name=>box.getByLabel(name);
  const calls=requests.length;
  await field('Ready at the lift').fill('14:30');
  await see('Be ready by 2:30 PM');
  await field('Ready at the lift').fill('14:31');
  await see('1m short of your 2h goal');
  await field('Time I want to ski').selectOption('90');
  await see('Be ready by 3:00 PM');
  await field('Home by').fill('16:45');
  await see('Enter both');
  await field('Last run to home').fill('60');
  await see('Finish by 3:45 PM for your trip home');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await box.evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.SKI_QA_DIR)await box.screenshot({path:path.join(process.env.SKI_QA_DIR,'plan-'+width+'.png')});
  await box.getByRole('button',{name:'Reset to now'}).click();
  await see('Up to 2h 5m');
  assert.equal(requests.length,calls);
  assert.equal(page.url(),url);
  await page.clock.setFixedTime(new Date(at('20:20')));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await see('expired');
  assert.equal(await summary.isVisible(),false);
  const evening=at('22:00');
  official=await report(bulletin,evening);
  await page.clock.setFixedTime(new Date(evening));
  await page.reload();
  await see('window has ended');
  assert.match(await box.innerText(),/4:30 PM ET/);
  assert.equal(await summary.isVisible(),false);
  await page.clock.setFixedTime(new Date(now));
  official=await report(bulletin.replace('p.m.','p.m. Lifts on hold.'));
  await page.reload();
  await see('unconfirmed');
  official=await report(bulletin.replace('>2<','>0<'));
  await page.reload();
  await see('zero lifts');
  failure=true;
  await page.reload();
  await see('unconfirmed');
  failure=false;
  official=await report();
  await box.getByRole('button',{name:'Check again'}).click();
  await see('Up to 2h 5m');
  assert.ok(requests.every(r=>['/api/michigan-ski','/api/michigan-ski-snow'].includes(r)),JSON.stringify(requests));
  assert.deepEqual(errors,[]);
  await context.close();
}
async function verify(browser){
  for(const w of [390,360,768,1280,1440]){await check(browser,w);console.log('PASS',w);}
  await check(browser,390,false);
  console.log('PASS static report link without JavaScript');
}
module.exports={verify};
if(require.main===module)(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true});
  try{await verify(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
