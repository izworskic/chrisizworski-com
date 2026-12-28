'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHandler, routes} = require('../lib/tool-snapshot');
const {renderReports} = require('../lib/freighter-page');

const now = Date.parse('2026-12-22T16:00:00Z');
const iso = (min=0) => new Date(now + min * 60000).toISOString();
const page = path => fs.readFileSync('public/' + path + '/index.html', 'utf8');
const html = key => page(routes[key].path);
const render = (key, data) => routes[key].render(html(key), data, now, routes[key].ttl);
const ship = {mmsi:'456',name:'LAKE <TEST> $&',direction:'arrival',seen:iso(-2),
  window:{start:iso(5),midpoint:iso(15),end:iso(25)}};
const canal = {ok:true,checkedAt:iso(-1),candidates:[ship],mapVessels:[ship],attribution:[{credit:'A & B'}]};
const report = {place:'Test Town',county:'Bay',measured:true,inches:4.5,reportedAt:iso(-8)};
const snow = {ok:true,generatedAt:iso(-1),reports:[report]};
const ok = {state:'ok', retrievedAt:iso(-1)};
const sky = {generatedAt:iso(),sourceHealth:{traffic:ok,alerts:ok},officialStatus:{state:'NO_CLOSURE_SIGNAL_FOUND'}};
const vessel = {...ship,lat:46.6,lon:-84.33,speedKnots:3,source:'demo'};
const tracker = vessels => renderReports(page('great-lakes-freighter-tracking'),{ok:true,vessels,attribution:[]},now);

test('Duluth shows the existing estimate and credits without requiring the map',()=>{
  const doc = render('duluth',canal);
  assert.ok(doc.includes('LAKE &lt;TEST&gt; $&amp; inbound'));
  assert.match(doc,/10:05 AM CST.*10:25 AM CST/);
  assert.ok(doc.includes('AIS credits · A &amp; B'));
  assert.ok(!doc.includes('#watchPick,#ship-board'));
  for (const delta of [{seen:iso(-14.6)},{seen:iso()},{direction:'other'},
      {window:{...ship.window,midpoint:iso(0.2)}},{window:{...ship.window,end:iso(1)}}]) {
    const body = render('duluth',{...canal,watchPick:ship,candidates:[{...ship,...delta}]});
    assert.match(body,/No reliable bridge passage time/);
    assert.doesNotMatch(body,/Estimated bridge passage/);
  }
  assert.match(render('duluth',{...canal,checkedAt:iso(-15)}),/A fresh passage estimate is unavailable/);
});

test('Snow ranks reported places once, respects check time and does not fill missing data with zero',()=>{
  const doc=render('snow',{...snow,errors:['winter-alerts'],reports:[report,{...report,inches:1},
    {...report,inches:20,reportedAt:iso(1)},{...report,inches:19,reportedAt:iso(-1500)}]});
  assert.match(doc,/Test Town · 4.5 in.*Measured.*Largest of 1 location in NWS/);
  assert.ok(doc.includes('Local Storm Report archive'));
  for(const extra of [{ok:false},{snapshot:true},{generatedAt:iso(-119)},{reports:[{...report,inches:null}]}])
    assert.match(render('snow',{...snow,...extra}),/Snowfall amounts are unknown/);
  assert.match(render('snow',{...snow,reports:[]}),/Snow can fall without an observer/);
});

test('Skyway requires two fresh feeds for a negative finding and preserves a sourced closure on partial failure',()=>{
  const doc=render('skyway',sky);
  assert.match(doc,/id="statusWord">NO CLOSURE SIGNAL/);
  assert.ok(doc.includes('does not confirm that you can cross'));
  const partial = {...sky,sourceHealth:{traffic:ok}};
  for (const data of [partial,{...sky,generatedAt:iso(1)}, {...sky,sourceHealth:{alerts:ok,traffic:{...ok,retrievedAt:iso(-2.6)}}}])
    assert.match(render('skyway',data),/id="statusWord">VERIFY/);
  const closed = {...partial,officialStatus:{state:'CLOSED',source:'FL511 traffic events',officialText:'<script> $&'}};
  assert.match(render('skyway',closed),/id="statusWord">CLOSED/);
  assert.ok(render('skyway',closed).includes('&lt;script&gt; $&amp;'));
  assert.match(render('skyway',{...closed,sourceHealth:{alerts:ok}}),/id="statusWord">VERIFY/);
  assert.ok(doc.includes('class="hero-photo"') && doc.includes('width="1280" height="853"'));
  assert.equal(doc.split('1280px-Sunshine_Skyway_Bridge_from_the_Pier.jpg').length,5);
  assert.ok(!doc.includes('Special:Redirect') && doc.includes('Sangypot / Wikimedia Commons'));
});

