'use strict';
// Isolated Seed Finder transfer test; reuse the authoritative browser fixture and every existing scenario.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),assert=require('node:assert/strict');
const out=path.resolve('artifacts/experience-os-seed'),source=fs.readFileSync('scripts/verify-seed-finder-browser.cjs','utf8');
const kinds=['baseline','decision-first','overbuilt'];
const css=`
.wrap{padding-top:16px;max-width:1040px}.kicker{margin-bottom:4px}h1{font-size:clamp(24px,4vw,34px);line-height:1.15}
.answer{font-size:15px;line-height:1.4}.search{margin:10px 0 6px}.search input{min-width:0}.search button{padding-inline:16px}
.crops{margin:4px 0 5px;gap:5px}.crops button{font-size:14px;padding-inline:11px}
.filters{gap:0 12px;margin:0}.filters label{font-size:13px}
.shopping{padding:6px 12px;margin:8px 0}.shopping>summary{padding:8px 0}.status{margin-top:5px}
.variety{margin-top:12px;padding-top:12px}.vsum{line-height:1.4}
@media(max-width:640px){.wrap{padding:12px 14px 40px}.search{flex-direction:row}.search button{width:auto}.search input{font-size:15px;padding-inline:8px}.search button{font-size:14px;padding-inline:11px}.answer{font-size:14px}.pop{grid-template-columns:1fr}.filters label{min-height:44px}.filters legend{float:none}}
`;
function transform(html,kind){
 if(kind==='baseline')return html;
 if(kind==='overbuilt')return html.replace('<div id="finder" hidden>','<section style="padding:32px;background:#e7e9d9;min-height:420px"><h2>Explore the world of gardening</h2><p>Discover seed stories, seasonal inspiration, growing advice and retailers before comparing prices.</p>'+Array.from({length:5},(_,i)=>'<p style="padding:12px;border:1px solid #aaa">Explore inspiration '+(i+1)+'</p>').join('')+'</section><div id="finder" hidden>');
 return html.replace('Every online seed store that sells it shows up in one table: packet price, seeds in the packet, price per seed, organic, heirloom or hybrid, and days to maturity.','Compare listings from the stores in the dated feed, including packet price, seed count and price per seed.').replace('</head>','<style>'+css+'</style></head>');
}
const head=cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
const key=[],rows=[];
const collect=label=>{const dir=path.join(out,label);if(!fs.existsSync(dir))return {screens:[],geometry:[]};return {screens:fs.readdirSync(dir).filter(x=>x.endsWith('.png')).map(file=>({file:label+'/'+file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex')})),geometry:fs.existsSync(path.join(dir,'geometry.jsonl'))?fs.readFileSync(path.join(dir,'geometry.jsonl'),'utf8').trim().split('\n').map(JSON.parse):[]};};
for(const kind of kinds){
 const label='S'+crypto.randomBytes(5).toString('hex');key.push({label,kind});
 // Execute the exact existing browser suite against each isolated HTML transform via its existing router.
 const anchor="if(url.startsWith(BASE))return route.continue();";
 if(!source.includes(anchor))throw Error('fixture router contract changed');
 const transformSource=transform.toString();
 let injected=source.replace(anchor,`if(url.startsWith(BASE)&&route.request().resourceType()==='document'&&new URL(url).pathname==='/seed-finder/')return route.fulfill({status:200,contentType:'text/html',body:(${transformSource})(fs.readFileSync('public/seed-finder/index.html','utf8'),${JSON.stringify(kind)})});\n    ${anchor}`)
 .replace("OUT='artifacts/seed-finder-browser'","OUT="+JSON.stringify(path.join(out,label)))
 .replace("const PORT=8766","const css="+JSON.stringify(css)+";\nconst PORT=8766");
 // Capture actual first-screen geometry before the existing assertion (including negative control).
 const geometryAnchor="const box=await page.locator('#finder-q').boundingBox();";
 if(!injected.includes(geometryAnchor))throw Error('geometry anchor missing');
 injected=injected.replace(geometryAnchor,geometryAnchor+`\n   await page.screenshot({path:OUT+'/entry-'+width+'.png'});fs.appendFileSync(OUT+'/geometry.jsonl',JSON.stringify({width,searchTop:box?.y,searchBottom:box?box.y+box.height:null,firstScreen:!!box&&box.y+box.height<=900})+'\\n');`);
 const temp=path.join('scripts','.seed-transfer-'+label+'.cjs');fs.writeFileSync(temp,injected);
 try{cp.execFileSync(process.execPath,[temp],{stdio:'inherit',timeout:240000});rows.push({label,kind,status:'PASS',...collect(label)});}
 catch(e){rows.push({label,kind,status:'FAIL',reason:String(e.message),...collect(label)});console.error('Variant failed existing fixture contract: '+kind);}
 finally{fs.unlinkSync(temp);}
}
fs.writeFileSync(path.join(out,'coordinator-only.json'),JSON.stringify({head,key,rows},null,2));
fs.writeFileSync(path.join(out,'reviewer-packet.json'),JSON.stringify({head,task:'Compare Cherokee Purple across stores, distinguish packet and per-seed prices, save an exact pack, return to the variety, compare shipping where known and recognize stale or unavailable price data. Judge ease and usefulness; do not infer actual human behavior from fixtures.',variants:rows.map(({label,screens})=>({label,screens}))},null,2));
assert.equal(rows.filter(r=>r.kind!=='overbuilt'&&r.status==='PASS').length,2,'baseline and challenger must preserve existing functional contracts; negative control may fail discoverability');
