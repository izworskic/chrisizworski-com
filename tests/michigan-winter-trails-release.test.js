import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8'),html=read('public/michigan-winter-trails/index.html'),js=read('public/assets/michigan-winter-trails.js');

test('crawlable statewide winter trail guide with 15 source-backed static trail systems and named routes',()=>{
  assert.match(html,/<h1(?:\s[^>]*)?>/);
  assert.match(html,/rel="canonical" href="https:\/\/chrisizworski\.com\/michigan-winter-trails\/"/);
  assert.equal((html.match(/class="wf-story"/g)||[]).length,15);
  assert.equal((html.match(/data-evidence="https:\/\//g)||[]).length,15);
  assert.match(html,/numberOfItems":15/);
  assert.match(html,/https:\/\/chrisizworski\.com\/#person/);
  assert.match(html,/<noscript>/);
  for(const region of ['up','north','south'])assert.ok(html.includes('data-region="'+region+'"'),region);
  for(const tag of ['snowshoe','ski','bike','hike'])assert.ok(html.includes('data-tag="'+tag+'"'),tag);
  for(const bad of ['michigan-winter-wildlife','great-lakes-winter-guide','michigan-winter-night-sky']){
    assert.ok(!html.includes('href="/'+bad+'/"'),'unreleased sibling link '+bad);
  }
});

test('closures, ski-only rules, fat-tire windows and 7 quarantined route blockers are present in static HTML',()=>{
  assert.match(html,/indefinite footbridge closure/i);
  assert.match(html,/Au Sable River Foot Trail/);
  assert.match(html,/Lantern Loop/);
  assert.match(html,/cross-country ski only/i);
  assert.match(html,/December 15 through March 15|Dec 15–Mar 15/);
  assert.match(html,/8890 West Shore Drive/);
  assert.match(html,/no e-bikes/i);
  assert.match(html,/Anderson Lake State Forest Campground and pathway access roads are not plowed/i);
  assert.match(html,/closed indefinitely because of the condition of five footpath bridges/i);
  assert.match(html,/cross-country ski only/i);
  assert.match(html,/Muncie Lakes[^<]*avoid walking on groomed ski tracks/i);
  assert.match(html,/Pine Bowl[^<]*steep outer descents/i);
  assert.match(html,/Anderson Lake Pathway/);
  assert.match(html,/Snow depth is not plowed parking/);
  assert.doesNotMatch(html,/guaranteed plowed parking|all trails are groomed daily/i);
});

test('photo credits and source rights are explicit with honest seasonal/archival disclosures across all 15 breakout cards',()=>{
  const photos=[...html.matchAll(/<figure class="wf-photo[^]*?<\/figure>/g)];
  const indices=[...html.matchAll(/<div class="wf-story-index"[\s\S]*?<\/div>/g)];
  assert.equal(photos.length,18);
  assert.equal(indices.length,0);
  for(const [photo] of photos){
    assert.match(photo,/Photo: <a/);
    assert.match(photo,/(CC BY|CC0|public[ -]domain|DNR public-use portfolio)/i);
    assert.match(photo,/figcaption/);
    assert.match(photo,/alt="[^"]+"/);
  }
  assert.match(html,/Joe Passe/);
  assert.match(html,/summer reference, not winter snow/);
  assert.match(html,/Guettarda/);
  assert.match(html,/Frozen cattail channels at Tobico Marsh/);
  assert.match(js,/revealPhotoFallback/);
  assert.match(js,/IMAGE UNAVAILABLE/);
});

test('DNR winter photos retain their source credits and precise scene disclosures',()=>{
  const porkies=html.match(/<article class="wf-story" id="stop-6"[\s\S]*?<\/article>/)?.[0];
  const vasa=html.match(/<article class="wf-story" id="stop-7"[\s\S]*?<\/article>/)?.[0];
  assert.ok(porkies); assert.ok(vasa);
  assert.match(porkies,/Tyler Leipprandt/);
  assert.match(porkies,/snowshoeing · February 2020 · archival image/);
  assert.match(vasa,/Michigan Department of Natural Resources/);
  assert.match(vasa,/specific snowshoe loop not identified/);
  for(const card of [porkies,vasa]) assert.match(card,/DNR public-use portfolio/);
});

test('interactive trail-use decoder, grouped Vasa map marker and 4-way filters are wired',()=>{
  assert.match(html,/id="trl-use-stage"/);
  assert.match(html,/id="trl-access"/);
  assert.match(js,/desc=\{/);
  assert.match(js,/groups=new Map/);
  assert.match(js,/trl-access/);
  assert.ok(existsSync('public/assets/michigan-winter-trails.css'));
  assert.ok(existsSync('public/assets/michigan-winter-trails.js'));
});

test('separate canonical has internal entry points and winter sitemap registration',()=>{
  for(const p of ['public/tools/index.html','public/michigan-destinations/index.html','public/michigan-winter-activities/index.html','public/frozen-michigan/index.html']){
    assert.ok(read(p).includes('href="/michigan-winter-trails/"'),p);
  }
  assert.ok(read('public/sitemap-winter.xml').includes('https://chrisizworski.com/michigan-winter-trails/'));
});

test('all 15 winter trail systems link to view-only Google Maps areas, never unverified parking directions',()=>{
  const blocks=[...html.matchAll(/<article class="wf-story"[\s\S]*?<\/article>/g)];
  assert.equal(blocks.length,15);
  for(const [b] of blocks){
    assert.match(b,/https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=[0-9.]+%2C-[0-9.]+/);
    assert.match(b,/View [^<]+ on Google Maps · area only, not verified parking/);
    assert.match(b,/target="_blank" rel="noopener noreferrer"/);
  }
  assert.match(js,/trl-popup-map-link/);
  assert.match(js,/encodeURIComponent\(lat\+','\+lng\)/);
  assert.doesNotMatch(html,/maps\/dir\/|directions\?api=1/);
});

test('Michigan Winter Trails uses locally hosted, version-locked Leaflet rather than remote unpkg',()=>{
  assert.ok(html.includes('src="/assets/leaflet-1.9.4.js"'));
  assert.ok(!html.includes('unpkg.com/leaflet'));
  assert.ok(existsSync('public/assets/leaflet-1.9.4.js'));
  assert.ok(existsSync('public/vendor/leaflet/LICENSE'));
});


test('winter access notices stay source-backed but no longer occupy the page before trail discovery',()=>{
  const map=html.indexOf('id="wf-map"'),explore=html.indexOf('id="explore"');
  const access=html.indexOf('<details class="trl-access-disclosure"'),science=html.indexOf('id="trl-science-title"');
  const dossiers=html.indexOf('id="wf-stories"');
  assert.ok(explore>0&&map>explore,'main trail map is available before the explanatory material');
  assert.ok(access>map&&access<dossiers,'details live with the map, before dossier cards');
  assert.ok(science>dossiers,'trail-use lesson comes after primary discovery');
  assert.doesNotMatch(html,/<section class="wf-shell trl-closure"|class="wf-shell trl-signpost"/);
  assert.match(html,/<details class="trl-access-disclosure" id="trl-winter-access">\s*<summary>/);
  assert.doesNotMatch(html,/<details class="trl-access-disclosure"[^>]*\bopen(?:\s|>)/);
  assert.equal((html.match(/Snow depth is not plowed parking/g)||[]).length,1);
  assert.match(html,/Hartwick Pines State Park \(Grayling\):/);
  assert.match(html,/Tahquamenon Falls State Park \(Paradise\):/);
  assert.match(html,/Anderson Lake State Forest Campground and pathway access roads are not plowed/);
  assert.match(html,/Open the DNR Tahquamenon Upper Falls Winter Map/);
  assert.match(html,/Check Hartwick Pines DNR Notices/);
  assert.match(read('public/assets/michigan-winter-trails.css'),/\.trl \.trl-access-disclosure summary:focus-visible/);
});

test('route lengths, access distinctions and map labels reflect the authority audit',()=>{
 for(const phrase of ['East City Limits Road','0.4 mi on older map','0.3 mi on older map','1,100-foot boardwalk','Giant Pines Loop (3.8 mi ski route)','intermittent grooming','5.7-mile route choices','Supply Road access is distinct','Good Harbor Bay (2.8 mi)','Shauger Hill (2.4 mi)','Lost Lake Loop West (3.1 mi)','Complete route distances are not verified']) assert.ok(html.includes(phrase),phrase);
 assert.doesNotMatch(html,/minimum 3\.5-inch tire width required/);
 assert.match(js,/Official access source/);
 assert.match(js,/trl-map-fit/);
});

test('Vasa authority mapped trailheads are separate from the regional weather coordinates',()=>{
 const cards=[...html.matchAll(/<article class="wf-story"[\s\S]*?<\/article>/g)].map(m=>m[0]);
 const arrivals=cards.filter(c=>c.includes('data-arrival-lat='));assert.equal(arrivals.length,2);
 for(const [id,lat,lng,name] of [['stop-7','44.7508115','-85.4941096','Bartlett Road'],['stop-8','44.7013359','-85.4835056','Supply Road']]){
  const c=arrivals.find(x=>x.includes('id="'+id+'"'));assert.ok(c);assert.ok(c.includes('data-arrival-lat="'+lat+'" data-arrival-lng="'+lng+'"'));assert.ok(c.includes('data-lat="44.750594" data-lng="-85.493329"'));assert.ok(c.includes(name));assert.match(c,/Exact driveway, current road access and lot plowing remain unverified/);assert.match(c,/March 2022/);assert.match(c,/class="trl-arrival-source"/);assert.match(c,/Current (?:dated )?observation unavailable/);
 }
 assert.match(html,/Full stacked system \(approx\. 2\.5 mi\)/);assert.match(html,/about 25 miles/);assert.match(html,/March 30, 2026/);
 assert.match(js,/function arrivalFor/);assert.match(js,/function clearArrival/);assert.match(js,/map\.setView\(\[a\.lat,a\.lng\],15,\{animate:false\}\)/);assert.match(js,/trl-arrival-pin/);assert.match(js,/source\.focus\(\{preventScroll:true\}\)/);assert.match(js,/popupclose/);assert.doesNotMatch(js,/maps\/dir\/|directions\?api=1/);
});

test('Meadows arrival source conflict cannot become navigation clearance',()=>{assert.match(html,/DNR and TART list 4450 Bartlett Road; the county lists 4444/);assert.match(html,/Completion and the current connector to the ski start are not confirmed/);assert.match(html,/Meadows 3K \(Nordic ski route\)/);assert.match(html,/precise marked start and parking connection are not yet verified/);assert.match(js,/fadeAnimation:false/);assert.match(js,/popup\.dataset\.arrivalFor=card\.id/);});
