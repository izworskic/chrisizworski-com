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
for(const kind of kinds){const label='T'+crypto.randomBytes(5).toString('hex');key.push({label,kind});for(const [width,height] of [[360,800],[390,844],[768,1024],[1280,900],[1440,900]]){const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'});try{await p.route('https://**/*',r=>r.abort());await p.goto('http://127.0.0.1:'+s.address().port+route+'?experiment='+kind);const read=async()=>Promise.all(['guideTollTotal','guideRoundTripTotal','guideCardOne','guideCardReturn'].map(id=>p.locator('#'+id).innerText()));assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);const first=label+'-'+width+'.png';await p.screenshot({path:path.join(out,first)});assert.equal(await p.locator('#calculator').count(),1);const labelContrast=await calculatorLabelContrast(p);assert.equal(labelContrast.length,3);for(const {label,ratio} of labelContrast)assert.ok(ratio>=4.5,`Insufficient contrast at ${width}px: "${label}" (${ratio.toFixed(2)}:1)`);assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),'https://chrisizworski.com/mackinac-bridge-tolls/');const geometry=await p.evaluate(()=>{const top=id=>Math.round(document.getElementById(id).getBoundingClientRect().top);return {calculatorTop:top('calculator'),answerTop:top('guideTollTotal'),vehicleInputTop:top('guideTollClass'),roundTripBottom:Math.ceil(document.getElementById('guideRoundTripTotal').getBoundingClientRect().bottom), towedAxlesBottom:Math.ceil(document.getElementById('guideTowedAxles').getBoundingClientRect().bottom),paymentBottom:Math.ceil(document.getElementById('guideCardReturn').getBoundingClientRect().bottom),overflow:document.documentElement.scrollWidth>innerWidth};});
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
await p.locator('#guideTowedAxles').fill('2');assert.deepEqual(await read(),['$8.00','$16.00','$8.18','$16.36']);await p.locator('#guideTollClass').selectOption('other');assert.deepEqual(await read(),['$20.00','$40.00','$20.46','$40.92']);await p.locator('#guideMotorhomeAuto').check();assert.deepEqual(await read(),['$14.00','$28.00','$14.32','$28.64']);const changed=label+'-'+width+'-rv.png';await p.screenshot({path:path.join(out,changed),fullPage:true});await p.locator('#guideTollClass').selectOption('passenger');await p.locator('#guideTowedAxles').fill('0');assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);assert.equal(await p.locator('#guideMotorhomeAuto').isChecked(),false);assert.match(await p.locator('#guideMacPassExample').innerText(),/qualify/);
rows.push({label,width,height,first,firstSha256:hash(path.join(out,first)),changed,changedSha256:hash(path.join(out,changed)),geometry,labelContrast,task:'AUTOMATED_PASS'});
}finally{await p.close();}}}
const noJs=await b.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
try {
  await noJs.route('https://**/*',r=>r.abort());
  await noJs.goto('http://127.0.0.1:'+s.address().port+route);
  assert.equal(await noJs.locator('#guideTollClass').isVisible(),false,'Do not present inert calculation controls');
  assert.deepEqual(await Promise.all(['guideTollTotal','guideRoundTripTotal','guideCardOne','guideCardReturn'].map(id=>noJs.locator('#'+id).innerText())),['$4.00','$8.00','$4.09','$8.18']);
  assert.match(await noJs.locator('.ticket-noscript').innerText(),/standard two-axle passenger car/);
  assert.equal(await noJs.locator('.ticket-noscript a').getAttribute('href'),'#ratesHeading');
  assert.equal(await noJs.getByRole('link',{name:'Official fare schedule',exact:true}).isVisible(),true);
  await noJs.screenshot({path:path.join(out,'fare-ticket-390-no-js.png')});
}finally{await noJs.close();}
fs.writeFileSync(path.join(out,'coordinator-only.json'),JSON.stringify({head,key,rows},null,2));fs.writeFileSync(path.join(out,'reviewer-packet.json'),JSON.stringify({head,task:'Find the one-way and round-trip car price, calculate a passenger car towing two axles, then a two-axle motorhome towing a two-axle auto. Identify card fees and conditional MacPass rules. Which experience is simplest without sacrificing correctness? Screenshots do not prove human outcomes.',variants:rows.map(({geometry,task,...r})=>r)},null,2));console.log('Production candidate: '+rows.length+' viewport combinations; fare arithmetic and reversal passed; creative preference not measured.');
}finally{try{if(b)await b.close();}finally{if(s)s.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
