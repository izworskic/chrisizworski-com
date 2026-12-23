import {day,offset,label} from '../assets/winter-trip-core.mjs';
import {WATERS} from './waters.mjs';
const hour=3600000;
const value=c=>Number.isFinite(c?.pct)&&c.pct>=0&&c.pct<=100&&['day','night'].includes(c.mode);
const count=cells=>cells.filter(value).length;
const time=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit'});
const span=s=>time(s.start)+'–'+new Date(s.end).toLocaleTimeString('en-US',{
  hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'
});
const when=s=>label(day(s.start))+' · '+span(s);
const range=cells=>{
  const v=cells.filter(value).map(c=>Math.round(c.pct));
  if(!v.length)return 'Unknown';
  const low=Math.min(...v),high=Math.max(...v);
  return (low===high?String(high):low+'–'+high)+'%';
};

// Require the same positions and the same day/night retrieval mode.
// Compare ranges at matched points only. Never turn missing water pixels into 0%.
export function satelliteView(id,packet,now=Date.now()){
  const water=WATERS[id],scans=packet?.scans;
  if(!water?.sectors||!Array.isArray(scans)||!scans.length||scans.length>4)return null;
  const groups=Object.entries(water.sectors);
  const total=Object.values(water.sectors).flat().length;
  const rows=[];
  for(const scan of scans){
    const data=scan?.waters?.[id],cells=data?.cells;
    if(!Number.isSafeInteger(scan?.start)||!Number.isSafeInteger(scan.end)||
      scan.end>now||scan.end-scan.start<8*60000||scan.end-scan.start>12*60000||
      data?.sampleSet!==water.sampleSet||!Array.isArray(cells)||cells.length!==total||
      !cells.every(c=>value(c)||[null,'land','cloud'].includes(c)))return null;
    const hours=Math.round(((scans[0].start-scan.start)/hour));
    if(![0,3,24,48].includes(hours)||Math.abs(scans[0].start-scan.start-hours*hour)>60000||
        (rows.length&&rows.at(-1).hours>=hours))return null;
    rows.push({start:scan.start,end:scan.end,cells,hours,used:count(cells)});
  }
  const current=rows[0];
  if(now-current.start>=6*hour)return null;
  const clouds=current.cells.filter(c=>c==='cloud').length;
  let i=0;
  const sectors=groups.map(([name,points])=>{
    const first=i;
    i+=points.length;
    const cells=current.cells.slice(first,i);
    const comparisons=rows.slice(1).map(scan=>{
      const prior=scan.cells.slice(first,i);
      const pairs=cells.flatMap((c,j)=>value(c)&&value(prior[j])&&c.mode===prior[j].mode?[[prior[j],c]]:[]);
      if(pairs.length<2)return null;
      return {hours:scan.hours,n:pairs.length,then:range(pairs.map(p=>p[0])),now:range(pairs.map(p=>p[1]))};
    }).filter(Boolean);
    return {name,total:cells.length,used:count(cells),range:range(cells),comparisons,cells};
  });
  return {current,rows,sectors,total,clouds};
}

export function satelliteTiming(view,date,report){
  if(!view||!date||report?.error)return '';
  const s=view.current;
  // The report is minute-precision. Only an interval strictly on one
  // side of the report can establish order. Date-only input spans a day.
  const after=report?s.start>=report.at+60000:day(s.start)>date;
  const before=report?s.end<report.at:day(s.end)<date;
  if(before)return 'The satellite scan predates your report.';
  if(!after)return report?'Your report overlaps the scan. Their order is unclear.':
    'The scan and report share a date. Add a time to compare them.';
  if(!s.used)return 'A later scan gave no usable ice estimates for these points.';
  return 'After your report, GOES-19 returned ice estimates for '+s.used+' of '+view.total+' points. Shore conditions still need a local check.';
}

