'use strict';
// Acceptance of the checked-in fare ticket; no synthetic HTML transform.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve('public'),out=path.resolve('artifacts/experience-os-toll'),route='/mackinac-bridge-tolls/';
const kinds=['fare-ticket'];
function serve(){const s=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://local'),f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();let body=fs.readFileSync(f);res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');res.end(body);}catch{res.writeHead(404).end();}});return new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',()=>resolve(s));});}
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// WCAG 2.1 AA for these three small text labels. Computed foreground and
// ancestor colors catch a regression in either token instead of pinning CSS.
async function calculatorLabelContrast(page) {
  return page.evaluate(() => {
    const parse = value => {
      const match = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(value);
      if (!match) throw new Error('Unsupported contrast color: ' + value);
      return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
    };
    const composite = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3]));
    const luminance = rgb => rgb.reduce((l, value, index) => {
      const v = value / 255;
      return l + [0.2126, 0.7152, 0.0722][index] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0);
    const selectors = '#calculator .ticket-title, #calculator [aria-label="Estimated payment comparison"] .fact-card > span';
    return [...document.querySelectorAll(selectors)].map(el => {
      const layers = [];
      for (let node = el; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== 'none') throw new Error('Check text contrast against the new image-backed surface');
        layers.unshift(parse(style.backgroundColor));
        if (layers[0][3] === 1) break;
      }
      const bg = layers.reduce((rgb, layer) => composite(layer, rgb), [255, 255, 255]);
      const fg = composite(parse(getComputedStyle(el).color), bg);
      const a = luminance(fg), b = luminance(bg);
      return { label: el.textContent.trim(), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
  });
}
(async()=>{fs.mkdirSync(out,{recursive:true});let s,b;const rows=[],key=[];try{s=await serve();b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});const head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
for(const kind of kinds){const label='T'+crypto.randomBytes(5).toString('hex');key.push({label,kind});for(const [width,height] of [[360,800],[390,844],[768,1024],[1280,900],[1440,900]]){const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'});try{await p.route('https://**/*',r=>r.abort());await p.goto('http://127.0.0.1:'+s.address().port+route+'?experiment='+kind);await p.locator('#tollFields').waitFor({state:'visible'});assert.equal(await p.locator('#tollStaticFallback').isVisible(),false);const read=async()=>Promise.all(['guideTollTotal','guideRoundTripTotal','guideCardOne','guideCardReturn'].map(id=>p.locator('#'+id).innerText()));assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);const first=label+'-'+width+'.png';await p.screenshot({path:path.join(out,first)});assert.equal(await p.locator('#calculator').count(),1);const labelContrast=await calculatorLabelContrast(p);assert.equal(labelContrast.length,3);for(const {label,ratio} of labelContrast)assert.ok(ratio>=4.5,`Insufficient contrast at ${width}px: "${label}" (${ratio.toFixed(2)}:1)`);assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),'https://chrisizworski.com/mackinac-bridge-tolls/');const geometry=await p.evaluate(()=>{const top=id=>Math.round(document.getElementById(id).getBoundingClientRect().top);return {calculatorTop:top('calculator'),answerTop:top('guideTollTotal'),vehicleInputTop:top('guideTollClass'),roundTripBottom:Math.ceil(document.getElementById('guideRoundTripTotal').getBoundingClientRect().bottom), towedAxlesBottom:Math.ceil(document.getElementById('guideTowedAxles').getBoundingClientRect().bottom),paymentBottom:Math.ceil(document.getElementById('guideCardReturn').getBoundingClientRect().bottom),overflow:document.documentElement.scrollWidth>innerWidth};});
assert.ok(geometry.answerTop<650&&geometry.vehicleInputTop<800);
assert.ok(geometry.roundTripBottom<height&&geometry.towedAxlesBottom<height,'Both standard prices and all axle inputs should fit in the first view');
assert.ok(geometry.paymentBottom<height,'Card comparison prices should fit in the first view');
assert.equal(geometry.overflow,false);
assert.equal(await p.locator('.trip-heading a').count(),0,'The opening must not send visitors to another tool');
assert.equal(await p.locator('#calculator [href="#ratesHeading"]').count(),1,'Class guidance stays in this tool');
const classTextFits=await p.locator('#guideTollClass').evaluate(select=>{
  const style=getComputedStyle(select), canvas=document.createElement('canvas'), c=canvas.getContext('2d');
  c.font=style.font;
  const usable=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-24;
  return Array.from(select.options,opt=>c.measureText(opt.text).width).every(w=>w<=usable);
});
assert.ok(classTextFits,'Both native option labels fit with room for the select arrow');
await p.locator('#guideTollClass').focus(); await p.keyboard.press('Tab');
assert.equal(await p.evaluate(()=>document.activeElement.id),'guideLeadAxles');
await p.keyboard.press('Tab');
assert.equal(await p.evaluate(()=>document.activeElement.id),'guideTowedAxles');
await p.locator('#guideTowedAxles').fill('2');assert.deepEqual(await read(),['$8.00','$16.00','$8.18','$16.36']);await p.locator('#guideTollClass').selectOption('other');assert.deepEqual(await read(),['$20.00','$40.00','$20.46','$40.92']);await p.locator('#guideMotorhomeAuto').check();assert.deepEqual(await read(),['$14.00','$28.00','$14.32','$28.64']);
const exception=p.locator('#guideMotorhomeAuto'), towedEdit=p.locator('#guideTowedAxles');
await towedEdit.fill('');
assert.equal(await exception.isDisabled(),true);
assert.equal(await exception.isChecked(),true,'A temporary blank does not erase the motorhome exception');
assert.deepEqual(await read(),['—','—','—','—']);
await towedEdit.fill('3');
assert.equal(await exception.isEnabled(),true);
assert.equal(await exception.isChecked(),true);
assert.deepEqual(await read(),['$16.00','$32.00','$16.37','$32.74']);
await towedEdit.fill('2');
assert.deepEqual(await read(),['$14.00','$28.00','$14.32','$28.64']);
const changed=label+'-'+width+'-rv.png';await p.screenshot({path:path.join(out,changed),fullPage:true});await p.locator('#guideTollClass').selectOption('passenger');await p.locator('#guideTowedAxles').fill('0');assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);assert.equal(await p.locator('#guideMotorhomeAuto').isChecked(),false);assert.match(await p.locator('#guideMacPassExample').innerText(),/qualify/);
// Edits in progress and invalid axle counts are not treated as a real fare.
const lead=p.locator('#guideLeadAxles'), tow=p.locator('#guideTowedAxles');
await lead.fill('');
assert.equal(await lead.inputValue(),'','Do not overwrite a field the visitor is editing');
assert.equal(await lead.getAttribute('aria-invalid'),'true');
assert.equal(await p.locator('#tollInputHint').isVisible(),true);
assert.deepEqual(await read(),['—','—','—','—']);
await lead.fill('1');
assert.equal(await lead.getAttribute('aria-invalid'),'true');
await lead.fill('2.5');
assert.deepEqual(await read(),['—','—','—','—']);
await lead.fill('2');
await tow.fill('13');
assert.equal(await tow.getAttribute('aria-invalid'),'true');
assert.deepEqual(await read(),['—','—','—','—']);
await tow.fill('0');
assert.equal(await p.locator('#tollInputHint').isVisible(),false);
assert.equal(await tow.getAttribute('aria-invalid'),null);
assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);
rows.push({label,width,height,first,firstSha256:hash(path.join(out,first)),changed,changedSha256:hash(path.join(out,changed)),geometry,labelContrast,task:'AUTOMATED_PASS'});
}finally{await p.close();}}}
const url='http://127.0.0.1:'+s.address().port+route;
const scriptPattern='**/assets/mackinac-toll-calculator.js?*';
const totals=page=>Promise.all(['guideTollTotal','guideRoundTripTotal','guideCardOne','guideCardReturn'].map(id=>page.locator('#'+id).innerText()));
const standalone=async page=>{
  assert.equal(await page.locator('#guideTollClass').isVisible(),false,'Do not present inactive controls');
  assert.equal(await page.locator('#guideTollClass').isDisabled(),true);
  assert.equal(await page.locator('#tollShare').isVisible(),false,'Do not advertise a live setup link until ready');
  assert.match(await page.locator('#tollTicketHeading').innerText(),/Standard passenger fare/i);
  assert.deepEqual(await totals(page),['$4.00','$8.00','$4.09','$8.18']);
  const fallback=page.locator('#tollStaticFallback');
  assert.match(await fallback.innerText(),/Passenger-car prices are shown/);
  const rates=fallback.getByRole('link',{name:'use the published rates'});
  assert.equal(await rates.getAttribute('href'),'https://www.mackinacbridge.org/fares-traffic/fare-schedule/');
  assert.equal(await rates.isVisible(),true);
};
const noJs=await b.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
try {
  await noJs.route('https://**/*',r=>r.abort());
  await noJs.goto(url);
  await standalone(noJs);
  await noJs.screenshot({path:path.join(out,'fare-ticket-390-no-js.png')});
}finally{await noJs.close();}
const blocked=await b.newPage({viewport:{width:390,height:844}});
try {
  await blocked.route('https://**/*',r=>r.abort());
  await blocked.route(scriptPattern,r=>r.abort());
  await blocked.goto(url+'?state=script-blocked');
  await standalone(blocked);
  await blocked.screenshot({path:path.join(out,'fare-ticket-390-script-blocked.png')});
  await blocked.unroute(scriptPattern);
  await blocked.locator('#tollStaticFallback').getByRole('link',{name:'reload this page'}).click();
  await blocked.locator('#tollFields').waitFor({state:'visible'});
  assert.equal(await blocked.locator('#tollStaticFallback').isVisible(),false);
  await blocked.locator('#guideTowedAxles').fill('2');
  assert.deepEqual(await totals(blocked),['$8.00','$16.00','$8.18','$16.36']);
  await blocked.screenshot({path:path.join(out,'fare-ticket-390-recovered.png')});
}finally{await blocked.close();}
const slow=await b.newPage({viewport:{width:390,height:844}});
let releaseScript;
const heldScript=new Promise(resolve=>{releaseScript=resolve;});
try {
  await slow.route('https://**/*',r=>r.abort());
  await slow.route(scriptPattern,async r=>{await heldScript;await r.continue();});
  await slow.goto(url+'?state=script-slow',{waitUntil:'commit'});
  await slow.locator('#tollStaticFallback').waitFor({state:'visible'});
  await standalone(slow);
  // The held deferred script intentionally keeps the document loading. The
  // same static pixel state is recorded in the no-JS and blocked screenshots.
  releaseScript();
  await slow.locator('#tollFields').waitFor({state:'visible'});
  assert.equal(await slow.locator('#tollStaticFallback').isVisible(),false);
  await slow.locator('#guideTollClass').focus();
  await slow.keyboard.press('Tab');
  assert.equal(await slow.evaluate(()=>document.activeElement.id),'guideLeadAxles');
  await slow.locator('#guideLeadAxles').fill('3');
  assert.deepEqual(await totals(slow),['$6.00','$12.00','$6.14','$12.28']);
}finally{releaseScript();await slow.close();}

