#!/usr/bin/env node
// One-off probe: what product data does each online seed store publish?
// Records feed availability and a few sample tomato products per store so the parsers in
// scripts/seed-finder/ are written against real fields, not guesses. Runs in GitHub Actions
// (seed-finder-probe workflow) and writes to the isolated seed-finder-data branch.

import fs from 'node:fs';

const UA = 'chrisizworski.com seed finder probe (+https://chrisizworski.com/)';
const SHOPIFY = {
  'baker-creek': 'https://www.rareseeds.com',
  'urban-farmer': 'https://www.ufseeds.com',
  territorial: 'https://territorialseed.com',
  migardener: 'https://migardener.com',
  burpee: 'https://www.burpee.com',
  'botanical-interests': 'https://www.botanicalinterests.com',
  'park-seed': 'https://parkseed.com',
  pinetree: 'https://www.superseeds.com',
  'annies-heirloom': 'https://anniesheirloomseeds.com',
  'select-seeds': 'https://www.selectseeds.com',
  rohrer: 'https://www.rohrerseeds.com',
  'seeds-n-such': 'https://www.seedsnsuch.com',
  nichols: 'https://nicholsgardennursery.com',
  siskiyou: 'https://www.siskiyouseeds.com',
  'high-mowing': 'https://www.highmowingseeds.com',
  'southern-exposure': 'https://www.southernexposure.com',
  'seed-savers': 'https://shop.seedsavers.org',
  'true-leaf': 'https://www.trueleafmarket.com',
  'seeds-now': 'https://seedsnow.com',
  'sow-true': 'https://sowtrueseed.com',
  'nature-and-nurture': 'https://natureandnurtureseeds.com',
};
const WOO = {
  'adaptive-seeds': 'https://www.adaptiveseeds.com',
  'strictly-medicinal': 'https://strictlymedicinalseeds.com',
  fedco: 'https://www.fedcoseeds.com',
  'hudson-valley': 'https://hudsonvalleyseed.com',
};
const PAGES = {
  'johnnys-category': 'https://www.johnnyseeds.com/vegetables/tomatoes/',
  'johnnys-product': 'https://www.johnnyseeds.com/vegetables/tomatoes/heirloom-tomatoes/cherokee-purple-organic-tomato-seed-753G.html',
  'fedco-item': 'https://fedcoseeds.com/seeds/cherokee-purple-organic-slicing-tomato-4059',
};

async function get(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    return { status: res.status, finalUrl: res.url, type: res.headers.get('content-type'), text };
  } catch (e) {
    return { status: null, error: e.cause?.code || e.message };
  } finally { clearTimeout(t); }
}

const trimProduct = (p) => ({
  title: p.title, handle: p.handle, product_type: p.product_type, vendor: p.vendor, tags: p.tags,
  options: p.options?.map((o) => ({ name: o.name, values: o.values })),
  variants: p.variants?.slice(0, 6).map((v) => ({ title: v.title, option1: v.option1, option2: v.option2, price: v.price, grams: v.grams, available: v.available, sku: v.sku })),
  body: String(p.body_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1800),
});

function snippets(text, re, max = 12, span = 160) {
  const out = [];
  for (const m of text.matchAll(re)) {
    out.push(text.slice(Math.max(0, m.index - span), m.index + span).replace(/\s+/g, ' '));
    if (out.length >= max) break;
  }
  return out;
}

const report = { probedAt: new Date().toISOString(), shopify: {}, woo: {}, pages: {} };

for (const [id, base] of Object.entries(SHOPIFY)) {
  const r = await get(`${base}/products.json?limit=250&page=1`);
  const entry = { status: r.status, error: r.error, finalUrl: r.finalUrl };
  try {
    const products = JSON.parse(r.text).products || [];
    entry.countPage1 = products.length;
    entry.productTypes = [...new Set(products.map((p) => p.product_type))].slice(0, 30);
    const tomatoes = products.filter((p) => /tomato/i.test(p.title));
    entry.samples = (tomatoes.length ? tomatoes : products).slice(0, 4).map(trimProduct);
    if (!tomatoes.length) {
      const q = await get(`${base}/search/suggest.json?q=tomato&resources[type]=product&resources[limit]=3`);
      entry.suggestStatus = q.status;
    }
  } catch { entry.notJson = (r.text || '').slice(0, 200); }
  report.shopify[id] = entry;
}

for (const [id, base] of Object.entries(WOO)) {
  const r = await get(`${base}/wp-json/wc/store/v1/products?search=tomato&per_page=4`);
  const entry = { status: r.status, error: r.error };
  try {
    const items = JSON.parse(r.text);
    entry.total = Array.isArray(items) ? items.length : null;
    entry.samples = (Array.isArray(items) ? items : []).slice(0, 4).map((p) => ({
      name: p.name, permalink: p.permalink, prices: p.prices, categories: p.categories?.map((c) => c.name),
      tags: p.tags?.map((t) => t.name), attributes: p.attributes, variations: p.variations?.slice(0, 5),
      short: String(p.short_description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 800),
      description: String(p.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1200),
    }));
  } catch { entry.notJson = (r.text || '').slice(0, 200); }
  report.woo[id] = entry;
}

for (const [id, url] of Object.entries(PAGES)) {
  const r = await get(url);
  const text = r.text || '';
  report.pages[id] = {
    status: r.status, error: r.error, length: text.length,
    ldjson: snippets(text, /application\/ld\+json/g, 4, 900),
    prices: snippets(text, /\$\d+\.\d\d/g, 10, 200),
    packets: snippets(text, /Packet:|seeds\/oz|Days To Maturity|data-price|Product-Variation/gi, 10, 220),
  };
}

const out = process.argv[2] || 'probe.json';
fs.writeFileSync(out, JSON.stringify(report, null, 1));
console.log(Object.entries(report.shopify).map(([k, v]) => `${k}:${v.status}/${v.countPage1 ?? '-'}`).join(' '));
