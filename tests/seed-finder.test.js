import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { detectCrop, seedsFromLabel, seedsFromText, daysToMaturity, varietyName, varietyKey, fromShopify, fromWoo, fromJohnnys, inheritsPacketCount } from '../scripts/seed-finder/normalize.mjs';
import { group } from '../scripts/seed-finder/harvest.mjs';
import { STORES } from '../scripts/seed-finder/stores.mjs';

const root = path.resolve(import.meta.dirname, '..');
const store = (id, extra = {}) => ({ ...STORES.find((s) => s.id === id), ...extra });

// Fixtures trimmed from the 2026-12-01 store probe.
const bakerCreek = { title: 'Tomato Seeds, Cherokee Purple', handle: 'tomato-cherokee-purple', product_type: 'Tomato Seeds', vendor: 'Baker Creek Heirloom Seed Co.', tags: ['Tomato Seeds'], body_html: '<p>An old Cherokee heirloom, pre-1890 variety.</p>', variants: [{ title: 'Default Title', price: '3.50', available: true }] };
const territorial = { title: 'Cappuccino Tomato', handle: 'cappuccino', product_type: 'TOMATO', vendor: 'Territorial Seed', tags: ['Pollination Code:F1', 'Organic Availability Flag:'], body_html: '92 days. Cappuccino offers a savory experience.', variants: [
  { title: 'TRANSPLANT / SHIPS FIRST HALF OF APRIL', price: '5.95', available: true },
  { title: 'SEED / 100 seeds SOLD OUT', price: '14.95', available: false },
  { title: 'SEED / 20 seeds', price: '4.95', available: true }] };
const migardener = { title: 'White Cherry Tomato', handle: 'white-cherry', product_type: 'Tomato', vendor: 'MIgardener', tags: ['days-to-maturity_60-80', 'seed-count_25', 'Indeterminate'], body_html: 'Indeterminate - round creamy white cherry tomatoes.', variants: [{ title: 'Default Title', price: '2.20', available: true }] };
const pinetree = { title: 'Mimosa Tomato (Organic F1 Hybrid 60 Days)', handle: 'mimosa', product_type: 'Vegetables', vendor: 'Pinetree Garden Seeds', tags: ['Hybrid', 'Organic Seeds'], body_html: 'Orange grape tomato. Bred by Johnny\'s. 10 seeds PLANTING Germination: 7-14 days', variants: [{ title: 'Default Title', price: '5.25', available: true }] };
const rohrer = { title: 'Indigo Apple Tomato', handle: 'indigo-apple', product_type: 'Tomato - Slicer/Beefsteak', vendor: 'HIGH MOWING SEEDS', tags: ['Organic_Yes'], body_html: 'High Mowing Organic Seeds Packet. (Approx. 10 seeds/pkt.) Indeterminate', variants: [{ title: 'Default Title', price: '3.95', available: true }] };
const book = { title: 'Simply Tomato: 100 Recipes', handle: 'book', product_type: '', tags: [], body_html: 'Hardcover 248 pages', variants: [{ title: 'Default Title', price: '20.00' }] };
const tubers = { title: 'Passionate Lover Mix, Dahlia Tubers', handle: 'dahlia', product_type: 'Flower Bulbs', tags: [], variants: [{ title: '2 Units', price: '22.95' }] };

test('crop detection prefers the specific crop', () => {
  assert.equal(detectCrop('Tomatillo, Purple'), 'tomatillo');
  assert.equal(detectCrop('Sweet Pea Currant Tomato'), 'tomato');
  assert.equal(detectCrop('Watermelon, Moon and Stars'), 'watermelon');
  assert.equal(detectCrop('Peppermint'), null);
  assert.equal(detectCrop('Bottle Rocket Pepper'), 'pepper');
  assert.equal(detectCrop('Sweet Pea Cupani'), 'sweet-pea');
});

