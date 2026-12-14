#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Lists the hub's Big Island tools in the National Tools Hawaii collection.
// They open the Hawaii grid, before Haleakala, because the Kilauea guard keeps Kilauea
// last in the grid and right after Haleakala in the ItemList, and the ItemList
// must follow the visible card order. This order leaves the guard nothing to change.
const ORIGIN='https://chrisizworski.com';
const card=(c)=>`<article class="directory-card" data-search-card data-tool-id="${c.id}" data-personas="${c.personas}" data-tags="${c.tags}" data-months="1,2,3,4,5,6,7,8,9,10,11,12"><div class="card-top"><span class="kind">${c.kind}</span><span class="season-label" hidden>Useful now</span></div><h3>${c.title}</h3><p class="place">${c.place}</p><p class="description">${c.description}</p><p class="signals"><strong>Signals:</strong> ${c.signals}</p><div class="card-actions"><a class="primary-action" href="${c.href}">${c.action} &rarr;</a></div></article>`;

// Hub-owned Big Island cards, in the order they open the Hawaii grid.
export const HAWAII_CARDS=[
  {id:'big-island-snorkel',href:'/big-island-snorkel/',name:'Snorkel Today: West Hawaii',title:'Snorkel Today: West Hawaii',personas:'trip conditions',kind:'Live snorkel decision',place:'Kohala and Kona coasts · Big Island, Hawaiʻi',description:'See which of 12 West Hawaii snorkel spots is calm today and at what hour, with a five-day view, the nearest calm spot to where you are staying and published rules for every call.',signals:'PacIOOS wave model + NWS surf forecast, alerts and wind + NOAA tides',action:'Which spot is calm today?',tags:'snorkel snorkeling big island hawaii hawaiʻi kona kohala west hawaii kahaluu kealakekua two step honaunau hapuna spencer beach ocean surf waves wind tide calm water turtles reef beginners kids'},
  {id:'big-island-beach-day',href:'/national-tools/big-island-beach-day/',name:'Big Island Beach Day',title:'Big Island Beach Day',personas:'trip conditions',kind:'Live beach decision',place:'Every coast · Big Island, Hawaiʻi',description:'Find which Big Island coast has calm water today, with one call per coast from the surf forecast, high surf alerts, the wave model and the wind.',signals:'NWS surf forecast and alerts + PacIOOS wave model + wind',action:'Which coast is calm today?',tags:'beach big island hawaii hawaiʻi kona kohala hilo puna kau coast surf waves wind swim calm water high surf advisory family'},
  {id:'kona-manta-ray-night',href:'/national-tools/kona-manta-ray-night/',name:'Kona Manta Ray Night Snorkel',title:'Kona Manta Ray Night Snorkel',personas:'trip conditions event',kind:'Night snorkel decision',place:'Kona coast · Big Island, Hawaiʻi',description:'Check whether the sea is calm enough for a Kona manta ray night snorkel, with swell, wind, rain and alerts at both manta sites and the calmest of the next four nights.',signals:'NWS surf forecast, wind, rain and alerts + wave model',action:'Is tonight calm enough?',tags:'manta ray night snorkel dive kona big island hawaii hawaiʻi keauhou manta heaven garden eel cove boat tour swell wind rain calm'},
  {id:'mauna-kea-tonight',href:'/national-tools/mauna-kea-tonight/',name:'Mauna Kea Stargazing Tonight',title:'Mauna Kea Stargazing Tonight',personas:'trip conditions event',kind:'Stargazing decision',place:'Maunakea · Big Island, Hawaiʻi',description:'Get one go or no-go call for a Mauna Kea evening: whether the summit road is open, whether the summit and Visitor Station will be clear, and how bright the moon is.',signals:'Summit road status + summit weather + cloud forecast + moon',action:'Is tonight worth the drive?',tags:'mauna kea maunakea stargazing stars night sky telescope summit visitor station road open clouds moon astronomy big island hawaii hawaiʻi'},
  {id:'kilauea-episode-watch',href:'/national-tools/kilauea-episode-watch/',name:'Kīlauea Next Episode Watch',title:'Kīlauea Next Episode Watch',personas:'trip conditions event eruption',kind:'Eruption timing',place:'Hawaiʻi Volcanoes National Park · Hawaiʻi',description:'See whether Kīlauea is erupting and when the next lava fountaining episode is forecast, with the USGS window, summit weather by the hour and how often episodes have started.',signals:'USGS Hawaiian Volcano Observatory forecast window + summit weather',action:'When is the next episode?',tags:'kilauea kīlauea eruption episode fountaining lava forecast window usgs hvo halemaumau summit weather big island hawaii hawaiʻi'},
];
export const CARD=card(HAWAII_CARDS[0]);

