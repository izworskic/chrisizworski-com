const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const photos = JSON.parse(fs.readFileSync("data/up-waterfall-photo-provenance.json", "utf8"));
const sitemap = fs.readFileSync("public/sitemap-up-waterfalls.xml", "utf8");

test("every published waterfall photo has uniquely identified subject, primary source and commercial-use license", () => {
  assert.equal(photos.photos.length, 47);
  assert.equal(new Set(photos.photos.map(x => x.id)).size, photos.photos.length);
  assert.equal(new Set(photos.photos.map(x => x.imageUrl)).size, photos.photos.length);
  assert.deepEqual(new Set(photos.photos.map(x => x.id)), new Set(["wagner-falls","bond-falls","miners-falls","sable-falls","munising-falls","spray-falls","mosquito-falls","agate-falls","manabezho-falls","nawadaha-falls","great-conglomerate-falls","potawatomi-falls","sandstone-falls","laughing-whitefish-falls","scott-falls","bridalveil-falls","elliot-falls","manido-falls","o-kun-de-kun-falls","gorge-falls","eagle-river-falls","houghton-douglass-falls","bonanza-falls","gabbro-falls","yondota-falls","lepisto-falls","jumbo-falls","canyon-falls","greenstone-falls","haven-falls","chapel-falls","middle-hungarian-falls","wright-street-falls","rainbow-falls","upper-hungarian-falls","saxon-falls","pemene-falls","lower-hungarian-falls","montreal-falls-keweenaw","little-union-gorge-falls","nonesuch-falls","kakabika-falls","horseshoe-falls","mex-i-min-e-falls","superior-falls","overlooked-falls","yellow-dog-falls"]));
  for (const p of photos.photos) {
    assert.equal(p.role, "verified-guide-photo");
    if(p.id === "chapel-falls") {
      assert.equal(p.imageUrl, "https://www.nps.gov/piro/planyourvisit/images/ChapelFalls-crop.jpg?autorotate=false&maxwidth=960");
      assert.equal(p.sourceUrl, "https://www.nps.gov/piro/planyourvisit/waterfalls.htm");
      assert.equal(p.creator, "National Park Service");
      assert.match(p.license, /^Public domain/);
    } else if (p.id === "nonesuch-falls") {
      assert.equal(p.imageUrl, "https://live.staticflickr.com/65535/52105545410_d512e133c4_b.jpg");
      assert.equal(p.sourceUrl, "https://www.flickr.com/photos/76767740@N08/52105545410/");
      assert.equal(p.creator,"Curtis Abert");
      assert.equal(p.license,"CC BY 2.0");
    } else if (p.id === "kakabika-falls") {
      assert.equal(p.imageUrl, "https://live.staticflickr.com/4417/36539912553_0bd3bba3db_b.jpg");
      assert.equal(p.sourceUrl, "https://www.flickr.com/photos/ottawanf/36539912553/");
      assert.equal(p.creator, "US Forest Service · Randi Ellsworth");
      assert.match(p.license,/^Public domain/);
    }
    else if (p.id === "horseshoe-falls") {
      assert.equal(p.imageUrl,"https://live.staticflickr.com/65535/54027627971_a697771fc6_b.jpg");
      assert.equal(p.sourceUrl,"https://www.flickr.com/photos/181920661@N03/54027627971/");
      assert.equal(p.creator,"Joseph Gage");
      assert.equal(p.license,"CC BY-SA 2.0");
     } else if (p.id === "overlooked-falls") {
      assert.equal(p.imageUrl,"https://live.staticflickr.com/65535/54744985841_2a0b7c3d7b_b.jpg");
      assert.equal(p.sourceUrl,"https://www.flickr.com/photos/76767740@N08/54744985841/");
      assert.equal(p.creator,"Curtis Abert");
      assert.equal(p.license,"CC BY 4.0");
    } else if (p.id === "superior-falls") {
      assert.equal(p.imageUrl,"https://live.staticflickr.com/65535/53993293230_0a69202faa_b.jpg");
      assert.equal(p.sourceUrl,"https://www.flickr.com/photos/76767740@N08/53993293230/");
      assert.equal(p.creator,"Curtis Abert");
      assert.equal(p.license,"CC BY 2.0");
    } else if (p.id === "mex-i-min-e-falls") {
      assert.equal(p.imageUrl,"https://live.staticflickr.com/4213/35037511610_90df139503_b.jpg");
      assert.equal(p.sourceUrl,"https://www.flickr.com/photos/ottawanf/35037511610/");
      assert.equal(p.creator,"Ottawa National Forest");
      assert.match(p.license,/^Public domain/);
    } else {
      assert.match(p.imageUrl, /^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//);
      assert.ok(p.sourceUrl.startsWith("https://commons.wikimedia.org/wiki/File:"));
    }
    assert.match(p.license, /^(CC BY (?:2\.0|3\.0|4\.0)|CC BY-SA (?:2\.0|3\.0|4\.0)|Public domain)/);
    assert.ok(p.identityEvidence.length > 45);
    assert.match(p.alt.toLowerCase(), new RegExp(p.name.toLowerCase().replaceAll(" ", "\\s+")));
    assert.ok(p.imageDate === "unknown" || p.imageDate <= photos.reviewed);
    if (p.id === "lower-hungarian-falls") {
      // Precisely identified lower-tier original is 544x749. Do not fabricate higher resolution or use the wrong falls.
      assert.equal(p.width,544);
      assert.equal(p.height,749);
    } else assert.ok(p.width >= 640 && p.height >= 400);
  }
});

test("named waterfall guide displays the correct source-credited picture and honest dates", () => {
  for (const p of photos.photos) {
    const html=fs.readFileSync(p.page,"utf8");
    assert.match(html, /<meta name="robots" content="index,follow,max-image-preview:large">/);
    assert.ok(html.includes('<h1>'+p.name) || (p.id==='munising-falls' && html.includes('<h1>Is Munising Falls open?</h1>')) || (p.id === 'montreal-falls-keweenaw' && html.includes('<h1>Montreal Falls:')),p.id);
    assert.ok(html.includes('class="upfall-verified-photo"'),p.id);
    assert.ok(html.includes('src="'+p.imageUrl.replaceAll('&','&amp;')+'"'),p.id);
    assert.ok(html.includes('content="'+p.imageUrl.replaceAll('&','&amp;')+'"'),p.id+' OG image');
    assert.ok(html.includes('alt="'+p.alt.replaceAll("&","&amp;")+'"'),p.id);
    assert.ok(html.includes('href="'+p.sourceUrl+'"'),p.id+' attribution');
    assert.ok(html.includes('href="'+p.licenseUrl+'"'),p.id+' license');
    if (p.license.startsWith("CC ")) assert.match(p.licenseUrl, /^https:\/\/creativecommons\.org\/licenses\/by(?:-sa)?\/[234]\.0\/$/, p.id+" invalid CC terms");
    assert.ok(html.includes('historical scene, not current conditions'), p.id+" photograph must not imply real-time conditions");
    assert.ok(html.includes(p.creator),p.id+' photo author should be visibly credited');
    assert.ok(html.includes('historical scene, not current conditions'),p.id);
    const expectedRevision = ["eagle-river-falls", "haven-falls", "houghton-douglass-falls", "upper-hungarian-falls", "middle-hungarian-falls", "lower-hungarian-falls", "montreal-falls-keweenaw"].includes(p.id) ? "2026-12-19" : ["laughing-whitefish-falls", "nawadaha-falls", "manido-falls", "manabezho-falls", "great-conglomerate-falls", "potawatomi-falls", "gorge-falls", "sandstone-falls", "rainbow-falls", "munising-falls", "wagner-falls", "miners-falls", "chapel-falls", "sable-falls", "elliot-falls", "sturgeon-falls", "trap-falls", "bond-falls", "upper-hungarian-falls", "middle-hungarian-falls", "lower-hungarian-falls"].includes(p.id) ? "2026-12-18" : ["middle-hungarian-falls","wright-street-falls","rainbow-falls","upper-hungarian-falls","saxon-falls","pemene-falls","lower-hungarian-falls","montreal-falls-keweenaw","little-union-gorge-falls","nonesuch-falls","kakabika-falls","horseshoe-falls","mex-i-min-e-falls","superior-falls"].includes(p.id) ? "2026-11-14" : ["overlooked-falls","yellow-dog-falls"].includes(p.id) ? "2026-11-16" : "2026-11-12";
    assert.ok(html.includes('"dateModified":"'+expectedRevision+'"'),p.id);
    assert.ok(sitemap.includes('<loc>https://chrisizworski.com/upper-peninsula-waterfalls/'+p.id+'/</loc><lastmod>'+expectedRevision+'</lastmod>'),p.id);
    // Only the three explicitly labeled, fully credited alternative walks may feature a second subject.
    const primary = p.id!=='munising-falls' ? html : html.replace(/<article class="mu-walk" data-walk="(wagner|miners|chapel)">[\s\S]*?<\/article>/g,(card,name)=>{
      const alt=photos.photos.find(x=>x.id===name+'-falls');
      assert.ok(alt && card.includes('<h3>'+alt.name+'</h3>') && card.includes(alt.creator));
      assert.ok(card.includes('src="'+alt.imageUrl.replaceAll('&','&amp;')+'"') && card.includes(alt.sourceUrl) && card.includes(alt.licenseUrl));
      assert.equal((card.match(/<img /g)||[]).length,1);
      return '';
    });
    for (const other of photos.photos.filter(x=>x.id!==p.id))assert.ok(!primary.replaceAll('&amp;','&').includes('src="'+other.imageUrl+'"'),p.id+' must not borrow '+other.id+' photo');
  }
});

test("no false photograph or permission claims on access-restricted research pages", () => {
  for(const path of ["public/upper-peninsula-waterfalls/research/dead-river-falls/index.html","public/upper-peninsula-waterfalls/research/au-train-falls/index.html","public/upper-peninsula-waterfalls/research/alger-falls-highway-parking-review/index.html"]){
    const html=fs.readFileSync(path,"utf8");
    assert.match(html, /noindex,follow/);
    assert.ok(!html.includes('class="upfall-verified-photo"'));
  }
  const closed=fs.readFileSync("public/upper-peninsula-waterfalls/sandstone-falls/index.html","utf8");
  assert.ok(closed.includes("trail closure reported in this guide"));
  const houghton=fs.readFileSync("public/upper-peninsula-waterfalls/houghton-douglass-falls/index.html","utf8");
  assert.ok(houghton.includes("developing scenic site"));
  const gorge=fs.readFileSync("public/upper-peninsula-waterfalls/gorge-falls/index.html","utf8");
  assert.ok(gorge.includes("Existing access restrictions"));
  const css=fs.readFileSync("public/assets/up-waterfalls.css","utf8");
  assert.ok(css.includes(".upfall-verified-photo"));
  assert.ok(css.includes("object-fit:contain"));
});

test("photo coverage queue reconciles all curated waterfall IDs exactly once", () => {
  const catalog=JSON.parse(fs.readFileSync("data/up-waterfalls.json", "utf8"));
  const queue=JSON.parse(fs.readFileSync("data/up-waterfall-photo-review-queue.json","utf8"));
  const ids=new Set(catalog.waterfalls.map(x => x.id));
  const published=new Set(photos.photos.map(x => x.id));
  const pending=new Set(queue.pending.map(x => x.id));
  assert.equal(ids.size, 80);
  assert.equal(queue.catalogCount, ids.size);
  assert.equal(queue.verifiedPhotoCount, published.size);
  assert.equal(queue.unphotographedCuratedCount, pending.size);
  assert.equal(queue.unphotographedCuratedCount + queue.verifiedPhotoCount, ids.size);
  assert.equal(pending.size, queue.pending.length);
  for (const id of published) assert.ok(ids.has(id),"Published photo not in waterfall inventory: "+id);
  for (const item of queue.pending) {
    assert.ok(ids.has(item.id),"Unrecognized waterfall photo queue item: "+item.id);
    assert.ok(!published.has(item.id),"Double counted waterfall photo: "+item.id);
    assert.equal(item.photoStatus,"not-yet-verified");
    assert.ok(!item.imageUrl && !item.photoRightsCleared, "Unreviewed queue row cannot provide published media");
  }
  for (const id of ids) assert.ok(published.has(id)||pending.has(id), "Missing photo source decision: "+id);
});
