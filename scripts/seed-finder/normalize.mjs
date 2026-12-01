// Turns one store's product record into comparable seed offers. Pure functions, no network,
// so every rule here is covered by tests/seed-finder.test.js with fixtures copied from real
// store feeds (see scripts/seed-finder/probe-stores.mjs).
//
// An offer is one store's listing of one variety. It is only kept when it is clearly a seed
// packet of a recognised crop; bundles, books, plants, bulbs and supplies are dropped.

// Order matters: the first crop whose pattern matches wins.
export const CROPS = [
  ['tomatillo', 'Tomatillo', /\btomatillos?\b/i],
  ['ground-cherry', 'Ground cherry', /\bground ?cherr(y|ies)\b/i],
  ['tomato', 'Tomato', /\btomato(es)?\b/i],
  ['sweet-pea', 'Sweet pea (flower)', /\bsweet ?peas?\b(?! *(corn|pepper))/i],
  ['pepper', 'Pepper', /\b(peppers?|chil(e|i|ies)|jalape[nñ]o|habanero|paprika)\b(?!mint)/i],
  ['eggplant', 'Eggplant', /\beggplants?\b|\baubergine/i],
  ['watermelon', 'Watermelon', /\bwatermelons?\b/i],
  ['melon', 'Melon', /\b(cantaloupes?|muskmelons?|honeydew|melons?)\b/i],
  ['cucumber', 'Cucumber', /\bcucumbers?\b|\bgherkins?\b/i],
  ['pumpkin', 'Pumpkin', /\bpumpkins?\b/i],
  ['squash', 'Squash', /\b(squash|zucchini|courgettes?)\b/i],
  ['gourd', 'Gourd', /\b(gourds?|luffa|loofah)\b/i],
  ['bean', 'Bean', /\b(beans?|edamame|cowpeas?|southern peas?)\b/i],
  ['pea', 'Pea', /\bpeas?\b/i],
  ['corn', 'Corn', /\b(corn|popcorn|maize)\b/i],
  ['okra', 'Okra', /\bokra\b/i],
  ['lettuce', 'Lettuce', /\blettuces?\b/i],
  ['spinach', 'Spinach', /\bspinach\b/i],
  ['kale', 'Kale', /\bkale\b/i],
  ['chard', 'Chard', /\bchard\b/i],
  ['collards', 'Collards', /\bcollards?\b/i],
  ['brussels-sprouts', 'Brussels sprouts', /\bbrussels? sprouts?\b/i],
  ['cauliflower', 'Cauliflower', /\bcauliflowers?\b/i],
  ['broccoli', 'Broccoli', /\bbroccol(i|ini)\b/i],
  ['kohlrabi', 'Kohlrabi', /\bkohlrabi\b/i],
  ['cabbage', 'Cabbage', /\bcabbages?\b|\bbok choy\b|\bpak choi\b/i],
  ['arugula', 'Arugula', /\barugula\b|\brocket\b/i],
  ['mustard', 'Mustard greens', /\bmustard\b/i],
  ['carrot', 'Carrot', /\bcarrots?\b/i],
  ['beet', 'Beet', /\bbeets?\b|\bbeetroot\b/i],
  ['radish', 'Radish', /\bradish(es)?\b|\bdaikon\b/i],
  ['turnip', 'Turnip', /\bturnips?\b/i],
  ['rutabaga', 'Rutabaga', /\brutabagas?\b/i],
  ['parsnip', 'Parsnip', /\bparsnips?\b/i],
  ['onion', 'Onion', /\bonions?\b|\bscallions?\b|\bbunching onion/i],
  ['leek', 'Leek', /\bleeks?\b/i],
  ['celery', 'Celery', /\bceler(y|iac)\b/i],
  ['fennel', 'Fennel', /\bfennel\b/i],
  ['artichoke', 'Artichoke', /\bartichokes?\b/i],
  ['basil', 'Basil', /\bbasil\b/i],
  ['cilantro', 'Cilantro', /\bcilantro\b|\bcoriander\b/i],
  ['dill', 'Dill', /\bdill\b/i],
  ['parsley', 'Parsley', /\bparsley\b/i],
  ['chives', 'Chives', /\bchives?\b/i],
  ['oregano', 'Oregano', /\boregano\b|\bmarjoram\b/i],
  ['thyme', 'Thyme', /\bthyme\b/i],
  ['sage', 'Sage', /\bsage\b/i],
  ['lavender', 'Lavender', /\blavenders?\b/i],
  ['zinnia', 'Zinnia', /\bzinnias?\b/i],
  ['sunflower', 'Sunflower', /\bsunflowers?\b/i],
  ['marigold', 'Marigold', /\bmarigolds?\b/i],
  ['cosmos', 'Cosmos', /\bcosmos\b/i],
  ['nasturtium', 'Nasturtium', /\bnasturtiums?\b/i],
  ['calendula', 'Calendula', /\bcalendula\b/i],
  ['snapdragon', 'Snapdragon', /\bsnapdragons?\b/i],
  ['poppy', 'Poppy', /\bpopp(y|ies)\b/i],
  ['celosia', 'Celosia', /\bcelosias?\b/i],
  ['amaranth', 'Amaranth', /\bamaranths?\b/i],
];
export const CROP_LABEL = Object.fromEntries(CROPS.map(([k, label]) => [k, label]));

