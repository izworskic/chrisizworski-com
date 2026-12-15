// Reuse the published destinations. Names, coordinates and deep links belong to
// the original tools. XC town and source metadata is from izworskic/xcski
// 7751212 (TRAILS, statewide-expansion.json and grooming-sources.json), link only.
import fs from 'node:fs';
import {REGIONS} from '../lib/snowmobile/regions.mjs';
import ski from '../public/assets/snow-ski-places.js';
import hills from '../lib/michigan-ski/resorts.js';
import reports from '../lib/michigan-ski/official-reports.js';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const towns=JSON.parse(read('public/assets/michigan-places.json')).places.filter(t=>t[3]==='p');
const xc=JSON.parse(read('scripts/winter-trip-xc.json'));
const waters=JSON.parse(read('scripts/ice/regions.json'));
const hubs=['Bay City','Houghton Lake','St. Clair Shores','Escanaba','Traverse City','Indian River'];
const clean=s=>s.replace(/<[^>]*>/g,'').replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('&rsquo;','’').trim();
function nearest(lat,lon) {
  const distance=t=>(t[1]-lat)**2+0.5*(t[2]-lon)**2;
  return towns.reduce((a,b)=>distance(a)<distance(b)?a:b)[0];
}
export function buildCatalog(){
  const items=[];
  function add(mode,id,name,lat,lon,town,url,other={}){
    const local=towns.some(t=>t[0]===town)?town:nearest(lat,lon);
    items.push({mode,id:mode+'-'+id,name,lat,lon,town:town||local,near:local,url,...other});
  }
  for(const [id,name,lat,lon] of ski.nordic){
    const [town,style,source,grooming]=xc[id];
    add('xc',id,name,lat,lon,town,'https://xcski.chrisizworski.com/trails/'+id+'/',{style,source,grooming});
  }
  for(const [id,name,lat,lon] of ski.downhill){
    const r=hills.RESORTS.find(h=>h.slug===id);
    add('downhill',id,name,lat,lon,r.location,'/michigan-ski-hills/'+id+'/',{source:reports.SOURCES[id]?.url||r.snow});
  }
  for(const r of REGIONS)add('sled',r.key,r.label,r.hubLat,r.hubLon,r.hubTown,'/snowmobile/regions/'+r.key+'.html');
  for(const [i,w] of waters.entries()){
    const [town,lat,lon]=towns.find(t=>t[0]===hubs[i]);
    add('fish',w.slug,w.name,lat,lon,town,'/michigan-ice/regions/'+w.slug+'.html',{inland:!w.lake});
  }
  for(const [slug,name,base] of [['tawas-bay','Tawas Bay','East Tawas'],['thunder-bay','Thunder Bay · Alpena','Alpena']]){
    const [town,lat,lon]=towns.find(t=>t[0]===base);
    add('fish',slug,name,lat,lon,town,'/michigan-ice/?ice-region='+slug,{inland:false});
  }
  for(const [mode,page] of Object.entries({snowshoe:'winter-trails',hike:'winter-trails',weekend:'winter-weekends',outing:'winter-activities',first:'first-snow-adventures',christmas:'white-christmas-escapes'})){
    const url='/michigan-'+page+'/';
    for(const [,attrs,heading] of read('public'+url+'index.html').matchAll(/<article ([^>]*id="stop-\d+"[^>]*)>[\s\S]*?<h3[^>]*>(.*?)<\/h3>/g)){
      const attr=k=>attrs.match(new RegExp('(?:^| )'+k+'="([^"]+)"'))?.[1];
      const id=attr('id'),lat=Number(attr('data-lat')),lon=Number(attr('data-lng'));
      if(['snowshoe','hike'].includes(mode)&&!attr('data-modes')?.split(' ').includes(mode))continue;
      // Never let a snow or distance sort recommend an ice fishing spot.
      if(attr('data-activity')==='fishing'||attr('data-season'))continue;
      const source=attr('data-evidence')||attr('data-source');
      add(mode,id,clean(heading).split(': ')[0],lat,lon,null,url+'#'+id,{source:source?.startsWith('https://')?clean(source):''});
    }
  }
  return items;
}
if(process.argv.includes('--write-winter-catalog')){
  const catalog=buildCatalog();
  fs.writeFileSync('public/assets/winter-trip-catalog.json','[\n'+catalog.map(i=>'  '+JSON.stringify(i)).join(',\n')+'\n]\n');
}