export function coverage(v){
  if(!v)return 'No recent satellite reading';
  if(v.clouds===v.total)return 'Clouds hid all '+v.total+' points';
  return v.current.used+' of '+v.total+' points with ice estimates'+(v.clouds?' · '+v.clouds+' clouded':'');
}

export function imageSource(id,date){
  const w=WATERS[id];
  const [west,south,east,north]=w.bbox||[w.lon-.21,w.lat-.14,w.lon+.21,w.lat+.14];
  const mid=(north+south)/2,center=(west+east)/2;
  // Keep the same north-up frame every day, roughly square ground pixels.
  const ratio=Math.cos(mid*Math.PI/180);
  const width=Math.max((east-west)*ratio,(north-south)*1.4);
  const x=width/(2*ratio),y=width/2.8;
  const box=[center-x,mid-y,center+x,mid+y].map(v=>v.toFixed(4)).join(',');
  const layer='VIIRS_NOAA20_CorrectedReflectance_TrueColor';
  return {
    src:'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS='+layer+
      '&STYLES=&FORMAT=image/png&SRS=EPSG:4326&BBOX='+box+'&WIDTH=560&HEIGHT=400&TIME='+date,
    link:'https://worldview.earthdata.nasa.gov/?v='+box+'&t='+date+'&l='+layer
  };
}

export function satellitePanel(id,now=Date.now()){
  const w=WATERS[id];
  const days=[-3,-2,-1,0].map(n=>offset(day(now),n));
  const region={huron:'huron',michigan:'michigan'}[w.lake];
  return `<details class="br-sky" id="br-sky">
    <summary><span><b>${w.lake?'Satellite ice cover':'Satellite imagery'} · ${w.name}</b>
      <small id="sky-summary">${w.lake?'Checking NOAA scans…':'View daily images · No local ice estimate'}</small></span>
      <span class="sky-toggle">View</span></summary>
    <div class="sky-body">
      <div id="sky-reading"></div>
      <div class="sky-image"><h3>Compare daily views</h3>
        <p>NOAA-20 · True color · North up</p>
        <div class="sky-dates" role="group" aria-label="Image date for ${w.name}">
        ${days.map((date,i)=>`<button type="button" data-sky-date="${date}" aria-pressed="${i===2}">${i===3?'Today':label(date).split(', ')[1]}</button>`).join('')}
        </div>
        <div class="sky-frame"></div>
        <div class="sky-controls"><small class="sky-caption" role="status"></small>
          <button type="button" class="sky-play">Play 4 days</button></div>
        <small>Clouds, snow and ice can look alike. A blank area may have no image. Today’s mosaic can be incomplete.</small>
        <a class="sky-full" rel="noreferrer">Open this date in NASA Worldview ↗︎</a>
      </div>
    </div>
    <div class="sky-links"><a href="https://www.star.nesdis.noaa.gov/goes/sector_band.php?band=02&amp;length=12&amp;sat=G19&amp;sector=cgl">Great Lakes daylight loop ↗︎</a>
      ${w.lake?`<a href="https://www.star.nesdis.noaa.gov/socd/mecb/sar/greatlakes_wind_nrcs.php${region?'?region='+region:''}">NOAA radar imagery ↗︎</a>`:''}
    </div>
  </details>`;
}

