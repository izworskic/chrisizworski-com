const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const result=require('../public/assets/field-worksheets.js');
const examples=[
  ['watch',['00:30','30','10','15'],/11:35 PM the previous day/],
  ['harvest',['2028-02-28','2028-04-28'],/^60 days available/],
  ['peppers',['2028-02-28','1'],/February 29, 2028/],
  ['routes',['44','45'],/A is shorter by 1 min/],
  ['border',['50','0','35','10'],/B is shorter by 5 min/],
  ['photo',['14:30','14:42'],/12 min after/],
  ['count',['7','15','8','30'],/28 and the second is 16/],
  ['taps',['2.5','5'],/0.5 gallons/],
  ['seeds',['20','17'],/85% germination/],
  ['loop',['4.5','3','10'],/1 hr 40 min/]
];
test('Field worksheets use only entered values and preserve a missing observation',()=>{
  for (const [mode,values,pattern] of examples) {
    assert.match(result(mode,values),pattern);
    for (const i of values.keys())assert.equal(result(mode,values.map((x,j)=>i===j?'':x)),'');
  }
  assert.match(result('seeds',['5','6']),/no more sprouts/);
  assert.match(result('loop',['4','0','5']),/Check/);
  assert.match(result('watch',['25:00','1','0','5']),/Check/);
  assert.match(result('border',['35','10','50','0']),/A is shorter/);
  assert.match(result('photo',['14:42','14:30']),/12 min before/);
  assert.match(result('harvest',['2027-05-25','2027-05-24']),/Choose/);
  assert.match(result('count',['7','0','8','30']),/Check/);
});
test('Each expansion stays in the guide and links to its own project context',()=>{
  const read=file=>fs.readFileSync(path.join(__dirname,'../public',file,'index.html'),'utf8');
  const chapters=new Set(require('../config/project-guides.json').map(row=>row.id));
  const pages=[
    "heirloom-tomatoes-michigan",
    "soo-locks",
    "sunshine-skyway-bridge",
    "great-lakes-freighter-tracking",
    "gordie-howe-bridge-wait-time",
    "waterfowl-freeze-line",
    "detroit-river-freighters",
    "duluth-canal-park",
    "michigan-maple-sap-run",
    "michigan-seed-libraries",
    "michigan-cross-country-skiing",
    "marquette-ore-dock",
    "heirloom-peppers-michigan",
    "great-lakes-birding"
];
  for(const folder of pages){
    const source=read(folder);
    const blocks=[...source.matchAll(/<details class="ciw" data-ci-worksheet="([^"]+)"[^>]*>([\s\S]*?)<\/details>/g)];
    assert.equal(blocks.length,1,folder);
    const [,mode,body]=blocks[0];
    assert.equal((body.match(/<input /g)||[]).length,examples.find(x=>x[0]===mode)[1].length);
    const link=body.match(/href="\/chris-izworski-works\/#([^"]+)">Chris Izworski<\/a>/);
    assert.ok(link && chapters.has(link[1]),folder);
    assert.ok(!/https?:|<form|<iframe/.test(body));
    assert.ok(source.includes('href="https://chrisizworski.com/'+folder+'/"'));
    assert.equal(source.split('/assets/field-worksheets.js').length,2);
    assert.equal(source.split('/assets/field-worksheets.css').length,2);
  }
});