test('seed counts come from explicit labels and text only', () => {
  assert.equal(seedsFromLabel('Packet - 50 Seeds'), 50);
  assert.equal(seedsFromLabel('10 Seed Packet'), 10);
  assert.equal(seedsFromLabel('Sampler Pack (Appx. 10 seeds)'), 10);
  assert.equal(seedsFromLabel('1/2 g about 150-250 seeds'), 150);
  assert.equal(seedsFromLabel('1,000 seeds SOLD OUT'), 1000);
  assert.equal(seedsFromLabel('50 Organic Seeds'), 50);
  assert.equal(seedsFromLabel('Large Pack'), null);
  assert.equal(seedsFromLabel('1/4 oz'), null);
  assert.deepEqual(seedsFromText('', ['seed-count_25']), { seeds: 25, source: 'tag' });
  assert.equal(seedsFromText('Packet: 40 seeds. Avg. 10,900 seeds/oz').seeds, 40);
  assert.equal(seedsFromText('(Approx. 10 seeds/pkt.)').seeds, 10);
  assert.equal(seedsFromText('Sow 3 seeds per cell; thin to 1. A packet has 30 seeds.').seeds, 30, 'sowing rates are not packet counts');
  assert.equal(seedsFromText('Packets hold 25 seeds and the bulk size 250 seeds.'), null, 'two different counts are ambiguous');
  assert.equal(seedsFromText('Plant 2 seeds per foot'), null);
});

test('days to maturity parse ranges, single values and tags', () => {
  assert.deepEqual(daysToMaturity('92 days. Cappuccino'), { min: 92, max: 92 });
  assert.deepEqual(daysToMaturity('75-80 Days Open Pollinated'), { min: 75, max: 80 });
  assert.deepEqual(daysToMaturity(['days-to-maturity_60-80']), { min: 60, max: 80 });
  assert.equal(daysToMaturity('Germination: 7-14 days'), null, 'germination is not maturity');
  // Review guard (#2093): germination intervals above 20 days were read as maturity, and a
  // short germination range hid the maturity figure that followed it.
  assert.equal(daysToMaturity('Germination: 21-28 days'), null);
  assert.deepEqual(daysToMaturity('Germination: 14-21 days. Days to maturity: 75 days.'), { min: 75, max: 75 });
  assert.deepEqual(daysToMaturity('10 days to germinate, matures in 90 days'), { min: 90, max: 90 });
  assert.deepEqual(daysToMaturity('Germinates in 21 to 30 days; 70 days'), { min: 70, max: 70 });
});

test('comparison prices come from sizes in stock, and sold-out sizes are kept and marked', () => {
  // Review guard (#2093): a sold-out cheap packet set the headline of an in-stock listing.
  const p = { title: 'Brandywine Tomato', handle: 'bw', product_type: 'Tomato', tags: [], body_html: '', variants: [
    { title: '20 seeds', price: '4.95', available: false },
    { title: '100 seeds', price: '14.95', available: true }] };
  const o = fromShopify(store('nichols'), p);
  assert.equal(o.available, true);
  assert.equal(o.price, 14.95, 'headline is the cheapest size a visitor can buy');
  assert.equal(o.perSeed, 0.1495);
  assert.equal(o.bestPerSeed, 0.1495, 'bulk figure ignores the sold-out size too');
  assert.deepEqual(o.sizes.map((z) => [z.label, z.available]), [['20 seeds', false], ['100 seeds', true]]);
  const gone = fromShopify(store('nichols'), { ...p, variants: p.variants.map((v) => ({ ...v, available: false })) });
  assert.equal(gone.available, false);
  assert.equal(gone.price, 4.95, 'an all-sold-out listing still shows its prices, marked sold out');
  const harvestSrc = fs.readFileSync(path.join(root, 'scripts/seed-finder/harvest.mjs'), 'utf8');
  assert.match(harvestSrc, /x\.available \? \[x\.label, x\.price, x\.seeds \?\? null\] : \[x\.label, x\.price, x\.seeds \?\? null, 0\]/, 'size stock status reaches the browser');
});

