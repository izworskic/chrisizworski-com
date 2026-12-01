#!/usr/bin/env node
// Weekly harvest for the seed variety finder (/seed-finder/).
//
//   node scripts/seed-finder/harvest.mjs --out ./seed-finder-out
//
// Reads each store's public product data, keeps single-variety seed packets of recognised
// crops, groups the same variety across stores, and writes:
//   index.json         stores, crops and a compact name list for search
//   crops/<crop>.json  every variety of that crop with each store's offer
// The workflow publishes that folder to the isolated seed-finder-data branch (never main).

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { STORES, PAGE_ENRICH_LIMIT } from './stores.mjs';
import { parseRobots, robotsAllows, pathsFor } from './robots.mjs';
import { fromShopify, fromWoo, fromJohnnys, finishOffer, inheritsPacketCount, CROP_LABEL } from './normalize.mjs';

const UA = 'chrisizworski.com seed finder (+https://chrisizworski.com/seed-finder/)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Wait at least the store's own robots.txt Crawl-delay (capped at 10 seconds) between requests.
const pause = (store, ms) => sleep(Math.max(ms, Math.min(store.crawlDelayMs || 0, 10000)));

async function get(url, { json = false, tries = 2 } = {}) {
  for (let i = 0; i < tries; i++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: json ? 'application/json' : 'text/html' }, signal: ctrl.signal });
      if (res.status === 429 || res.status >= 500) { await sleep(3000 * (i + 1)); continue; }
      if (!res.ok) return { status: res.status };
      return { status: res.status, body: json ? await res.json() : await res.text() };
    } catch (e) {
      if (i === tries - 1) return { status: null, error: e.message };
    } finally { clearTimeout(t); }
  }
  return { status: 429 };
}