export function bindImages(panel,id){
  const frame=panel.querySelector('.sky-frame'),caption=panel.querySelector('.sky-caption');
  const play=panel.querySelector('.sky-play');
  const buttons=Array.from(panel.querySelectorAll('[data-sky-date]'));
  let playing=false,timer;
  function stop(){
    clearTimeout(timer);
    playing=false;
    play.textContent='Play 4 days';
  }
  function advance(button){
    const next=buttons[buttons.indexOf(button)+1];
    if(!playing||!next||!panel.isConnected||!panel.open)return stop();
    timer=setTimeout(()=>{
      if(playing&&panel.isConnected&&panel.open&&!document.hidden)show(next);
      else stop();
    },1600);
  }
  play.addEventListener('click',()=>{
    if(playing)return stop();
    playing=true;
    play.textContent='Stop';
    show(buttons[0]);
  });
  function show(button){
    const date=button.dataset.skyDate;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
    const image=new Image(),url=imageSource(id,date);
    const title=WATERS[id].name+' · '+label(date);
    panel.querySelector('.sky-full').href=url.link;
    caption.textContent='Loading '+title+'…';
    image.alt='NOAA-20 satellite view around '+WATERS[id].name+' on '+label(date);
    image.referrerPolicy='no-referrer';
    image.onload=()=>{
      if(frame.firstChild!==image)return;
      if(image.naturalWidth!==560||image.naturalHeight!==400){image.onerror();return}
      caption.textContent=title+' · NASA GIBS';
      advance(button);
    };
    image.onerror=()=>{
      if(frame.firstChild!==image)return;
      frame.textContent='Image unavailable';
      caption.textContent=title+' · Image unavailable.';
      advance(button);
    };
    frame.replaceChildren(image);
    image.src=url.src;
  }
  panel.addEventListener('toggle',()=>{
    panel.querySelector('.sky-toggle').textContent=panel.open?'Close':'View';
    if(!panel.open)stop();
    if(panel.open&&!frame.hasChildNodes())show(panel.querySelector('[aria-pressed="true"]'));
  });
  panel.querySelector('.sky-dates').addEventListener('click',e=>{
    const button=e.target.closest('[data-sky-date]');
    if(button){stop();show(button)}
  });
}

export function paintSatellite(panel,w,v,loading,wind){
  const box=panel.querySelector('#sky-reading');
  const summary=panel.querySelector('#sky-summary');
  if(!w.lake){
    box.innerHTML='<h3>Look at the surrounding area</h3><p>This inland lake has no verified offshore sampling grid. Use the images for regional context and check with someone at your access point.</p>';
    return;
  }
  summary.textContent=loading?'Checking NOAA scans…':coverage(v)+(v?' · '+when(v.current):' · View daily images');
  if(!v){
    box.textContent=loading?'Waiting for GOES-19…':'No recent scan is available. Ice cover remains unknown from this source. Try a dated image or check the shore contact.';
    return;
  }
  const s=v.current;
  const matched=v.sectors.some(group=>group.comparisons.length);
  const earlier=v.rows.slice(1).find(row=>row.used);
  box.innerHTML=`<span class="br-tag">GOES-19 · Latest scan received</span>
    <h3>${s.used?'Ice concentration by area':'Ice cover is unknown'}</h3>
    <small>${s.used?'Each percentage describes one offshore sample.':'Clouds or low-quality readings can leave gaps even when a new scan arrives.'}</small>
    ${v.sectors.map(g=>`<div class="sky-sector"><div><strong>${g.name}</strong><b>${g.range}</b></div>
      <div class="sky-points">${g.cells.map(c=>value(c)?
        `<span style="--pct:${Math.round(c.pct)}%">${range([c])}</span>`:
        `<span class="sky-gap">${c==='cloud'?'Cloud':c==='land'?'Land':'Gap'}</span>`).join('')}</div>
      ${g.comparisons.map(c=>`<p>${c.hours}h ago → now · ${c.n} matched points<br><b>${c.then} → ${c.now}</b></p>`).join('')}</div>`).join('')}
    ${s.used&&!matched?'<p>Too few points matched earlier scans to compare ice cover.</p>':''}
    ${!s.used&&earlier?`<p>Earlier estimates at ${earlier.used} of ${v.total} points · ${when(earlier)}</p>`:''}
    ${wind&&wind.at>s.end?'<p>The wind reading above came after this scan. It can’t tell us where ice moved.</p>':''}
    <small>Each pixel spans several kilometers. We compare only matching points in the same day or night mode. A gap means there’s no reliable estimate.</small>
    <small>The daily ice chart can use this same imagery. Neither source measures strength or access at shore.</small>`;
}
