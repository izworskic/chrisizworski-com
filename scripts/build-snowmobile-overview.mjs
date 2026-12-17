// Offline refresh, never part of a deploy. Pass a directory of same-day /api/snowmobile?region=KEY
// responses saved as KEY.json. Render only generalized DNR lines, never scores, routes or access.
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {REGIONS} from '../lib/snowmobile/regions.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const outline=read('public/assets/michigan-ski-outline.json');
const merc=lat=>Math.asinh(Math.tan(lat*Math.PI/180))*180/Math.PI;
const project=([lon,lat])=>[Math.round((lon+92)*120),Math.round((merc(49)-merc(lat))*120)];
const width=1440,height=project([-80,41])[1];
function line(points) {
  let out='',last;
  for(const pair of points){
    const [lon,lat]=pair;
    if(!Number.isFinite(lon)||!Number.isFinite(lat)||lon<-92||lon>-80||lat<41||lat>49) throw Error('Invalid Michigan coordinate');
    const [x,y]=project(pair);
    if(!last)out='M'+x+' '+y;
    else if(x!==last[0]||y!==last[1])out+=(last[0]===x?'V'+y:last[1]===y?'H'+x:'L'+x+' '+y);
    last=[x,y];
  }
  return /[LHV]/.test(out)?out:'';
}
const land=outline.coordinates.flatMap(p=>p.map(r=>line(r)+'Z')).join('');
let date;
const trails=REGIONS.map(({key})=>{
  const {region:r,generatedAt,operational}=read(join(process.argv[2],key+'.json'));
  date??=generatedAt.slice(0,10);
  if(r.key!==key||r.error||!r.segmentCount||r.segmentCount!==r.scoredGeometry.features.length||
    !generatedAt.startsWith(date)||operational?.dataState==='stale-last-known')throw Error('Incomplete or inconsistent DNR snapshot for '+key);
  const d=r.scoredGeometry.features.map(({geometry:g})=>{
    if(g.type==='MultiLineString')return g.coordinates.map(line).join('');
    if(g.type==='LineString')return line(g.coordinates);
    throw Error('Unexpected DNR geometry');
  }).join('');
  return '<path id="'+key+'" d="'+d+'"/>';
}).join('\n');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
<title>Michigan snowmobile trail overview · ${date}</title>
<desc>Michigan DNR Trails Open Data, layer 15, generalized for regional orientation only. Includes closed trails. No routing or status. Michigan outline from ${outline.sourceUrl}.</desc>
<defs><pattern id="grid" width="120" height="120" patternUnits="userSpaceOnUse"><path d="M120 0H0V120" stroke="#83abb7" fill="none" stroke-width="1.5" opacity=".45"/></pattern></defs>
<path d="${land}" fill="#fbfaf2" stroke="#bad7d7" stroke-width="12" stroke-linejoin="round"/>
<path d="${land}" fill="#fbfaf2" stroke="#709899" stroke-width="2" stroke-linejoin="round"/>
<rect width="100%" height="100%" fill="url(#grid)"/>
<g stroke="#277673" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${trails}</g>
</svg>\n`;
writeFileSync('public/assets/snowmobile-overview.svg',svg);
console.log('Overview date (update the map caption to match)',date,'bytes',svg.length);