async function readShopify(store, log) {
  const offers = [];
  for (let page = 1; page <= 40; page++) {
    const r = await get(`${store.base}/products.json?limit=250&page=${page}`, { json: true });
    if (!r.body) { log.push(`${store.id} page ${page}: ${r.status ?? r.error}`); if (page === 1) throw new Error(`feed ${r.status ?? r.error}`); break; }
    const products = r.body.products || [];
    for (const p of products) { const o = fromShopify(store, p); if (o) offers.push(o); }
    if (products.length < 250) break;
    await pause(store, 700);
  }
  if (store.pageSeedCount) {
    let fetched = 0;
    let found = 0;
    const statuses = {};
    let missLogged = false;
    for (const o of offers) {
      if (o.seeds || fetched >= PAGE_ENRICH_LIMIT) continue;
      fetched += 1;
      const r = await get(o.url);
      const raw = r.body || '';
      const text = raw.replace(/<[^>]+>/g, ' ').replace(/&middot;|&#183;|&#xb7;/gi, '\u00b7').replace(/&nbsp;|&#160;/gi, ' ').replace(/\s+/g, ' ');
      let m = null;
      for (const re of store.pageSeedCount) { m = text.match(re) || raw.match(re); if (m) break; }
      statuses[r.status] = (statuses[r.status] || 0) + 1;
      if (m) found += 1;
      else if (raw && !missLogged) {
        missLogged = true;
        const i = text.search(/\bSKU\b/i);
        log.push(`${store.id} seed count miss ${o.url}: ${i >= 0 ? text.slice(i, i + 140) : 'no SKU text'} | meta: ${(raw.match(/<meta[^>]+name="description"[^>]*>/i) || [''])[0].slice(0, 220)}`);
      }
      const dm = store.pageDays && !o.dtm ? raw.match(store.pageDays) : null;
      if (dm) o.dtm = { min: Number(dm[1]), max: Number(dm[1]) };
      const target = m ? o.sizes.find((z) => !z.seeds && inheritsPacketCount(z.label, o.sizes.length)) : null;
      if (target) {
        // The page states the packet's count; apply it to the packet size only, then re-derive
        // the headline so a sold-out packet does not set the comparison price.
        target.seeds = Number(m[1].replace(/,/g, ''));
        Object.assign(o, finishOffer(o));
      }
      await pause(store, 400);
    }
    log.push(`${store.id}: read ${fetched} product pages for seed counts, found ${found}; HTTP ${JSON.stringify(statuses)}`);
  }
  return offers;
}

async function readWoo(store, log) {
  const offers = [];
  for (let page = 1; page <= 30; page++) {
    const r = await get(`${store.base}/wp-json/wc/store/v1/products?per_page=100&page=${page}`, { json: true });
    if (!Array.isArray(r.body)) { if (page === 1) throw new Error(`store api ${r.status ?? r.error}`); break; }
    for (const p of r.body) { const o = fromWoo(store, p); if (o) offers.push(o); }
    if (r.body.length < 100) break;
    await pause(store, 700);
  }
  return offers;
}

async function readJohnnys(store, log) {
  const offers = [];
  for (const [crop, cat] of Object.entries(store.categories)) {
    const r = await get(`${store.base}${cat}?sz=500`);
    if (!r.body) { log.push(`johnnys ${crop} category: ${r.status ?? r.error}`); continue; }
    const links = [...new Set([...r.body.matchAll(/href="((?:https:\/\/www\.johnnyseeds\.com)?\/vegetables\/[^"#?]+?-\d+[A-Z]*(?:\.\d+)?\.html)"/g)]
      .map((m) => (m[1].startsWith('http') ? m[1] : store.base + m[1])))];
    log.push(`johnnys ${crop}: ${links.length} product pages`);
    let first = true;
    for (const url of links.slice(0, 300)) {
      const p = await get(url);
      if (p.body) {
        const o = fromJohnnys(store, p.body, url, crop);
        if (o) offers.push(o);
        else if (first) {
          first = false;
          log.push(`johnnys parse miss ${url}: title=${(p.body.match(/<title>([^<]*)/) || [])[1]} ldTags=${(p.body.match(/ld\+json/g) || []).length} prices=${(p.body.match(/class="value" content="[\d.]+"/g) || []).slice(0, 3)}`);
        }
      }
      await pause(store, 500);
    }
  }
  return offers;
}

// Read the store's robots.txt first. A disallowed feed is skipped, never fetched; a disallowed
// product page only turns off the page seed-count read. A missing file (404 or 410) allows all.
export async function robotsGate(store, log, fetchText = (url) => get(url)) {
  const r = await fetchText(`${store.base}/robots.txt`);
  if (!r.body && r.status !== 404 && r.status !== 410) throw new Error(`robots.txt unavailable (${r.status ?? r.error})`);
  const rules = parseRobots(r.body || '');
  const out = { ...store, crawlDelayMs: rules.delaySeconds * 1000 };
  for (const p of pathsFor(store)) {
    if (robotsAllows(rules, p)) continue;
    if (p.startsWith('/products/')) { out.pageSeedCount = null; log.push(`${store.id}: robots.txt disallows product pages; seed counts from pages skipped`); continue; }
    throw new Error(`robots.txt disallows ${p.split('?')[0]}`);
  }
  log.push(`${store.id}: robots.txt ${r.body ? 'read' : r.status}; crawl-delay ${rules.delaySeconds}s`);
  return out;
}

const READERS = { shopify: readShopify, woo: readWoo, johnnys: readJohnnys };

// One offer per store per variety: if a store lists a variety twice (organic and conventional,
// say), keep both only when they differ in organic status.
export function group(offers) {
  const crops = {};
  for (const o of offers) {
    const crop = (crops[o.crop] ||= {});
    const v = (crop[o.key] ||= { name: o.name, key: o.key, offers: [] });
    if (v.offers.some((x) => x.store === o.store && x.organic === o.organic && x.url === o.url)) continue;
    v.offers.push(o);
    if (o.name.length < v.name.length || (o.name.length === v.name.length && /[A-Z]/.test(o.name[0]))) v.name = o.name;
  }
  const out = {};
  for (const [crop, varieties] of Object.entries(crops)) {
    out[crop] = Object.values(varieties)
      .map((v) => ({ ...v, stores: new Set(v.offers.map((o) => o.store)).size, offers: v.offers.sort((a, b) => (a.perSeed ?? Infinity) - (b.perSeed ?? Infinity) || a.price - b.price) }))
      .sort((a, b) => b.stores - a.stores || a.name.localeCompare(b.name));
  }
  return out;
}

const slim = (o) => ({
  s: o.store, n: o.name, t: o.title, u: o.url, b: o.brand || undefined,
  p: o.price, sd: o.seeds ?? undefined, ps: o.perSeed ?? undefined, bp: o.bestPerSeed !== o.perSeed ? o.bestPerSeed ?? undefined : undefined,
  z: o.sizes.map((x) => (x.available ? [x.label, x.price, x.seeds ?? null] : [x.label, x.price, x.seeds ?? null, 0])),
  d: o.dtm ? [o.dtm.min, o.dtm.max] : undefined,
  o: o.organic ? 1 : undefined, h: o.hybrid ? 1 : undefined, e: o.heirloom ? 1 : undefined, op: o.openPollinated ? 1 : undefined,
  a: o.available ? undefined : 0,
});

export async function harvest(outDir) {
  const log = [];
  const all = [];
  const storeStatus = [];
  for (const store of STORES) {
    const started = Date.now();
    try {
      const allowed = await robotsGate(store, log);
      const offers = await READERS[store.platform](allowed, log);
      all.push(...offers);
      storeStatus.push({ id: store.id, name: store.name, state: store.state, site: store.base, offers: offers.length, ok: offers.length > 0, seconds: Math.round((Date.now() - started) / 1000) });
    } catch (e) {
      storeStatus.push({ id: store.id, name: store.name, state: store.state, site: store.base, offers: 0, ok: false, error: e.message });
    }
    console.error(`${store.id}: ${storeStatus.at(-1).offers} offers${storeStatus.at(-1).error ? ` (${storeStatus.at(-1).error})` : ''}`);
  }
  const grouped = group(all);
  fs.mkdirSync(path.join(outDir, 'crops'), { recursive: true });
  const crops = [];
  const names = [];
  for (const [crop, varieties] of Object.entries(grouped).sort()) {
    fs.writeFileSync(path.join(outDir, 'crops', `${crop}.json`), JSON.stringify({ crop, label: CROP_LABEL[crop], varieties: varieties.map((v) => ({ n: v.name, k: v.key, c: v.stores, o: v.offers.map(slim) })) }));
    crops.push({ crop, label: CROP_LABEL[crop], varieties: varieties.length, offers: varieties.reduce((s, v) => s + v.offers.length, 0) });
    for (const v of varieties) names.push([v.name, crop, v.stores]);
  }
  const index = { schema: 1, generatedAt: new Date().toISOString(), stores: storeStatus, crops: crops.sort((a, b) => b.offers - a.offers), names };
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index));
  fs.writeFileSync(path.join(outDir, 'harvest-log.txt'), log.join('\n') + '\n');
  return index;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : 'seed-finder-out';
  const index = await harvest(out);
  const ok = index.stores.filter((s) => s.ok).length;
  console.error(`Stores read: ${ok}/${index.stores.length}; crops ${index.crops.length}; varieties ${index.names.length}`);
  if (ok < Math.ceil(index.stores.length / 2)) process.exit(1);
}