// Products that are not a single seed variety.
const NOT_SEED = /\b(books?|supplies|supply|tools?|kits?|gift|apparel|t-?shirts?|hats?|planters?|trays?|soil|fertili[sz]ers?|bundles?|collections?|variety packs?|seed banks?|seed club|samplers? (box|set)|transplants?|live plants?|plants? only|bulbs?|tubers?|slips?|crowns?|sets|seed potato|seed garlic|starts|plugs|digital download|e-?book|clips?|stakes?|cages?|labels?)\b/i;
// Variant labels that are not a seed packet.
const NOT_SEED_VARIANT = /\b(transplants?|plants?|ships (first|last) half|starts?|plugs?)\b/i;

const clean = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const num = (s) => Number(String(s).replace(/,/g, ''));

export function detectCrop(...texts) {
  for (const text of texts) {
    if (!text) continue;
    for (const [key, , re] of CROPS) if (re.test(text)) return key;
  }
  return null;
}

// "Packet - 50 Seeds", "10 Seed Packet", "Sampler Pack (Appx. 10 seeds)", "1/2 g ≈ 150-250 seeds",
// "1,000 seeds SOLD OUT". Ranges take the low end so a price per seed is never understated.
export function seedsFromLabel(label) {
  const m = clean(label).match(/([\d,]+)(?:\s*[-–]\s*[\d,]+)?\s*(?:(?:organic|heirloom|pelleted|raw)\s+)?(?:seeds?|ct\b|count\b)/i);
  if (!m) return null;
  const n = num(m[1]);
  return n > 0 && n < 1e7 ? n : null;
}

// Explicit seed counts in descriptions and tags. Generic "N seeds" is only trusted when it is
// the only count in the text, so a germination note or a "100 seeds per foot" rate does not leak in.
export function seedsFromText(body, tags = []) {
  for (const t of tags) {
    const m = String(t).match(/^seed-count_(\d+)$/i);
    if (m) return { seeds: Number(m[1]), source: 'tag' };
  }
  const text = clean(body);
  const explicit = [
    /packet:\s*([\d,]+)\s*seeds/i,
    /min\.? seed count:\s*([\d,]+)/i,
    /approx\.?\s*([\d,]+)\s*seeds\s*\/\s*(?:pkt|packet)/i,
    /([\d,]+)\s*seeds\s*(?:per|\/)\s*(?:pkt|packet)/i,
    /(?:pkt|packet)\s*\(\s*(?:approx\.?\s*)?([\d,]+)\s*seeds\s*\)/i,
  ];
  for (const re of explicit) {
    const m = text.match(re);
    if (m) return { seeds: num(m[1]), source: 'description' };
  }
  const loose = [...text.matchAll(/(?<![\d.\/])([\d,]{1,6})\s+seeds?\b(?!\s*(?:per|\/)\s*(?:foot|ft|oz|ounce|gram|g\b|lb|row|cell|hole|pot))/gi)].map((m) => num(m[1]));
  const distinct = [...new Set(loose)].filter((n) => n > 0 && n < 100000);
  if (distinct.length === 1) return { seeds: distinct[0], source: 'description' };
  return null;
}

