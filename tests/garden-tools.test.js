// Behaviour of the Michigan garden tools as a visitor sees them, on fixed dates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTool } from '../scripts/lib/garden-tool-harness.mjs';

const f = r => `public/${r}/index.html`;

test('planting calendar: this week, crop lookup and old links', () => {
  const p = loadTool(f('zone-6a-planting-calendar'), { today: '2026-03-10' });
  assert.equal(p.text('weekBadge'), 'In season now');
  assert.match(p.text('weekTitle'), /near Bay City/);
  assert.match(p.text('weekNow'), /Start tomatoes indoors/);
  assert.match(p.text('cropTitle'), /Tomatoes near Bay City/);
  const old = loadTool(f('zone-6a-planting-calendar'), { search: '?city=grayling&safe=1' });
  assert.equal(old.$('citySel').value, 'grayling');
  assert.ok(old.$('timeline').children.length > 20);
  assert.match(old.text('frostFacts'), /Cautious date/);
  const quiet = loadTool(f('zone-6a-planting-calendar'), { today: '2026-01-05' });
  assert.equal(quiet.text('weekBadge'), 'A quiet week');
  assert.match(quiet.text('weekWhy'), /Tend what is growing/);
});

test('frost dates: published odds, bounded ranges, record limits and fall context', () => {
  const p = loadTool(f('michigan-frost-dates'), { today: '2026-04-20' });
  assert.match(p.text('frostTitle'), /^In Bay City, May 9 is the cautious spring planning date\./);
  assert.equal(p.text('riskBadge'), 'Historical risk range');
  assert.match(p.text('riskTitle'), /75.100% historical risk range/);
  p.set('plantDate', '2026-05-02');
  assert.match(p.text('riskTitle'), /50% chance/);
  p.set('plantDate', '2026-05-05');
  assert.match(p.text('riskTitle'), /25.50% historical risk range/);
  p.set('plantDate', '2026-05-12');
  assert.match(p.text('riskTitle'), /after the 25% date; risk is not quantified/);
  p.set('plantDate', '2026-05-26');
  assert.match(p.text('riskTitle'), /latest spring freeze in the source record/);
  p.set('plantDate', '2026-06-10');
  assert.equal(p.text('riskBadge'), 'Exact risk not reported');
  assert.match(p.text('riskWhy'), /does not establish zero risk/);
  const fall = loadTool(f('michigan-frost-dates'), { today: '2026-10-24' });
  assert.equal(fall.text('riskBadge'), 'Fall planning');
  assert.match(fall.text('riskTitle'), /at or beyond the approximate fall reference/);
  fall.set('stationSel', 'adrian');
  assert.match(fall.text('riskTitle'), /no documented fall reference/);
  assert.match(fall.text('frostFacts'), /Not reported/);
  assert.equal((p.html.match(/<tr data-n=/g) || []).length, 78, 'the full station table stays');
});

test('frost guide stays evergreen and calendar respects selected season', () => {
  const november = loadTool(f('michigan-frost-dates'), { today: '2026-11-20', search: '?station=bay-city' });
  assert.match(november.html, /<title>Michigan Last Frost Dates by City: Frost Risk & Planting<\/title>/);
  assert.doesNotMatch(november.html, /<h1>[^<]*2026/);
  assert.match(november.text('frostSeason'), /calendar export for 2027/);
  november.click('icsBtn');
  const next = november.doc.downloads.at(-1);
  assert.match(next, /DTSTART;VALUE=DATE:202704/);
  assert.match(next, /DTSTART;VALUE=DATE:202710/);
  assert.doesNotMatch(next, /DTSTART;VALUE=DATE:2026/);

  const chosen = loadTool(f('michigan-frost-dates'), { today: '2026-11-20', search: '?station=bay-city&date=2028-05-12' });
  assert.match(chosen.text('frostSeason'), /Checking May 12, 2028/);
  assert.equal(chosen.text('riskBadge'), 'Exact risk not reported');
  chosen.click('icsBtn');
  const selected = chosen.doc.downloads.at(-1);
  assert.match(selected, /DTSTART;VALUE=DATE:202804/);
  assert.match(selected, /DTSTART;VALUE=DATE:202810/);
  assert.doesNotMatch(selected, /DTSTART;VALUE=DATE:2027/);

  const spring = loadTool(f('michigan-frost-dates'), { today: '2027-04-20' });
  assert.match(spring.text('frostSeason'), /Spring planning for 2027/);
});