export function addBigIslandSnorkelDiscovery(root=process.cwd()){
  const file=path.join(root,'public','synced-national-tools','index.html');
  let html=fs.readFileSync(file,'utf8');
  const ids=new Set(HAWAII_CARDS.map(c=>c.id));
  const urls=new Set(HAWAII_CARDS.map(c=>ORIGIN+c.href));
  for(const id of ids) html=html.replace(new RegExp(`<article class="directory-card"[^>]*data-tool-id="${id}"[\\s\\S]*?<\\/article>\\s*`,'g'),'');
  const hawaiiRe=/(<section class="catalog-group region-cluster"[^>]*id="region-hawaii"[^>]*>[\s\S]*?<div class="catalog-grid">)([\s\S]*?)(<\/div><\/section>)/;
  const m=html.match(hawaiiRe);
  if(!m) throw new Error('Hawaii discovery: Hawaii regional section missing');
  let body=m[2];
  const block=HAWAII_CARDS.map(card).join('\n')+'\n';
  const first=body.indexOf('<article class="directory-card"');
  const nextHref=first>=0?body.slice(first).match(/class="primary-action" href="([^"]+)"/)?.[1]:null;
  body=first>=0?body.slice(0,first)+block+body.slice(first):body.trimEnd()+'\n'+block;
  html=html.replace(hawaiiRe,(_,open,_body,close)=>open+body+close);

  const ld=html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if(!ld) throw new Error('Hawaii discovery: directory schema missing');
  const schema=JSON.parse(ld[1]);
  const list=schema['@graph']?.find(x=>x?.['@id']==='https://chrisizworski.com/national-tools/#toollist');
  if(!Array.isArray(list?.itemListElement)) throw new Error('Hawaii discovery: national ItemList missing');
  list.itemListElement=list.itemListElement.filter(x=>!urls.has(x.url));
  const nextUrl=nextHref?new URL(nextHref,ORIGIN+'/').href:'';
  const anchor=list.itemListElement.findIndex(x=>x.url===nextUrl);
  const at=anchor>=0?anchor:list.itemListElement.length;
  list.itemListElement.splice(at,0,...HAWAII_CARDS.map(c=>({'@type':'ListItem',position:0,url:ORIGIN+c.href,name:c.name})));
  list.itemListElement.forEach((x,i)=>x.position=i+1);
  list.numberOfItems=list.itemListElement.length;
  html=html.replace(ld[0],'<script type="application/ld+json">'+JSON.stringify(schema)+'</script>');

  const visible=(html.match(/data-search-card/g)||[]).length;
  if(visible!==list.numberOfItems) throw new Error(`Hawaii discovery: ${visible} cards but ${list.numberOfItems} list entries`);
  html=html.replace(/(<p class="finder-count" id="finder-count" aria-live="polite">)\d+ tools shown(<\/p>)/,`$1${visible} tools shown$2`);
  fs.writeFileSync(file,html,'utf8');
  return {cards:visible};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const r=addBigIslandSnorkelDiscovery(process.argv[2]||process.cwd());
  console.log(`Big Island tools listed in the Hawaii collection; ${r.cards} tools shown.`);
}