// Germination and emergence intervals ("Germination: 7-14 days", "sprouts in 10 days")
// are not maturity. Remove them before looking for a maturity figure.
const GERMINATION = /(?:(?:days?\s+to\s+)?(?:germinat\w*|emergence|emerge[sd]?|sprout\w*)\s*(?:(?!matur|harvest|ready)[^.;|\d]){0,30}\d{1,3}(?:\s*(?:-|–|to)\s*\d{1,3})?\s*days?|\d{1,3}(?:\s*(?:-|–|to)\s*\d{1,3})?\s*days?\s+(?:to\s+)?(?:germinat\w*|emerge\w*|sprout\w*))/gi;
const MATURITY_CONTEXT = /(?:days?\s+to\s+(?:maturity|harvest)|maturity|matures?\s+in|harvest\s+in|ready\s+in)\s*(?:is|of|:|in|approx\.?|about)?\s*(\d{2,3})(?:\s*(?:-|–|to)\s*(\d{2,3}))?/i;

function dayRange(m) {
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  return lo >= 20 && hi <= 220 && hi >= lo ? { min: lo, max: hi } : null;
}

export function daysToMaturity(...texts) {
  for (const raw of texts) {
    const text = clean(Array.isArray(raw) ? raw.join(' ; ') : raw);
    if (!text) continue;
    const tag = dayRange(text.match(/days-to-maturity_(\d{2,3})(?:-(\d{2,3}))?/i));
    if (tag) return tag;
    const labelled = dayRange(text.match(MATURITY_CONTEXT));
    if (labelled) return labelled;
    const body = text.replace(GERMINATION, ' ');
    // No maturity label: take the first plausible "N days" or "N-M days", checking every match.
    for (const m of body.matchAll(/(\d{2,3})(?:\s*(?:-|–|to)\s*(\d{2,3}))?\s*days/gi)) {
      const r = dayRange(m);
      if (r) return r;
    }
  }
  return null;
}

const STOP = /\b(seeds?|organic|certified|heirloom|f1|hybrid|open[- ]pollinated|non[- ]?gmo|new|packet|pkt|treated|untreated|pelleted)\b/gi;