test('frost planning rolls to next spring after local fall frost, not spring thaw', () => {
  const summer = loadTool(f('michigan-frost-dates'), { today: '2027-06-10', search: '?station=bay-city' });
  assert.match(summer.text('frostSeason'), /Spring planning for 2027/);
  assert.match(summer.text('frostFacts'), /Oct 3/);
  summer.click('icsBtn');
  assert.match(summer.doc.downloads.at(-1), /DTSTART;VALUE=DATE:202704/);
  assert.match(summer.doc.downloads.at(-1), /DTSTART;VALUE=DATE:202710/);

  const before = loadTool(f('michigan-frost-dates'), { today: '2027-10-02', search: '?station=bay-city' });
  assert.match(before.text('frostSeason'), /calendar export for 2027/);
  const boundary = loadTool(f('michigan-frost-dates'), { today: '2027-10-03', search: '?station=bay-city' });
  assert.match(boundary.text('frostSeason'), /calendar export for 2027/);

  const following = loadTool(f('michigan-frost-dates'), { today: '2027-10-04', search: '?station=bay-city' });
  assert.match(following.text('frostSeason'), /calendar export for 2028/);
  following.click('icsBtn');
  const next = following.doc.downloads.at(-1);
  assert.match(next, /DTSTART;VALUE=DATE:202804/);
  assert.match(next, /DTSTART;VALUE=DATE:202810/);
  assert.doesNotMatch(next, /DTSTART;VALUE=DATE:2027/);

  const explicit = loadTool(f('michigan-frost-dates'), {
    today: '2027-10-04', search: '?station=bay-city&date=2029-05-12'
  });
  assert.match(explicit.text('frostSeason'), /Checking May 12, 2029/);
  explicit.click('icsBtn');
  assert.match(explicit.doc.downloads.at(-1), /DTSTART;VALUE=DATE:202905/);
});

test('tomato check: windows in order, readings decide go or wait', () => {
  const p = loadTool(f('when-to-plant-tomatoes-michigan'), { today: '2026-05-20' });
  assert.match(p.text('tTitle'), /tomato planting time near Bay City/);
  p.set('tSoil', '56', 'input');
  assert.equal(p.text('tBadge'), 'Wait for warmer soil');
  p.set('tSoil', '62', 'input'); p.set('tLow', '55', 'input');
  assert.equal(p.text('tBadge'), 'Plant today');
  assert.match(p.html, /id="tomato-quick-answer"/);
});

test('tomato guide stays evergreen and exports one planting year', () => {
  const november = loadTool(f('when-to-plant-tomatoes-michigan'), { today: '2026-11-20', search: '?station=bay-city' });
  assert.match(november.html, /<title>When to Plant Tomatoes in Michigan: Dates by Region<\/title>/);
  assert.doesNotMatch(november.html, /<h1>[^<]*2026/);
  assert.match(november.text('tSeason'), /Planning for 2027/);
  assert.match(november.text('tTitle'), /plan your 2027 tomato season/);
  november.click('tIcs');
  const next = november.doc.downloads.at(-1);
  assert.match(next, /DTSTART;VALUE=DATE:202703/);
  assert.match(next, /DTSTART;VALUE=DATE:202705/);
  assert.doesNotMatch(next, /DTSTART;VALUE=DATE:2026/);

  const selected = loadTool(f('when-to-plant-tomatoes-michigan'), { today: '2026-11-20', search: '?station=bay-city&date=2028-05-27' });
  assert.match(selected.text('tSeason'), /Planning for 2028/);
  selected.click('tIcs');
  const chosen = selected.doc.downloads.at(-1);
  assert.match(chosen, /DTSTART;VALUE=DATE:202803/);
  assert.match(chosen, /DTSTART;VALUE=DATE:202805/);
  assert.doesNotMatch(chosen, /DTSTART;VALUE=DATE:2027/);

  const spring = loadTool(f('when-to-plant-tomatoes-michigan'), { today: '2027-04-15' });
  assert.match(spring.text('tSeason'), /Planning for 2027/);
});

