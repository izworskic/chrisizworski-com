'use strict';
// Transfer experiment only. Do not change the toll canonical or production engine.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve('public'),out=path.resolve('artifacts/experience-os-toll'),route='/mackinac-bridge-tolls/';
const kinds=['baseline','compact','overbuilt'];
function transform(html,kind){
 if(kind==='baseline')return html;
 const calc=html.match(/<section id="calculator"[\s\S]*?<\/section>/)?.[0];
 if(!calc)throw Error('missing calculator');
 if(kind==='overbuilt')return html.replace(calc,'<section class="synthetic-clutter" style="padding:35px;background:#e5e5d8;min-height:500px"><h2>Discover the Straits</h2><p>Explore regional attractions and travel inspiration before calculating your crossing.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">'+Array.from({length:6},(_,i)=>'<div style="padding:24px;border:1px solid #aaa">Explore option '+(i+1)+'</div>').join('')+'</div></section>'+calc);
 // Answer and working calculator lead. No new data, no new calculation or payment assumptions.
 const cluster=html.match(/<!-- mackinac-tool-cluster:start -->[\s\S]*?<!-- mackinac-tool-cluster:end -->/)?.[0];
 if(!cluster)throw Error('missing navigation');
 html=html.replace(calc,'').replace(cluster,'');
 const output=calc.match(/<div class="toll-output"[\s\S]*?<\/div>/)?.[0];if(!output)throw Error('missing original outputs');
 let compact=calc.replace(output,'').replace('<div class="toll-calculator">','<div class="toll-calculator">'+output);
 html=html.replace('<section class="answer-card"',compact+cluster+'<section class="answer-card"');
 return html.replace('</head>',`<style>
 .guide-shell{width:min(100% - 28px,960px);padding:12px 0 36px}.site-header{min-height:48px;padding:8px 16px}.site-nav{gap:8px}
 .breadcrumb{margin:0 0 9px}.guide-hero{background:#123f36;box-shadow:none;padding:14px 18px;border-radius:6px}
 .guide-hero h1{font-size:clamp(24px,4vw,42px);line-height:1.1}.guide-hero .lede{font-size:14px;line-height:1.4;margin:5px 0}
 .hero-actions{margin-top:5px}.hero-actions .button{min-height:44px}.hero-actions .button-light{display:none}
 #calculator{margin:12px 0 20px;font-family:Arial,sans-serif}#calculator h2{font-size:21px;margin:0 0 8px;color:#123f36}
 .toll-calculator{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:14px;padding:10px;border-radius:6px}
 .toll-fields{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.toll-fields label:first-child{grid-column:1/-1}
 .toll-fields label{font-size:12px}.toll-fields select,.toll-fields input[type=number]{font-size:14px;min-height:44px}
 .toll-fields .checkbox-label{min-height:44px}.toll-output{padding:12px;border-radius:4px}
 .toll-output strong{font-size:34px;line-height:1.1}.toll-output .roundtrip-total{font-size:26px}
 .toll-output .roundtrip-label{margin-top:6px;padding-top:5px;font-size:10px}.toll-output small{font-size:11px}
 #calculator .fact-grid{margin-top:8px;grid-template-columns:repeat(2,minmax(0,1fr))}#calculator .fact-card{padding:10px;border-radius:4px}
 #calculator .fact-card span{font-size:10px}#calculator .callout{font-size:12px;padding:10px}
 .answer-card{margin:16px 0;width:100%;box-shadow:none}.content-grid{margin-top:20px}
 @media(max-width:650px){.site-header{gap:6px}.site-nav{font-size:9px}.guide-hero{padding:10px 12px}.guide-hero h1{font-size:25px}
 .guide-hero .lede{font-size:12px}.hero-actions{margin-top:0}.hero-actions .button{width:auto;font-size:10px}
 .toll-calculator{grid-template-columns:1fr;gap:8px}.toll-output{display:grid;grid-template-columns:1fr 1fr;align-items:center;gap:3px}
 .toll-output span,.toll-output strong,.toll-output small{grid-column:1/-1}.toll-output .roundtrip-label{grid-column:1;margin:0;border:0;padding:0}.toll-output .roundtrip-total{grid-column:2;text-align:right}
 .toll-fields select{max-width:100%;min-width:0}.toll-fields label{min-width:0}.toll-output strong{font-size:32px}
 }
 </style></head>`);
}
function serve(){const s=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://local'),f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();let body=fs.readFileSync(f);if(u.pathname===route)body=transform(body.toString('utf8'),u.searchParams.get('experiment'));res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');res.end(body);}catch{res.writeHead(404).end();}});return new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',()=>resolve(s));});}
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async()=>{fs.mkdirSync(out,{recursive:true});let s,b;const rows=[],key=[];try{s=await serve();b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});const head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
for(const kind of kinds){const label='T'+crypto.randomBytes(5).toString('hex');key.push({label,kind});for(const width of [390,1440]){const p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});try{await p.route('https://**/*',r=>r.abort());await p.goto('http://127.0.0.1:'+s.address().port+route+'?experiment='+kind);const read=async()=>Promise.all(['guideTollTotal','guideRoundTripTotal','guideCardOne','guideCardReturn'].map(id=>p.locator('#'+id).innerText()));assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);const first=label+'-'+width+'.png';await p.screenshot({path:path.join(out,first)});const geometry=await p.evaluate(()=>{const top=id=>Math.round(document.getElementById(id).getBoundingClientRect().top);return {calculatorTop:top('calculator'),answerTop:top('guideTollTotal'),vehicleInputTop:top('guideTollClass'),overflow:document.documentElement.scrollWidth>innerWidth};});if(kind==='compact'){assert.ok(geometry.answerTop<650&&geometry.vehicleInputTop<800);assert.equal(geometry.overflow,false);}
await p.locator('#guideTowedAxles').fill('2');assert.deepEqual(await read(),['$8.00','$16.00','$8.18','$16.36']);await p.locator('#guideTollClass').selectOption('other');assert.deepEqual(await read(),['$20.00','$40.00','$20.46','$40.92']);await p.locator('#guideMotorhomeAuto').check();assert.deepEqual(await read(),['$14.00','$28.00','$14.32','$28.64']);const changed=label+'-'+width+'-rv.png';await p.screenshot({path:path.join(out,changed),fullPage:true});await p.locator('#guideTollClass').selectOption('passenger');await p.locator('#guideTowedAxles').fill('0');assert.deepEqual(await read(),['$4.00','$8.00','$4.09','$8.18']);assert.equal(await p.locator('#guideMotorhomeAuto').isChecked(),false);assert.match(await p.locator('#guideMacPassExample').innerText(),/qualify/);
rows.push({label,width,first,firstSha256:hash(path.join(out,first)),changed,changedSha256:hash(path.join(out,changed)),geometry,task:'AUTOMATED_PASS'});
}finally{await p.close();}}}
fs.writeFileSync(path.join(out,'coordinator-only.json'),JSON.stringify({head,key,rows},null,2));fs.writeFileSync(path.join(out,'reviewer-packet.json'),JSON.stringify({head,task:'Find the one-way and round-trip car price, calculate a passenger car towing two axles, then a two-axle motorhome towing a two-axle auto. Identify card fees and conditional MacPass rules. Which experience is simplest without sacrificing correctness? Screenshots do not prove human outcomes.',variants:rows.map(({geometry,task,...r})=>r)},null,2));console.log('Toll transfer experiment '+rows.length+' combinations; fare arithmetic and reversal passed; creative preference not measured.');
}finally{try{if(b)await b.close();}finally{if(s)s.close();}}})().catch(e=>{console.error(e);process.exitCode=1;});