test('Freighter opening uses the newest eligible position in the same report set',()=>{
  const doc = tracker([{...vessel,name:'Old',seen:iso(-10)},vessel,{...vessel,name:'Future',seen:iso(1)}]);
  assert.match(doc,/2 recent AIS reports. Latest position from LAKE &lt;TEST&gt;.*46.60° N, 84.33° W/);
  assert.ok(!tracker([{...vessel,seen:iso(-29.7)}]).includes('freighterOpening'));
});

test('Only fixed feeds, no visitor parameters, original scripts and canonical intact even on timeout', async()=>{
  const urls = [];
  const handler = createHandler(page,async(url,init)=>{
    urls.push(url);
    assert.equal(init.redirect,'error');
    assert.ok(init.signal);
    throw Error('slow');
  },()=>now);
  const request = async (tool,method='GET')=>{
    const res = {setHeader(k,v){this[k]=v;},status(n){this.code=n;return this;},send(s){this.body=s;},end(){}};
    await handler({method,query:{tool,town:'untrusted'}},res);
    return res;
  };
  for (const tool of ['__proto__','../index',['snow']]) assert.equal((await request(tool)).code,404);
  assert.equal((await request('snow','POST')).code,405);
  assert.equal(urls.length,0);
  const scripts = doc => doc.match(/<script[\s\S]*?<\/script>/g);
  for (const [key,route] of Object.entries(routes)) {
    const r=await request(key);
    assert.equal(r.code,200);
    assert.equal(r['X-Robots-Tag'],undefined);
    assert.match(r['Content-Type'],/^text\/html/);
    assert.ok(r.body.includes('rel="canonical" href="https://chrisizworski.com/'+route.path+'/"'));
    assert.deepEqual(scripts(r.body),scripts(html(key)));
    assert.ok(!r.body.includes('untrusted'));
    assert.equal(urls.at(-1),'https://chrisizworski.com/api/'+route.api);
    assert.match(r['Cache-Control'],/s-maxage=15, must-revalidate/);
  }
  assert.equal((await request('snow','HEAD')).body,'');
});

const chrome = ['/usr/bin/google-chrome','/usr/lib/chromium/chromium'].find(p=>fs.existsSync(p));
test('initial answers remain visible at phone and desktop widths without app scripts', {skip:!chrome && 'No local Chrome'},()=>{
  const {join} = require('node:path');
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(),'tool-layout-'));
  try {
    const fixtures = [
      ['watchPick',render('duluth',canal)],['snowSummary',render('snow',snow)],
      ['statusHeading',render('skyway',sky)],['freighterOpening',tracker([vessel])]
    ];
    let frames = '';
    for (const [id,doc] of fixtures) {
      const clean = doc.replace(/<script[\s\S]*?<\/script>/gi,'')
        .replace(/<link [^>]*>/gi,tag=>{
          const css = tag.match(/href="\/(assets\/[a-z0-9.-]+\.css)/i)?.[1];
          return css && fs.existsSync('public/'+css) ? '<style>'+fs.readFileSync('public/'+css,'utf8')+'</style>' : '';
        }).replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">');
      for (const width of [390,1366]) frames += '<iframe title="'+id+'" width="'+width+'" height="844" srcdoc="'+
        clean.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe>';
    }
    const file = join(dir,'layout.html');
    fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><body>'+frames+`
      <script>onload=()=>{
        const rows=Array.from(document.querySelectorAll('iframe'),f=>{
          const e=f.contentDocument.getElementById(f.title);
          const b=e.getBoundingClientRect();
          return [f.title,f.width,b.width>0 && b.height>0 && b.left>=-1 && b.right<=Number(f.width)+1];
        });
        document.body.textContent=JSON.stringify(rows);
      };</script>`);
    const out = require('node:child_process').execFileSync(chrome,[
      '--headless','--disable-gpu','--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND',
      '--user-data-dir='+dir,'--dump-dom',require('node:url').pathToFileURL(file).href
    ],{encoding:'utf8',timeout:30000,maxBuffer:8000000});
    const rows=JSON.parse(out.match(/<body>(\[.*\])<\/body>/)?.[1] || '[]');
    assert.equal(rows.length,8);
    assert.deepEqual(rows.filter(r=>!r[2]),[]);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('direct API paths and previews retain their noindex headers independently of public HTML',()=>{
  const {headers} = require('../vercel.json');
  const noindex = rule => rule.headers.some(h => h.key==='X-Robots-Tag' && h.value.includes('noindex'));
  assert.ok(headers.some(h => h.source==='/api/(.*)' && noindex(h)));
  assert.ok(headers.some(h => h.has?.some(x => x.type==='host' && x.value.includes('vercel')) && noindex(h)));
});
