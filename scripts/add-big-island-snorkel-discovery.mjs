#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Lists Snorkel Today in the National Tools Hawaii collection. The card opens
// the Hawaii grid, before Haleakala, because the Kilauea guard keeps Kilauea
// last in the grid and right after Haleakala in the ItemList, and the ItemList
// must follow the visible card order. This order leaves the guard nothing to change.
const URL_PATH='/big-island-snorkel/';
const CANONICAL='https://chrisizworski.com'+URL_PATH;
const NAME='Snorkel Today: West Hawaii';
export const CARD='<article class="directory-card" data-search-card data-tool-id="big-island-snorkel" data-personas="trip conditions" data-tags="snorkel snorkeling big island hawaii hawaiʻi kona kohala west hawaii kahaluu kealakekua two step honaunau hapuna spencer beach ocean surf waves wind tide calm water turtles reef beginners kids" data-months="1,2,3,4,5,6,7,8,9,10,11,12"><div class="card-top"><span class="kind">Live snorkel decision</span><span class="season-label" hidden>Useful now</span></div><h3>Snorkel Today: West Hawaii</h3><p class="place">Kohala and Kona coasts · Big Island, Hawaiʻi</p><p class="description">See which of 12 West Hawaii snorkel spots is calm today and at what hour, with a five-day view, the nearest calm spot to where you are staying and published rules for every call.</p><p class="signals"><strong>Signals:</strong> PacIOOS wave model + NWS surf forecast, alerts and wind + NOAA tides</p><div class="card-actions"><a class="primary-action" href="/big-island-snorkel/">Which spot is calm today? &rarr;</a></div></article>';

export function addBigIslandSnorkelDiscovery(root=process.cwd()){
  const file=path.join(root,'public','synced-national-tools','index.html');
  let html=fs.readFileSync(file,'utf8');
  html=html.replace(/<article class="directory-card"[^>]*data-tool-id="big-island-snorkel"[\s\S]*?<\/article>\s*/g,'');
  const hawaiiRe=/(<section class="catalog-group region-cluster"[^>]*id="region-hawaii"[^>]*>[\s\S]*?<div class="catalog-grid">)([\s\S]*?)(<\/div><\/section>)/;
  const m=html.match(hawaiiRe);
  if(!m) throw new Error('Snorkel discovery: Hawaii regional section missing');
  let body=m[2];
  const first=body.indexOf('<article class="directory-card"');
  body=first>=0?body.slice(0,first)+CARD+'\n'+body.slice(first):body.trimEnd()+'\n'+CARD+'\n';
  html=html.replace(hawaiiRe,(_,open,_body,close)=>open+body+close);

  const ld=html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if(!ld) throw new Error('Snorkel discovery: directory schema missing');
  const schema=JSON.parse(ld[1]);
  const list=schema['@graph']?.find(x=>x?.['@id']==='https://chrisizworski.com/national-tools/#toollist');
  if(!Array.isArray(list?.itemListElement)) throw new Error('Snorkel discovery: national ItemList missing');
  list.itemListElement=list.itemListElement.filter(x=>x.url!==CANONICAL);
  const firstHref=body.match(/class="primary-action" href="([^"]+)"/g)?.[1]?.match(/href="([^"]+)"/)?.[1];
  const firstUrl=firstHref?new URL(firstHref,'https://chrisizworski.com/').href:'';
  const anchor=list.itemListElement.findIndex(x=>x.url===firstUrl);
  const at=anchor>=0?anchor:list.itemListElement.length;
  list.itemListElement.splice(at,0,{'@type':'ListItem',position:0,url:CANONICAL,name:NAME});
  list.itemListElement.forEach((x,i)=>x.position=i+1);
  list.numberOfItems=list.itemListElement.length;
  html=html.replace(ld[0],'<script type="application/ld+json">'+JSON.stringify(schema)+'</script>');

  const visible=(html.match(/data-search-card/g)||[]).length;
  if(visible!==list.numberOfItems) throw new Error(`Snorkel discovery: ${visible} cards but ${list.numberOfItems} list entries`);
  html=html.replace(/(<p class="finder-count" id="finder-count" aria-live="polite">)\d+ tools shown(<\/p>)/,`$1${visible} tools shown$2`);
  fs.writeFileSync(file,html,'utf8');
  return {cards:visible};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const r=addBigIslandSnorkelDiscovery(process.argv[2]||process.cwd());
  console.log(`Snorkel Today listed in the Hawaii collection; ${r.cards} tools shown.`);
}