export function varietyName(title, crop) {
  let s = clean(title).replace(/[™®©]/g, '');
  s = s.replace(/\(([^)]*)\)/g, ' ');
  const cropRe = CROPS.find(([k]) => k === crop)?.[2];
  if (cropRe) s = s.replace(new RegExp(cropRe.source, 'gi'), ' ');
  s = s.replace(STOP, ' ');
  if (crop !== 'bean' && crop !== 'pea') s = s.replace(/\b(pole|bush|indeterminate|determinate)\b/gi, ' ');
  s = s.replace(/^[\s,:\-–]*(slicing|slicer|saladette)\b(?=[\s,:\-–]+\S)/i, ' ');
  s = s.replace(/^[\s,:\-–]+|[\s,:\-–]+$/g, '').replace(/\s*[,:\-–]\s*/g, ' ').replace(/['"‘’“”]/g, '').replace(/\s+/g, ' ').trim();
  return s;
}

export function varietyKey(name) {
  return name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function flags(title, tags, body, store) {
  const tagText = tags.map(String).join(' | ');
  const head = `${title} | ${tagText} | ${clean(body).slice(0, 400)}`;
  const organic = /\borganic\b/i.test(title) || tags.some((t) => /^(organic|certified organic|organic seeds|organic_yes|organic veg|organic-vegetables)$/i.test(String(t).trim()));
  const hybrid = /\bF1\b|\bhybrid\b|pollination code:f1/i.test(head);
  const heirloom = !hybrid && (/\bheirloom\b/i.test(head) || store?.allHeirloom === true);
  const openPollinated = !hybrid && (heirloom || /open[- ]pollinated|\bOP\b/i.test(head));
  return { organic, hybrid, heirloom, openPollinated };
}

// Headline price and per-seed come from sizes a visitor can buy now. A sold-out size stays in
// the size list, marked, but never sets the comparison figure while another size is in stock.
export function finishOffer(base) {
  const sizes = base.sizes.filter((s) => s.price > 0).sort((a, b) => a.price - b.price);
  if (!sizes.length) return null;
  for (const s of sizes) s.perSeed = s.seeds ? Math.round((s.price / s.seeds) * 10000) / 10000 : null;
  const buyable = sizes.filter((s) => s.available);
  const pool = buyable.length ? buyable : sizes;
  const headline = pool[0];
  const perSeeds = pool.filter((s) => s.perSeed != null).map((s) => s.perSeed);
  return {
    ...base,
    sizes,
    price: headline.price,
    seeds: headline.seeds,
    perSeed: headline.perSeed,
    bestPerSeed: perSeeds.length ? Math.min(...perSeeds) : null,
    available: buyable.length > 0,
  };
}

const WEIGHT = /\b(?:oz|ounces?|grams?|gm|g|lbs?|pounds?|kg|kilos?|tsp|tbsp|cups?)\b/i;
const PACKET = /^(?:organic,\s*)?(?:packet|pkt|default|seed packet)\b/i;

// A description's packet count belongs only to the packet. A size sold by weight, or one of
// several unlabelled sizes, keeps an unknown count rather than borrowing the packet's.
export function inheritsPacketCount(label, variantCount) {
  if (PACKET.test(label)) return true;
  return variantCount === 1 && !WEIGHT.test(label);
}

export function fromShopify(store, p) {
  const title = clean(p.title);
  const tags = Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
  const type = clean(p.product_type);
  const gate = `${title} | ${type}`;
  if (NOT_SEED.test(gate) && !/\bseeds?\b/i.test(type)) return null;
  if (/\b(books?|kits?|bundles?|collections?|variety packs?|transplants?|live plants?|bulbs?|tubers?|recipes?|cookbook|guide|how to|secrets?|gardening|assortment|companion planting)\b/i.test(gate)) return null;
  if (/\b(hardcover|paperback|isbn)\b/i.test(clean(p.body_html).slice(0, 400))) return null;
  const crop = detectCrop(title, type, tags.join(' '));
  if (!crop) return null;
  const name = varietyName(title, crop);
  if (!name || name.length < 2) return null;
  const body = p.body_html || '';
  const fallback = seedsFromText(body, tags);
  const variants = (p.variants || []).filter((v) => !NOT_SEED_VARIANT.test(`${v.title} ${v.option1 || ''}`));
  const sizes = variants.map((v) => {
    const label = clean(v.title === 'Default Title' ? 'Packet' : v.title.replace(/^SEED\s*\/\s*/i, '').replace(/^ORGANIC SEED\s*\/\s*/i, 'Organic, '));
    let seeds = seedsFromLabel(label);
    if (!seeds && inheritsPacketCount(label, variants.length)) seeds = fallback?.seeds ?? null;
    return { label: label.replace(/\s*SOLD OUT\s*/i, '').trim() || 'Packet', price: Number(v.price), seeds, available: v.available !== false && !/sold out/i.test(v.title) };
  });
  const flagSet = flags(title, tags, body, store);
  if (sizes.length && sizes.every((z) => /^Organic,/.test(z.label))) flagSet.organic = true;
  return finishOffer({
    store: store.id,
    crop,
    name,
    key: varietyKey(name),
    title,
    brand: store.resells && p.vendor ? clean(p.vendor).replace(/\b(\w)(\w*)/g, (m, a, b) => a + b.toLowerCase()) : null,
    url: `${store.base}/products/${p.handle}`,
    dtm: daysToMaturity(title, tags.filter((t) => /day/i.test(t)), clean(body).slice(0, 600)),
    ...flagSet,
    sizes,
  });
}

export function fromWoo(store, p) {
  const title = clean(p.name);
  const cats = (p.categories || []).map((c) => clean(c.name));
  if (/\b(books?|kits?|collections?|supplies|gift)\b/i.test(`${title} ${cats.join(' ')}`)) return null;
  const crop = detectCrop(title, cats.join(' '));
  if (!crop) return null;
  const name = varietyName(title.replace(/^[^,]+,\s*/, ''), crop) || varietyName(title, crop);
  const sizeAttr = (p.attributes || []).find((a) => /size/i.test(a.name));
  const terms = sizeAttr?.terms || [];
  const smallest = terms.find((t) => t.default) || terms.find((t) => /packet/i.test(t.name)) || terms[0];
  const price = Number(p.prices?.price_range?.min_amount ?? p.prices?.price) / 10 ** Number(p.prices?.currency_minor_unit ?? 2);
  const body = `${p.short_description || ''} ${p.description || ''}`;
  const label = clean(smallest?.name || 'Packet').replace(/≈/g, 'about');
  return finishOffer({
    store: store.id,
    crop,
    name,
    key: varietyKey(name),
    title,
    url: p.permalink,
    dtm: daysToMaturity(clean(body).slice(0, 600)),
    ...flags(title, (p.tags || []).map((t) => clean(t.name)), body, store),
    sizes: [{ label, price, seeds: seedsFromLabel(label), available: p.is_in_stock !== false }],
  });
}

// Johnny's product pages (Salesforce Commerce Cloud). The Product JSON-LD carries the variety
// name and the default packet price; the spec list carries "Packet: N seeds".
export function fromJohnnys(store, html, url, cropHint) {
  const nodes = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => { try { return JSON.parse(m[1].trim()); } catch { return null; } })
    .flatMap((x) => (Array.isArray(x) ? x : x && x['@graph'] ? x['@graph'] : [x]));
  let ld = nodes.find((x) => x && (x['@type'] === 'Product' || (Array.isArray(x['@type']) && x['@type'].includes('Product'))));
  if (!ld) {
    // Fallback: Open Graph title and the first displayed sale price.
    const og = (html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || [])[1];
    const price = (html.match(/class="value"\s+content="(\d+\.\d{2})"/) || [])[1];
    if (og && price) ld = { name: clean(og).split('|')[0], offers: { price, url } };
  }
  if (!ld) return null;
  const pageTitle = clean((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  const title = clean(pageTitle.split('|')[0]) || clean(ld.name);
  const crop = cropHint || detectCrop(title, url);
  if (!crop) return null;
  const name = varietyName(clean(ld.name), crop);
  const offer = Array.isArray(ld.offers) ? ld.offers[0] : ld.offers;
  const price = Number(offer?.price);
  const text = clean(html);
  const packet = text.match(/Packet:\s*([\d,]+)\s*seeds/i);
  const dtmBlock = html.match(/Days To Maturity<\/h3>[\s\S]{0,2500}?<dd[^>]*>\s*<h4>([^<]+)<\/h4>/i);
  return finishOffer({
    store: store.id,
    crop,
    name,
    key: varietyKey(name),
    title,
    url: offer?.url || url,
    dtm: daysToMaturity(dtmBlock ? `${dtmBlock[1]} days` : ''),
    ...flags(title, [], '', store),
    // Johnny's marks organic seed in the product name and URL ("-organic-").
    organic: /organic/i.test(`${ld.name} ${offer?.url || url}`),
    sizes: [{ label: packet ? `Packet, ${packet[1]} seeds` : 'Packet', price, seeds: packet ? num(packet[1]) : null, available: !/OutOfStock/i.test(String(offer?.availability || '')) }],
  });
}