const share=await b.newPage({viewport:{width:390,height:844}});
try {
  await share.route('https://**/*',r=>r.abort());
  await share.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:()=>Promise.reject(new Error('Clipboard not available in this test'))
    }});
  });
  await share.goto(url+'?tracking_source=example');
  const skip=share.getByRole('link',{name:'Skip to toll calculator',exact:true});
  assert.equal(await skip.evaluate(el=>getComputedStyle(el).opacity),'0');
  await share.keyboard.press('Tab');
  assert.equal(await skip.evaluate(el=>document.activeElement===el),true,'Skip is the first keyboard stop');
  assert.equal(await skip.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return getComputedStyle(el).opacity==='1' && r.top>=0 && r.left>=0 && r.bottom<=innerHeight && r.right<=innerWidth;
  }),true,'Focused skip link is fully visible');
  await share.keyboard.press('Enter');
  assert.equal(await share.evaluate(()=>document.activeElement.id),'calculator','Skip targets the calculator section');
  await share.keyboard.press('Tab');
  assert.equal(await share.evaluate(()=>document.activeElement.id),'guideTollClass','Next Tab enters the calculator');
  const shareButton=share.getByRole('button',{name:'Share trip setup',exact:true});
  const shareInput=share.getByRole('textbox',{name:'Trip link',exact:true});
  await shareButton.waitFor({state:'visible'});
  assert.equal(await shareInput.isVisible(),false,'The visitor must explicitly request the link');
  assert.equal(await share.locator('#tollShare').getByRole('link',{name:'Check live bridge status'}).getAttribute('href'),'/mackinac-bridge-live/');
  assert.match(await share.locator('#tollTicketHeading').innerText(),/Your Mackinac crossing/i);
  await share.locator('#guideTollClass').selectOption('other');
  await share.locator('#guideLeadAxles').fill('3');
  await share.locator('#guideTowedAxles').fill('2');
  await share.locator('#guideMotorhomeAuto').check();
  assert.deepEqual(await totals(share),['$19.00','$38.00','$19.44','$38.88']);
  await shareButton.click();
  assert.equal(await shareInput.isVisible(),true);
  assert.equal(await shareInput.getAttribute('readonly'),'');
  assert.match(await share.locator('#tollShareStatus').innerText(),/Select it to copy/);
  const sharedUrl=new URL(await shareInput.inputValue());
  assert.equal(sharedUrl.origin,'https://chrisizworski.com');
  assert.equal(sharedUrl.pathname,route);
  assert.deepEqual([...sharedUrl.searchParams],[['vehicle','other'],['lead','3'],['towed','2'],['motorhome','1']]);
  assert.equal(new URL(share.url()).search,'?tracking_source=example','Do not mutate the visitor’s URL');
  assert.equal(await skip.evaluate(el=>getComputedStyle(el).opacity),'0','Unfocused skip link does not paint into the share view');
  assert.equal(await share.locator('#tollShareStatus').getAttribute('role'),'status');
  await share.keyboard.press('Tab');
  assert.equal(await share.locator('#tollShare').getByRole('link',{name:'Check live bridge status'}).evaluate(el=>document.activeElement===el),true);
  await share.keyboard.press('Tab');
  assert.equal(await shareInput.evaluate(el=>document.activeElement===el),true,'Manual copy input is keyboard reachable');
  await share.keyboard.press('Control+a');
  assert.equal(await shareInput.evaluate(el=>el.selectionStart===0 && el.selectionEnd===el.value.length),true);
  assert.match(await share.locator('#tollShareStatus').innerText(),/Select it to copy/,'Denied clipboard does not announce success');
  await share.screenshot({path:path.join(out,'fare-ticket-390-share-link.png'),fullPage:true});
  await share.locator('#guideTowedAxles').fill('');
  assert.equal(await shareButton.isDisabled(),true);
  assert.equal(await shareInput.isVisible(),false);
  await share.locator('#guideTowedAxles').fill('3');
  assert.equal(await shareButton.isEnabled(),true);
  await shareButton.click();
  assert.equal(new URL(await shareInput.inputValue()).searchParams.get('towed'),'3','Build a fresh link after edits');
  await share.goto(url+sharedUrl.search);
  assert.deepEqual(await totals(share),['$19.00','$38.00','$19.44','$38.88']);
  assert.match(await share.locator('#tollRestoredSetup').innerText(),/Fares are recalculated/);
  assert.equal(await share.locator('link[rel=canonical]').getAttribute('href'),'https://chrisizworski.com/mackinac-bridge-tolls/');
  await share.screenshot({path:path.join(out,'fare-ticket-390-shared-setup.png'),fullPage:true});
  await share.goto(url+sharedUrl.search+'&lead=8');
  assert.match(await share.locator('#tollRestoredSetup').innerText(),/could not be loaded/);
  assert.deepEqual(await totals(share),['$4.00','$8.00','$4.09','$8.18']);
}finally{await share.close();}
const clipboardContext=await b.newContext({viewport:{width:390,height:844},permissions:['clipboard-read','clipboard-write']});
try {
  const page=await clipboardContext.newPage();
  await page.route('https://**/*',r=>r.abort());
  await page.goto(url);
  await page.bringToFront();
  const action=page.getByRole('button',{name:'Share trip setup',exact:true});
  await action.focus();
  await page.keyboard.press('Enter');
  await page.locator('#tollShareStatus').filter({hasText:'Trip link copied.'}).waitFor();
  const shared=await page.locator('#tollShareUrl').inputValue();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),shared,'Native clipboard holds the exact setup link');
  const devtools=await clipboardContext.newCDPSession(page);
  const doc=await devtools.send('DOM.getDocument');
  async function ax(selector){
    const {nodeId}=await devtools.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector});
    return (await devtools.send('Accessibility.getPartialAXTree',{nodeId,fetchRelatives:false})).nodes[0];
  }
  const buttonAx=await ax('#tollShareButton'), linkAx=await ax('#tollShareUrl'), statusAx=await ax('#tollShareStatus');
  assert.equal(buttonAx.name.value,'Share trip setup');
  assert.equal(buttonAx.description.value,'Link saves your vehicle setup, not prices.');
  assert.equal(linkAx.name.value,'Trip link');
  assert.ok(linkAx.properties.some(p=>p.name==='readonly' && p.value.value===true));
  assert.equal(statusAx.role.value,'status');
}finally{await clipboardContext.close();}
const restored=await b.newPage({viewport:{width:390,height:844}});
try {
  await restored.route('https://**/*',r=>r.abort());
  await restored.addInitScript(()=>{
    // Simulate a value the browser restores before the deferred calculator executes.
    document.addEventListener('readystatechange',()=>{
      if(document.readyState==='interactive')document.getElementById('guideLeadAxles').value='5';
    });
  });
  await restored.goto(url+'?vehicle=other&lead=3&towed=2&motorhome=1');
  assert.match(await restored.locator('#tollRestoredSetup').innerText(),/existing vehicle setup was kept/);
  assert.equal(await restored.locator('#guideLeadAxles').inputValue(),'5');
  assert.equal(await restored.locator('#guideTollClass').inputValue(),'passenger');
  assert.deepEqual(await totals(restored),['$10.00','$20.00','$10.23','$20.46']);
}finally{await restored.close();}
fs.writeFileSync(path.join(out,'coordinator-only.json'),JSON.stringify({head,key,rows},null,2));fs.writeFileSync(path.join(out,'reviewer-packet.json'),JSON.stringify({head,task:'Find the one-way and round-trip car price, calculate a passenger car towing two axles, then a two-axle motorhome towing a two-axle auto. Identify card fees and conditional MacPass rules. Which experience is simplest without sacrificing correctness? Screenshots do not prove human outcomes.',variants:rows.map(({geometry,task,...r})=>r)},null,2));console.log('Production candidate: '+rows.length+' viewports; fare arithmetic, invalid-input recovery, absent/delayed-script recovery, and setup-link round trips passed. Creative preference not measured.');
}finally{try{if(b)await b.close();}finally{if(s)s.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