test('a packet count is never borrowed by a size sold by weight', () => {
  // Review guard (#2093): a lone 1 oz variant took the description's 50-seed packet count.
  const p = { title: 'Detroit Dark Red Beet', handle: 'beet', product_type: 'Beet', tags: [], body_html: 'Packet: 50 seeds.', variants: [{ title: '1 oz', price: '12.00', available: true }] };
  const o = fromShopify(store('nichols'), p);
  assert.equal(o.seeds, null);
  assert.equal(o.perSeed, null, 'no per-seed figure without a stated count for that size');
  assert.equal(inheritsPacketCount('1 oz', 1), false);
  assert.equal(inheritsPacketCount('Packet', 3), true);
  assert.equal(inheritsPacketCount('Packet', 1), true);
  assert.equal(inheritsPacketCount('Mini', 2), false);
  const single = fromShopify(store('nichols'), { ...p, variants: [{ title: 'Default Title', price: '3.00', available: true }] });
  assert.equal(single.seeds, 50, 'a lone packet still takes the stated count');
});

test('a slow response from an earlier search cannot replace the latest results', () => {
  // Review guard (#2093): tomato then pepper, with tomato answering last, showed tomato.
  const js = fs.readFileSync(path.join(root, 'public/assets/seed-finder.js'), 'utf8');
  assert.match(js, /var mine = \+\+generation;/);
  assert.equal((js.match(/if \(current\(\)\) show\(|if \(!current\(\)\) return;/g) || []).length, 4, 'all three async render paths and their error handler check the generation');
  assert.doesNotMatch(js, /\.catch\(fail\)/, 'error handlers also check the generation');
});

test('variety names line up across stores', () => {
  const names = [
    ['Tomato Seeds, Cherokee Purple', 'tomato'], ['Cherokee Purple, Tomato Seed', 'tomato'], ['Tomato Cherokee Purple - Organic Seeds', 'tomato'],
    ['Cherokee Purple Organic Tomato Seed', 'tomato'], ['Cherokee Purple Pole Tomato Seeds', 'tomato'], ['Tomato - Cherokee Purple (Indeterminate) seeds', 'tomato'], ['Slicing Tomato Seeds - Cherokee Purple', 'tomato'], ['Tomato Seeds - Slicing - Cherokee Purple', 'tomato'],
  ].map(([t, c]) => varietyKey(varietyName(t, c)));
  assert.deepEqual([...new Set(names)], ['cherokee purple']);
  assert.equal(varietyName('Kentucky Wonder Pole Bean', 'bean'), 'Kentucky Wonder Pole', 'pole and bush stay for beans');
  assert.equal(varietyName('Mimosa Tomato (Organic F1 Hybrid 60 Days)', 'tomato'), 'Mimosa');
});

test('Shopify products become offers, and non-seed products are dropped', () => {
  const bc = fromShopify(store('baker-creek'), bakerCreek);
  assert.equal(bc.key, 'cherokee purple');
  assert.equal(bc.price, 3.5);
  assert.equal(bc.seeds, null, 'Baker Creek feed has no count; harvest reads it from the page');
  assert.equal(bc.heirloom, true);
  assert.equal(bc.url, 'https://www.rareseeds.com/products/tomato-cherokee-purple');

  const tz = fromShopify(store('territorial'), territorial);
  assert.equal(tz.sizes.length, 2, 'transplant variants are not seed sizes');
  assert.equal(tz.price, 4.95);
  assert.equal(tz.seeds, 20);
  assert.equal(tz.perSeed, 0.2475);
  assert.equal(tz.hybrid, true);
  assert.equal(tz.organic, false, 'an empty organic flag tag is not organic');
  assert.deepEqual(tz.dtm, { min: 92, max: 92 });
  assert.equal(tz.sizes.find((s) => s.seeds === 100).available, false);

  const mi = fromShopify(store('migardener'), migardener);
  assert.equal(mi.seeds, 25);
  assert.deepEqual(mi.dtm, { min: 60, max: 80 });

  const pt = fromShopify(store('pinetree'), pinetree);
  assert.equal(pt.name, 'Mimosa');
  assert.equal(pt.seeds, 10);
  assert.equal(pt.organic, true);
  assert.equal(pt.hybrid, true);
  assert.deepEqual(pt.dtm, { min: 60, max: 60 });

  const ro = fromShopify(store('rohrer'), rohrer);
  assert.equal(ro.seeds, 10);
  assert.equal(ro.brand, 'High Mowing Seeds');
  assert.equal(ro.organic, true);

  assert.equal(fromShopify(store('annies-heirloom'), book), null);
  assert.equal(fromShopify(store('urban-farmer'), tubers), null);
});

test('WooCommerce and Johnny\'s pages become offers', () => {
  const woo = fromWoo(store('adaptive-seeds'), {
    name: 'Tomato, Montserrat (Organic)', permalink: 'https://www.adaptiveseeds.com/product/x/',
    prices: { price: '465', price_range: { min_amount: '465' }, currency_minor_unit: 2 },
    categories: [{ name: 'Tomatoes' }], tags: [{ name: 'Indeterminate Tomatoes' }],
    attributes: [{ name: 'Size', terms: [{ name: '1/4 oz' }, { name: 'Packet ≈ 30 seeds', default: true }] }],
    description: 'Solanum lycopersicum. Pink-red. 80-90 days.',
  });
  assert.equal(woo.name, 'Montserrat');
  assert.equal(woo.price, 4.65);
  assert.equal(woo.seeds, 30);
  assert.equal(woo.organic, true);
  assert.deepEqual(woo.dtm, { min: 80, max: 90 });

  const html = `<title>Cherokee Purple Organic Tomato Seed | Johnny's Selected Seeds</title>
    <script type="application/ld+json">{"@type":"Product","name":"Cherokee Purple","offers":{"url":"https://www.johnnyseeds.com/cherokee-purple-organic-tomato-seed-753G.11.html","price":"5.80","availability":"https://schema.org/InStock"}}</script>
    <ul><li>Packet: 40 seeds</li><li>Avg. 10,900 seeds/oz</li></ul>
    <h3 title="Days To Maturity">Days To Maturity</h3><p>Average number of days</p></dt><dd class="c-facts__definition"><h4>80</h4></dd>`;
  const j = fromJohnnys(store('johnnys'), html, 'https://www.johnnyseeds.com/x.html', 'tomato');
  assert.equal(j.key, 'cherokee purple');
  assert.equal(j.price, 5.8);
  assert.equal(j.seeds, 40);
  assert.equal(j.perSeed, 0.145);
  assert.equal(j.organic, true);
  assert.deepEqual(j.dtm, { min: 80, max: 80 });
  const graph = html.replace('{"@type":"Product"', '{"@graph":[{"@type":"Product"').replace('InStock"}}', 'InStock"}}]}').replace('<script type="application/ld+json">', '<script type="application/ld+json" id="pdp">');
  assert.equal(fromJohnnys(store('johnnys'), graph, 'https://www.johnnyseeds.com/x.html', 'tomato').price, 5.8, 'Product inside @graph with script attributes');
});

test('grouping puts the same variety from different stores together, cheapest per seed first', () => {
  const a = fromShopify(store('territorial'), { ...territorial, title: 'Cherokee Purple Tomato' });
  const b = fromShopify(store('migardener'), { ...migardener, title: 'Cherokee Purple Tomato' });
  const c = fromShopify(store('baker-creek'), bakerCreek);
  const out = group([a, b, c]);
  assert.equal(out.tomato.length, 1);
  const v = out.tomato[0];
  assert.equal(v.stores, 3);
  assert.deepEqual(v.offers.map((o) => o.store), ['migardener', 'territorial', 'baker-creek']);
});

test('the harvest workflow writes only to the isolated data branch', () => {
  const wf = fs.readFileSync(path.join(root, '.github/workflows/seed-finder-harvest.yml'), 'utf8');
  assert.match(wf, /seed-finder-data/);
  assert.doesNotMatch(wf, /git push[^\n]*\bmain\b/);
  assert.match(wf, /if: github\.ref == 'refs\/heads\/main'\n\s*uses: actions\/github-script/, 'only main publishes the data the live page reads');
  const js = fs.readFileSync(path.join(root, 'public/assets/seed-finder.js'), 'utf8');
  assert.match(js, /raw\.githubusercontent\.com\/izworskic\/chrisizworski-com\/seed-finder-data\//);
});

test('robots.txt decides what the harvest may fetch', async () => {
  const { parseRobots, robotsAllows } = await import('../scripts/seed-finder/robots.mjs');
  const { robotsGate } = await import('../scripts/seed-finder/harvest.mjs');
  // Shape of the rareseeds.com and johnnyseeds.com rules checked 2026-12-01.
  const shopify = parseRobots('User-agent: *\nAllow: /\nDisallow: /cart.js\nDisallow: /collections/*sort_by*\nDisallow: /recommendations/products\n');
  assert.equal(robotsAllows(shopify, '/products.json?limit=250&page=1'), true);
  assert.equal(robotsAllows(shopify, '/collections/tomatoes?sort_by=price'), false);
  const johnnys = parseRobots('User-Agent: *\nDisallow: *q=\nDisallow: /cart*\n');
  assert.equal(robotsAllows(johnnys, '/vegetables/tomatoes/?sz=500'), true);
  assert.equal(robotsAllows(johnnys, '/search?q=tomato'), false);
  // Longest rule wins, Allow wins a tie, $ anchors, a named group beats *, empty Disallow allows.
  const mixed = parseRobots('User-agent: *\nDisallow: /\nCrawl-delay: 3\n\nUser-agent: otherbot\nAllow: /\n');
  assert.equal(robotsAllows(mixed, '/products.json'), false);
  assert.equal(mixed.delaySeconds, 3);
  assert.equal(robotsAllows(parseRobots('User-agent: *\nDisallow: /p\nAllow: /p$\n'), '/p'), true);
  assert.equal(robotsAllows(parseRobots('User-agent: *\nDisallow:\n'), '/anything'), true);
  assert.equal(robotsAllows(parseRobots('User-agent: chrisizworski-seed-finder\nDisallow: /\nUser-agent: *\nAllow: /\n'), '/products.json'), false);
  // The gate: a disallowed feed throws before any fetch; a disallowed product page only drops enrichment.
  const log = [];
  const base = { id: 'x', base: 'https://x.test', platform: 'shopify', pageSeedCount: [/n/] };
  await assert.rejects(robotsGate(base, log, async () => ({ status: 200, body: 'User-agent: *\nDisallow: /products.json\n' })), /disallows \/products\.json/);
  const kept = await robotsGate(base, log, async () => ({ status: 200, body: 'User-agent: *\nDisallow: /products/\nAllow: /products.json\nCrawl-delay: 2\n' }));
  assert.equal(kept.pageSeedCount, null);
  assert.equal(kept.crawlDelayMs, 2000);
  assert.ok(await robotsGate(base, log, async () => ({ status: 404 })), 'no robots.txt allows the read');
  await assert.rejects(robotsGate(base, log, async () => ({ status: 503 })), /robots\.txt unavailable/);
});


test('shopping list preserves exact crop and variety, rejects malformed persisted entries and duplicate entries', async () => {
  const vm=await import('node:vm');
  const context=vm.createContext({URL});
  vm.runInContext(fs.readFileSync(path.join(root,'public/assets/seed-shopping.js'),'utf8'),context);
  const api=context.SeedShopping;
  const saved=api.clean([{crop:'tomato',name:'Purple',qty:2},{crop:'pepper',name:'Purple',qty:0},{crop:'tomato',name:'Purple',qty:3},{crop:'../evil',name:'bad'},{crop:'tomato',name:'bad snapshot',snapshot:{cents:500,href:'javascript:alert(1)',at:'2026-12-01'}}]);
  assert.equal(saved.length,3);
  assert.equal(saved[0].qty,2);
  assert.equal(saved[1].qty,1);
  assert.notEqual(api.id('tomato','Purple'),api.id('pepper','Purple'));
  assert.equal(saved[2].snapshot,null);
  assert.equal(api.read({getItem(){throw Error('blocked');}}).ok,false);
  assert.equal(api.write({setItem(){throw Error('quota');}},saved),false);
});

test('shopping totals use selected exact available pack, integer cents and only unread orders', async () => {
  const vm=await import('node:vm');
  const context=vm.createContext({URL,Map});
  vm.runInContext(fs.readFileSync(path.join(root,'public/assets/seed-shopping.js'),'utf8'),context);
  const api=context.SeedShopping, stores={a:{name:'Store A',ok:true},b:{name:'Store B',ok:true},failed:{name:'Failed',ok:false}};
  const choices=api.options({o:[
    {s:'a',u:'https://example.com/a',z:[['20 seeds',3.25,20],['100 seeds',1,100,0],['1 oz',5,null]]},
    {s:'b',u:'https://example.com/b',z:[['Packet',4,25]]},
    {s:'failed',u:'https://example.com/f',z:[['Packet',0.01,50]]},
    {s:'a',u:'javascript:alert(1)',z:[['Packet',0.01,10]]},
    {s:'a',u:'https://example.com/sold',a:0,z:[['Packet',1,10]]}
  ]},stores);
  assert.equal(choices.length,3);
  assert.equal(choices[0].cents,325);
  assert.equal(choices[2].count,null);
  const key=api.id('tomato','Purple'), map=new Map([[key,{state:'ready',options:choices}]]);
  const item={crop:'tomato',name:'Purple',qty:3,choice:choices[0].key,ordered:false};
  const totals=api.totals([item,{crop:'pepper',name:'Purple',qty:2}],map);
  assert.equal(totals.cents,975);
  assert.equal(totals.missing,1);
  assert.equal(totals.groups[0].packs,3);
  assert.equal(api.totals([{...item,ordered:true}],map).cents,0);
  assert.equal(api.totals([item],new Map([[key,{state:'stale',options:choices}]])).missing,1);
  assert.equal(api.totals([{...item,choice:'removed pack'}],map).missing,1);
});


test('saved changes preserve packet identity, and archived observations reject conflicting quality evidence', async () => {
  const vm=await import('node:vm');
  const context=vm.createContext({URL,Map});
  vm.runInContext(fs.readFileSync(path.join(root,'public/assets/seed-shopping.js'),'utf8'),context);
  const api=context.SeedShopping, stores={a:{ok:true,name:'Store A'}};
  const offer={s:'a',u:'https://example.com/purple',z:[['Packet',3.5,25]]};
  const choice=api.options({o:[offer]},stores)[0].key;
  const saved={choice,snapshot:{cents:350,at:'2026-12-01T00:00:00Z'}};
  const row=(price,count)=>({state:'ready',options:api.options({o:[{...offer,z:[['Packet',price,count]]}]},stores)});
  assert.equal(api.savedChange(saved,row(3,25)).kind,'price');
  assert.equal(api.savedChange(saved,row(3,12)).kind,'count');
  assert.equal(api.savedChange(saved,{state:'ready',options:[]}).kind,'unconfirmed');
  assert.equal(api.options({o:[offer]},stores,()=>true).length,0);
  const observedAt='2026-12-01T00:00:00Z',entry={observedAt};
  const idx={generatedAt:observedAt,stores:[{id:'a',ok:true}]};
  const crop={crop:'tomato',varieties:[{n:'Purple',o:[offer]}]};
  assert.equal(api.historicalObservation([idx,crop],entry,'tomato','Purple',choice).cents,350);
  assert.equal(api.historicalObservation([{...idx,priceHistorySchema:1},crop],entry,'tomato','Purple',choice),null);
  const quality={observedAt,heldStores:[],heldPackets:[],quarantinedStores:[]};
  const checked={...idx,priceHistorySchema:1,priceQuality:quality}, dated={...crop,generatedAt:observedAt};
  assert.equal(api.historicalObservation([checked,dated],entry,'tomato','Purple',choice).baseline,false);
  assert.equal(api.historicalObservation([{...checked,priceQuality:{...quality,heldStores:['a']}},dated],entry,'tomato','Purple',choice),null);
});

test('single-retailer comparison ranks complete comparable baskets with verified standard shipping only', async () => {
  const vm=await import('node:vm'), context=vm.createContext({URL,Map});
  vm.runInContext(fs.readFileSync(path.join(root,'public/assets/seed-shopping.js'),'utf8'),context);
  const api=context.SeedShopping, now=Date.parse('2026-12-04');
  const stores=Object.fromEntries(['baker-creek','burpee','johnnys','migardener','pinetree'].map(id=>[id,{ok:true,name:id}]));
  const offer=(s,p,n,extra={})=>({s,u:'https://example.com/'+s,z:[['Packet',p,n]],...extra});
  const opts=api.options({o:[
    offer('baker-creek',3.50,25),offer('burpee',4.95,50),offer('johnnys',5.80,25),
    offer('migardener',2.20,25),offer('pinetree',2.80,25),
    offer('pinetree',.20,1000,{z:[['1 oz',.20,1000],['Packet',.01,25,0]]}),
    offer('pinetree',.50,25,{o:1,u:'https://example.com/organic'})
  ]},stores,o=>o.u.endsWith('/organic'));
  const key=api.id('tomato','Cherokee Purple'), rows=new Map([[key,{state:'ready',options:opts}]]);
  const item={crop:'tomato',name:'Cherokee Purple',qty:1,choice:'',ordered:false};
  const get=(n,id)=>n.rows.find(r=>r.policy.id===id);
  const base=api.orderComparison([item],rows,stores,now);
  assert.equal(base.rows[0].policy.id,'baker-creek');
  assert.equal(get(base,'baker-creek').total,350);
  assert.equal(get(base,'burpee').total,890);
  assert.equal(get(base,'johnnys').total,1430);
  assert.equal(get(base,'migardener').total,null);
  assert.equal(get(base,'pinetree').total,775);
  assert.equal(get(base,'pinetree').lines[0].pack.cents,280,'held, sold-out and bulk offers excluded');
  const selected={...item,choice:opts.find(o=>o.store==='baker-creek').key};
  assert.equal(get(api.orderComparison([selected],rows,stores,now),'burpee').total,null,'larger amount is not silently substituted');
  assert.equal(get(api.orderComparison([{...selected,choice:'old'}],rows,stores,now),'baker-creek').total,null);
  assert.equal(get(api.orderComparison([{...item,qty:9}],rows,stores,now),'migardener').total,null);
  assert.equal(get(api.orderComparison([{...item,qty:10}],rows,stores,now),'migardener').total,2200);
  assert.equal(get(api.orderComparison([item],rows,{...stores,pinetree:{ok:false}},now),'pinetree').total,null);
  assert.equal(get(api.orderComparison([item],rows,stores,now+40*864e5),'baker-creek').total,null);
  assert.equal(api.orderComparison([{...item,ordered:true}],rows,stores,now).needed,0);
  assert.equal(get(api.orderComparison([item,{...item,crop:'garlic',name:'Garlic'}],rows,stores,now),'baker-creek').total,null);
});

test('single-retailer estimate verifies each published price boundary without rounding to dollars', async () => {
  const vm=await import('node:vm'), context=vm.createContext({URL,Map});
  vm.runInContext(fs.readFileSync(path.join(root,'public/assets/seed-shopping.js'),'utf8'),context);
  const api=context.SeedShopping, now=Date.parse('2026-12-04');
  const row=(store,cents)=>{
    const s={crop:'tomato',name:'A',qty:1}, stores={[store]:{ok:true}};
    const available=new Map([[api.id('tomato','A'),{state:'ready',options:[{store,cents,count:25,label:'Packet',key:'A'}]}]]);
    return api.orderComparison([s],available,stores,now).rows.find(r=>r.policy.id===store);
  };
  for(const [store, pairs] of Object.entries({
    'johnnys':[[3000,850],[3001,1250],[5001,1500],[10001,1900],[15001,2350],[20000,2350],[20001,0]],
    'pinetree':[[2999,495],[3000,795],[7000,1095],[10000,1395],[14999,1395],[15000,0]],
    'migardener':[[1998,null],[1999,0]]
  }))for(const [subtotal,shipping] of pairs)assert.equal(row(store,subtotal).shipping,shipping);
});