test('seed starting guide: zone answer, own frost date, fixed zone 6a data', () => {
  const p = loadTool(f('seed-starting-guide'), { today: '2026-04-20' });
  assert.match(p.text('ssTitle'), /^Zone 6a:/);
  assert.match(p.text('ssFacts'), /Apr 18/);
  p.set('ssLF', '2026-05-20');
  assert.match(p.text('ssTitle'), /^With a last frost of May 20:/);
  assert.doesNotMatch(p.$('tableArea').textContent, />, </);
});

test('matchmaker: instant picks in the browser, link restores answers', () => {
  const p = loadTool(f('heirloom-variety-matchmaker'));
  assert.equal(p.texts('.mm-card').length, 3);
  p.choose('space', 'balcony');
  const q = loadTool(f('heirloom-variety-matchmaker'), { search: p.doc.replaced.at(-1) });
  assert.equal(q.text('mmTitle'), p.text('mmTitle'));
  assert.doesNotMatch(p.html, /fetch\('\/api\/matchmaker'/);
});

test('soil temperature: measured, forecast and history answers, offline fallback, link into Plant Now', async () => {
  const { soilFetch } = await import('../scripts/lib/soil-fixtures.mjs');
  const open = (today, search = '', o = {}) => loadTool(f('michigan-soil-temperature'), { today, search, fetch: soilFetch({ today, ...o }) });
  const spring = open('2026-04-20', '?place=Flint&for=40');
  assert.equal(spring.text('soilBadge'), 'Warm enough');
  assert.match(spring.text('soilWhy'), /averaged \d+°F at MSU’s Flint station/);
  assert.match(spring.text('soilWhy'), /No forecast could be loaded/);
  assert.ok(!spring.doc.fetched.some(u=>String(u).includes('api.open-meteo.com')));
  assert.equal(spring.$('soilPlantNow').href, '/michigan-gardening/?place=Flint#plant-now');
  assert.ok(spring.$('soilChart').children.length > 10);
  spring.choose('soilFor', '60');
  assert.notEqual(spring.text('soilBadge'), 'Warm enough');
  assert.match(spring.text('soilFacts'), /Danger of frost past/);
  // The two MSU temperatures are the only thresholds, quoted from the 2009 guide.
  assert.deepEqual(Object.keys(spring.ctx.MISoil.THRESHOLDS), ['40', '60']);
  const fall = open('2026-10-24');
  assert.equal(fall.text('soilBadge'), 'Next spring');
  assert.match(fall.text('soilTitle'), /^Next spring, the soil near Bay City usually stays/);
  const off = open('2026-04-20', '', { failMSU: true });
  assert.equal(off.text('soilBadge'), 'Typical spring');
  assert.match(off.text('soilWhy'), /could not be loaded, so this is the station’s record only/);
  assert.match(off.$('soilPlantNow').href, /^\/michigan-gardening\/\?place=Bay\+City#plant-now$/, 'no stale reading is passed on');
  const noModel = open('2026-05-08', '?place=Flint&for=60', { failModel: true });
  assert.match(noModel.text('soilWhy'), /No forecast could be loaded|No forecast is available/);
  assert.doesNotMatch(noModel.text('soilBadge'), /Forecast/);
  const hub = loadTool(f('michigan-gardening'), { today: '2026-04-20' });
  assert.match(hub.html, /href="\/michigan-soil-temperature\/"/);
});

test('hub soil link carries the place', () => {
  const hub = loadTool(f('michigan-gardening'), { today: '2026-04-20', search: '?place=49783' });
  assert.equal(hub.document.querySelector('.pn-soil-link').href, '/michigan-soil-temperature/?place=49783');
});


test('Michigan Growing Season Explorer: crop and soil decisions tell the same story', () => {
  const p = loadTool(f('michigan-gardening'), { today: '2026-05-12' });
  assert.match(p.text('pnSeasonTitle'), /^Tomatoes: From seed tray/);
  assert.match(p.text('pnSeasonLocation'), /Bay City frost station/);
  assert.match(p.text('pnSeasonStepBody'), /one spring out of four/);
  assert.match(p.text('pnSeasonLandmarks'), /May 2/);
  assert.match(p.text('pnSeasonLandmarks'), /May 9/);
  assert.match(p.text('pnSeasonLandmarks'), /May 26/);
  assert.equal(p.$('pnRows').children.filter(x => x.classList.contains('pn-row-selected')).length, 1);

  p.set('pnCrop', 'beans');
  assert.match(p.text('pnSeasonTitle'), /^Snap beans: Two gates/);
  p.set('pnSoil', '55', 'input');
  assert.match(p.text('pnSeasonStatus'), /Wait for the soil/);
  p.set('pnSoil', '64', 'input');
  assert.match(p.text('pnSeasonStatus'), /Plant now/);
  assert.match(p.text('pnSeasonSteps'), /Above 60°F/);

  const first = p.$('pnSeasonSteps').children[0];
  first.dispatch('click');
  assert.match(p.text('pnSeasonStepTitle'), /Watch the frost odds/);
  p.$('pnSeasonSteps').children[2].dispatch('click');
  assert.match(p.text('pnSeasonStepTitle'), /Sow in the bed/);

  p.set('pnCrop', 'peas');
  assert.match(p.text('pnSeasonTitle'), /ground make the call/);
  assert.match(p.text('pnSeasonSteps'), /No fixed calendar date/);
  p.choose('pnWork', 'yes');
  assert.match(p.text('pnSeasonStatus'), /Plant now/);

  p.set('pnCrop', 'garlic');
  assert.match(p.text('pnSeasonTitle'), /fall planting for next summer/i);
  assert.match(p.text('pnSeasonStatus'), /hard freeze/);
  assert.equal(p.$('pnSeasonMissing').hidden, true);
  p.set('pnCrop', 'cilantro');
  assert.match(p.text('pnSeasonStatus'), /early spring or fall/);
  p.set('pnCrop', 'zinnias');
  assert.match(p.text('pnSeasonStatus'), /Minnesota Extension/);
  assert.equal(p.$('pnSeasonMissing').hidden, true);

  p.set('pnCrop', 'beans');
  p.set('pnPlace', '49783');
  assert.match(p.text('pnSeasonLocation'), /Sault Ste. Marie/);
  p.click('pnShare');
  const url = new URL(p.$('pnShareOut').value);
  assert.equal(url.searchParams.get('crop'), 'beans');
  const restored = loadTool(f('michigan-gardening'), { today: '2026-05-12', search: url.search });
  assert.match(restored.text('pnSeasonTitle'), /^Snap beans:/);
  assert.match(restored.text('pnSeasonLocation'), /Sault Ste. Marie/);

  p.set('pnPlace', 'Bay City');
  p.set('pnCrop', 'tomatoes');
  assert.match(p.text('pnSeasonTitle'), /^Tomatoes:/);
  assert.match(p.text('pnSeasonLandmarks'), /May 2/);
  assert.equal(p.$('pnRows').children.filter(x => x.classList.contains('pn-row-selected')).length, 1);
});

test('all-season notebook changes season and follows frost reference without inventing missing data', () => {
  const p=loadTool(f('michigan-gardening'), {today:'2026-11-01',search:'?place=Bay%20City'});
  assert.match(p.text('gyHeading'), /next garden/);
  p.set('gyMaturity','50','input');
  assert.match(p.text('gyResult'), /July 31, 2026/);
  assert.match(p.text('gyResult'), /has passed/);
  p.set('pnPlace','Adrian');
  assert.match(p.text('gyResult'), /not available/);
  p.set('pnPlace','Bay City');
  assert.match(p.text('gyResult'), /July 31, 2026/);
  const buttons=p.document.querySelectorAll('[data-garden-season]');
  buttons.find(b=>b.getAttribute('data-garden-season')==='spring').click();
  assert.match(p.text('gyHeading'), /soil/);
  buttons.find(b=>b.getAttribute('data-garden-season')==='fall').click();
  assert.match(p.text('gyHeading'), /next garden/);
});

test('my garden assembles selected plants and updates with location', () => {
 const p=loadTool(f('michigan-gardening'), {today:'2026-03-20',search:'?place=Bay%20City'});
 p.set('gardenPick','tomatoes');p.click('gardenAdd');
 p.set('gardenPick','peas');p.click('gardenAdd');
 assert.match(p.text('gardenPlan'),/Tomatoes/);assert.match(p.text('gardenPlan'),/Peas/);
 assert.match(p.text('gardenCount'),/2 plants/);
 const a=p.text('gardenPlan');p.set('pnPlace','49783');assert.notEqual(p.text('gardenPlan'),a);
 p.set('gardenPick','tomatoes');p.click('gardenAdd');assert.match(p.text('gardenCount'),/2 plants/);
});

test('my garden packet values use the shared fall planner', () => {
 const p=loadTool(f('michigan-gardening'),{today:'2026-04-15',search:'?place=Bay%20City'});
 p.set('gardenPick','lettuce');p.set('gardenDays','48','input');p.click('gardenAdd');
 assert.match(p.text('gardenPlan'),/packet 48 days plus 14-day buffer/);
 p.set('pnPlace','Adrian');assert.match(p.text('gardenPlan'),/No sourced fall frost date/);
});

test('garden packet days can be changed and cleared without removing the plant', () => {
 const p=loadTool(f('michigan-gardening'),{today:'2026-04-15',search:'?place=Bay%20City'});
 p.set('gardenPick','lettuce');p.set('gardenDays','48','input');p.click('gardenAdd');
 const card=p.$('gardenPlan').querySelector('.garden-plant');
 const input=card.querySelector('input');input.value='60';card.querySelector('.garden-save').click();
 assert.match(p.text('gardenPlan'),/packet 60 days plus 14-day buffer/);
 const updated=p.$('gardenPlan').querySelector('.garden-plant');
 updated.querySelector('input').value='';updated.querySelector('.garden-save').click();
 assert.match(p.text('gardenPlan'),/Leaf lettuce/);assert.doesNotMatch(p.text('gardenPlan'),/packet 60 days/);
});


test('planting calendar uses the shared engine and refuses unsourced fall station dates',()=>{
 const p=loadTool(f('zone-6a-planting-calendar'),{today:'2026-04-15',search:'?city=adrian&crop=garlic'});
 assert.match(p.text('frostFacts'),/Not reported for this station/);
 assert.match(p.text('cropNow'),/hard freeze/);
 assert.doesNotMatch(p.text('cropSteps'),/Oct/);
 p.set('cropSel','Zinnias');assert.match(p.text('cropNow'),/Minnesota Extension/);
 p.set('cropSel','Tomatoes');
 const before=p.text('cropSteps');p.choose('mode','cautious');assert.notEqual(p.text('cropSteps'),before);
 p.set('customLF','2026-05-20');assert.match(p.text('cropSteps'),/Mar 25/);
 p.click('icsBtn');assert.match(p.doc.downloads.at(-1),/BEGIN:VCALENDAR/);
});

test('saved garden shows upcoming, year-qualified references and updates when a plant is removed',()=>{
 const p=loadTool(f('michigan-gardening'),{today:'2026-11-01',search:'?place=Bay%20City'});
 p.set('gardenPick','tomatoes');p.click('gardenAdd');
 assert.equal(p.$('gardenAhead').hidden,false);assert.match(p.text('gardenAhead'),/Start indoors: Tomatoes/);
 assert.match(p.text('gardenAhead'),/2027/);assert.match(p.text('gardenAhead'),/forecast/);
 const card=p.$('gardenPlan').querySelector('.garden-plant');card.querySelector('.garden-remove').click();
 assert.equal(p.$('gardenAhead').hidden,true);
});

test('fall notebook rolls next year after the typical fall frost and respects missing station data',()=>{
 const p=loadTool(f('michigan-gardening'),{today:'2026-11-01',search:'?place=Bay%20City'});
 p.set('gardenPick','lettuce');p.set('gardenDays','48','input');p.click('gardenAdd');
 assert.match(p.text('gardenAhead'),/Fall planning reference: Leaf lettuce/);assert.match(p.text('gardenAhead'),/2027/);
 p.set('pnPlace','Adrian');assert.equal(p.$('gardenAhead').hidden,true);assert.match(p.text('gardenPlan'),/No sourced fall frost date/);
});


test('garden homepage does not show a portrait or broken portrait placeholder',()=>{
 const p=loadTool(f('michigan-gardening'));
 assert.doesNotMatch(p.html,/chris-izworski-portrait|hm-brand-avatar/);
});

test('a past fall planning reference is identified as having passed',()=>{
 const p=loadTool(f('michigan-gardening'),{today:'2026-09-01',search:'?place=Bay%20City'});
 p.set('gardenPick','lettuce');p.set('gardenDays','48','input');p.click('gardenAdd');
 assert.match(p.text('gardenPlan'),/planning reference has already passed/i);
});

test('soil station input rejects duplicate conflicts, bad dates and false numeric readings',()=>{
 const p=loadTool(f('michigan-soil-temperature'),{today:'2026-04-20'}),S=p.ctx.MISoil;
 const row=(date,lo,hi)=>({date,stmp_05cm_min:lo,stmp_05cm_max:hi});
 const rows=S.fromMSU({data:{Table:[row('2026-04-19',42,48),row('2026-04-19',44,48),row('2026-04-18',' ',50),row('2026-02-30',42,48),row('2026-04-17',42,48),row('2026-04-17',42,48)]}});
 assert.deepEqual(Array.from(rows,r=>r.iso),['2026-04-17','2026-04-18']);assert.equal(rows[1].t,null);
 const th=S.THRESHOLDS[40];
 assert.equal(S.settledLive([{iso:'2026-04-15',t:45},{iso:'2026-04-17',t:45},{iso:'2026-04-19',t:45}],th),null);
 assert.equal(S.settledLive([{iso:'2026-04-17',t:45},{iso:'2026-04-18',t:45},{iso:'2026-04-19',t:45}],th).iso,'2026-04-17');
 assert.equal(S.warm(60,S.THRESHOLDS[60]),false);
 const st=S.station('flt'),measured=['16','17','18'].map(d=>({iso:'2026-04-'+d,t:45}));
 assert.equal(S.assess(st,40,'2026-04-20',{measured}).code,'RECHECK');
});
test('soil invalid location clears old reading and never falls back silently',async()=>{
 const {soilFetch}=await import('../scripts/lib/soil-fixtures.mjs');
 const p=loadTool(f('michigan-soil-temperature'),{today:'2026-04-20',fetch:soilFetch({today:'2026-04-20'})});
 p.set('soilPlace','Atlantis');assert.equal(p.text('soilBadge'),'Location unknown');
 assert.doesNotMatch(p.text('soilFacts'),/Bay City/);
});

test('soil chart shows isolated station observations without bridging missing days',()=>{
 const today='2026-04-20',fetch=url=>String(url).includes('/session')?{status:200,body:{token:'test'}}:{status:200,body:{data:{Table:['15','17','19'].map(d=>({date:'2026-04-'+d,stmp_05cm_min:42,stmp_05cm_max:48}))}}};
 const p=loadTool(f('michigan-soil-temperature'),{today,fetch});
 assert.equal(p.document.querySelectorAll('.sl-meas-isolated').length,3);
 assert.equal(p.text('soilBadge'),'Check again');
});

test('an explicit calendar station survives sharing when the town resolves to a different station', () => {
  const at = search => loadTool(f('michigan-gardening'), { today:'2026-12-15', search });
  const garden = at('?from=calendar&seasonCrop=tomatoes&place=alpena');
  assert.match(garden.text('sp-answer'), /May 15/);
  garden.click('pnShare');
  const shared = new URL(garden.$('pnShareOut').value);
  assert.equal(shared.searchParams.get('place'), 'alpena');
  assert.match(at(shared.search).text('sp-answer'), /May 15/);
  assert.match(at('?place=alpena-wso').text('sp-answer'), /Jun 8/);
});
