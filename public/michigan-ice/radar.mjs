import {stamp} from '../assets/winter-trip-core.mjs';
import {WATERS} from './waters.mjs';
import {width,height,frameFor,passesFor,radarUrl,imageMask} from './radar-core.mjs';

const hour=3600000;
const dated=(scene,now)=>stamp(scene.start)+(now-scene.start>=72*hour?' · Archive':'');
const e=(tag,content,cls)=>{
  const el=document.createElement(tag);
  if(content)el.textContent=content;
  if(cls)el.className=cls;
  return el;
};

export const radarPanel=`<details class="br-sky br-radar" id="br-radar">
  <summary><span><b>Radar through clouds</b>
    <small id="radar-summary">Checking Sentinel-1 passes…</small></span><span class="sky-toggle">View</span></summary>
  <div class="radar-layout">
    <div>
      <div class="radar-dates" role="group" aria-label="Radar pass"></div>
      <div class="radar-frame" hidden></div>
      <small class="radar-status" role="status"></small>
    </div>
    <div class="radar-info">
      <h3>Where Sentinel-1 looked</h3>
      <div class="radar-coverage"></div>
      <p>Radar can see through clouds. Wind, waves and ice can all change the shading. Bright or dark patches alone cannot tell you where the ice is.</p>
      <small>Regional images only. Check the specific shore with a local contact.</small>
      <div class="radar-credit"></div>
    </div>
  </div>
</details>`;

function coverageText(frame,mask){
  const byArea=new Map();
  frame.points.forEach(({name},i)=>{
    const counts=byArea.get(name)||[0,0];
    counts[0]+=Number(mask[i]);counts[1]++;
    byArea.set(name,counts);
  });
  return Array.from(byArea,([name,[yes,n]])=>name+' · '+yes+' of '+n).join('  /  ');
}

function pixels(image,frame,scene){
  if(image.naturalWidth!==width||image.naturalHeight!==height)return [];
  const canvas=e('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  return imageMask(frame,scene,ctx.getImageData(0,0,width,height).data);
}

export function radarViewer(panel,id,priorId){
  const frame=frameFor(id),water=WATERS[id].name;
  const summary=panel.querySelector('#radar-summary'),controls=panel.querySelector('.radar-dates');
  const stage=panel.querySelector('.radar-frame'),status=panel.querySelector('.radar-status');
  const area=panel.querySelector('.radar-coverage'),credit=panel.querySelector('.radar-credit');
  let rows=[],selected=null,signature,serial=0,timer;

  function reset(){
    serial++;
    clearTimeout(timer);
    stage.replaceChildren();area.replaceChildren();credit.replaceChildren();
    status.textContent='';
    stage.hidden=true;
  }
  function show(scene){
    reset();
    selected=scene;
    if(scene===rows[0])delete panel.dataset.earlier;
    else panel.dataset.earlier=scene.id;
    const ticket=serial;
    const name=water+' · '+stamp(scene.start);
    Array.from(controls.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(rows[i]===scene)));
    const image=new Image();
    const valid=()=>ticket===serial&&panel.isConnected;
    function failed(){
      if(!valid())return;
      delete panel.dataset.earlier;
      reset();
      selected=null;
      status.textContent=name+' · No verified image. Select a pass to retry.';
    }
    image.crossOrigin='anonymous';
    image.referrerPolicy='no-referrer';
    image.alt='North-up Sentinel-1 radar image of '+name;
    image.onerror=failed;
    image.onload=()=>{
      if(!valid())return;
      clearTimeout(timer);
      let mask;
      try{mask=pixels(image,frame,scene)}catch{return failed()}
      if(!mask.some(Boolean))return failed();
      stage.replaceChildren(image);
      frame.points.forEach(({x,y},i)=>{
        const point=e('i','',mask[i]?'radar-dot':'radar-miss');
        point.setAttribute('aria-hidden','true');
        point.style.left=(x+.5)*100/width+'%';
        point.style.top=(y+.5)*100/height+'%';
        stage.append(point);
      });
      stage.hidden=false;
      status.textContent=name+' · North up'+(Date.now()-scene.start>=72*hour?' · Archive':'');
      area.append(e('strong',coverageText(frame,mask)),
        e('small','Dots mark reference points with radar data. Crosses mark missed points. Stripes show gaps in the image.'));
      const link=e('a','Open full image ↗︎');
      link.href=image.src;link.rel='noreferrer';
      const source=e('a','Sentinel-1 RTC');
      source.href='https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc';
      const license=e('a','CC BY 4.0');
      license.href='https://creativecommons.org/licenses/by/4.0/';
      const note=e('small','Contains modified Copernicus Sentinel data '+new Date(scene.start).getUTCFullYear()+
        '. VV radar, cropped and contrast adjusted. Catalyst via Microsoft Planetary Computer · ');
      note.append(source,' · ',license);
      credit.append(link,note);
    };
    status.textContent='Loading radar for '+name+'…';
    timer=setTimeout(failed,15000);
    image.src=radarUrl(frame,scene);
  }
  panel.addEventListener('toggle',()=>{
    panel.querySelector('.sky-toggle').textContent=panel.open?'Close':'View';
    if(panel.open&&rows.length&&!selected)show(rows[0]);
  });
  return (packet,now=Date.now())=>{
    const next=passesFor(id,packet,now);
    const key=JSON.stringify([packet===undefined,packet?.unavailable,next.map(s=>[s.id,now-s.start>=72*hour])]);
    if(key===signature)return;
    signature=key;
    const keep=selected?.id||priorId;
    rows=next;reset();selected=null;controls.replaceChildren();
    const [latest]=rows;
    if(!latest){
      const missing=!packet||packet.unavailable||now-packet.checked>=2*hour;
      summary.textContent=packet===undefined?'Checking Sentinel-1 passes…':missing?'Radar catalog unavailable':'No matching pass in the last 14 days';
      status.textContent=packet===undefined?'Checking the radar catalog…':'No image to display for '+water+'. Coverage is unknown. Try the dated daylight views above.';
      return;
    }
    summary.textContent='Latest · '+dated(latest,now)+' · '+latest.count+' of '+frame.points.length+
      (frame.points.length===1?' point':' points')+' in the footprint';
    for(const scene of rows){
      const title=scene===latest?'Latest pass':scene.count>latest.count?'Wider coverage':'Same track';
      const button=e('button',title);
      button.type='button';
      button.append(e('small',stamp(scene.start).split(',')[0]));
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click',()=>show(scene));
      controls.append(button);
    }
    if(panel.open)show(rows.find(s=>s.id===keep)||latest);
    priorId=null;
  };
}
