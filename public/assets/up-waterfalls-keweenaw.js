/* Keweenaw side trips. Local estimates use the map's daylight windows,
   the visitor guide's full time range and the same date as the day sheet. */
(function(root){
  'use strict';
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',hour:'numeric',minute:'2-digit'});
  const min=60000;
  function assess(row,input,sun){
    const stop=message=>({offer:false,message});
    const {day,start,budget}=input;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)
      return stop('Choose a valid visit date.');
    if(!row.verified||row.status==='closed'||row.status==='research')return stop('Check the guide. No verified visit is available.');
    const month=+day.slice(5,7),cold=month>=11||month<=4;
    if(row.kind==='hold'||row.status==='restricted')return stop('Leave this off the driving plan.');
    if(row.kind==='hike')return stop('Plan a separate half-day hike. No timed stop.');
    if(row.kind==='check')return stop('No confirmed visitor lot. Check the approach first.');
    if(row.kind==='thaw'&&(month<6||month>10))return stop('Check the entrance first. No driving during spring thaw.');
    if(row.kind==='hungarian'&&cold)return stop('Golf Course Road is seasonal. The usual walk time excludes the extra winter approach.');
    if(row.excluded)return stop('The map flags an access issue. Check the guide.');
    if(!['park','walk','hungarian','thaw'].includes(row.kind)||!['verify','seasonal'].includes(row.status))return stop('Check access before making plans.');
    if(!Number.isInteger(row.minutes)||row.minutes<=0||![30,45,60,90,120,180].includes(budget))
      return stop('Allow extra time. This visit cannot be timed.');
    if(row.minutes>budget)return stop('Allow '+row.minutes+' min here. That’s '+(row.minutes-budget)+' min over your limit.');
    if(cold&&row.kind==='walk')return stop('Check snow and parking. The usual loop time may not apply.');
    const w=sun?.solarWindow(day,row.point);
    if(!w||!Number.isFinite(w.earliest)||!Number.isFinite(w.latest))return stop('Daylight estimate unavailable. Check before setting out.');
    const latest=w.latest-row.minutes*min;
    const at=start===''?w.earliest:sun.easternStart(day,start);
    if(!Number.isFinite(at))return stop('Enter a valid arrival time or clear the clock.');
    if(at<w.earliest)return stop('Allow for daylight. Start at '+clock.format(w.earliest)+' or later.');
    if(at>latest)return stop('Too late for the full visit. Arrive by '+clock.format(latest)+' Eastern.');
    const arrival=start?'At '+clock.format(at)+', finish around '+clock.format(at+row.minutes*min)+'. ':'';
    const warning=cold?'Confirm winter parking and footing first. ':row.kind==='thaw'?'Check the entrance cable first. ':'';
    return {offer:true,latest,message:warning+arrival+'Arrive by '+clock.format(latest)+' Eastern · allow '+row.minutes+' min.'};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={assess};return;}
  const d=root.document,el=id=>d.getElementById(id);
  const form=el('kw-form'),date=el('visit-date'),area=el('kw-route'),day=el('kw-day');
  if(!form||!date||!area||!day)return;
  const rows=[...form.parentElement.querySelectorAll('[data-kw-stop]')];
  const cards=new Map([...d.querySelectorAll('[data-fall][data-id]')].map(c=>[c.dataset.id,c]));
  const photo=el('kw-picture'),feedback=el('kw-feedback');
  function decision(li){
    const id=li.dataset.kwStop,c=cards.get(id),data=c?.dataset;
    const gate=root.UPWaterfallVisitLens?.review(id);
    const duration=c?.querySelector('.card-aux .small')?.textContent.match(/(\d+)\s*[–—-]\s*(\d+)\s*min/i);
    const start=el('kw-start');
    return assess({kind:li.dataset.approach,status:data?.status,minutes:Number(duration?.[2]),
      verified:!!gate&&!!data&&data.arrivalVerified==='verified'&&data.peninsula==='Keweenaw Peninsula'&&data.kwKind===li.dataset.approach&&
        data.url==='/upper-peninsula-waterfalls/'+id+'/'&&!!root.SharedItineraryEngine?.candidate(c),
      point:{lat:Number(data?.lat),lon:Number(data?.lng)},excluded:gate?.excluded||gate?.roadHold},
      {day:date.value,start:start.validity.badInput?'invalid':start.value,budget:Number(el('kw-limit').value)},root.UPWaterfallDaylight);
  }
  function showPhoto(card){
    if(photo.dataset.id===card?.dataset.id&&card)return;
    photo.replaceChildren();photo.hidden=true;photo.dataset.id=card?.dataset.id||'';
    const source=card?.querySelector('figure.upfall-card-preview');
    if(!source)return;
    const copy=source.cloneNode(true);
    const img=copy.querySelector('img');
    if(!img)return;
    img.addEventListener('error',()=>{if(photo.contains(img))photo.hidden=true;});
    copy.className='kw-scene';
    const credit=copy.querySelector('figcaption');
    if(!credit)return;
    credit.prepend('Archive photograph · ');
    photo.appendChild(copy);photo.hidden=false;
  }
  function render(){
    day.value=date.value;
    feedback.textContent='';
    const active=rows.filter(li=>li.dataset.route===area.value);
    let first=null;
    for(const li of rows){
      const id=li.dataset.kwStop,card=cards.get(id);
      li.hidden=!active.includes(li);
      const button=li.querySelector('button');
      button.hidden=true;
      li.querySelector('.kw-open').hidden=true;
      const fit=li.querySelector('.kw-fit');
      fit.textContent='';
      if(li.hidden)continue;
      const r=decision(li);
      fit.textContent=r.message;
      li.classList.toggle('kw-match',r.offer);
      if(!r.offer)continue;
      if(!first)first=li;
      const original=card.querySelector('.save');
      if(!original)continue;
      button.hidden=false;
      const saved=original.getAttribute('aria-pressed')==='true';
      button.disabled=saved;
      li.querySelector('.kw-open').hidden=!saved;
      button.textContent=saved?'In my day':'Add to my day';
      button.setAttribute('aria-label',button.textContent+' · '+card.dataset.name);
    }
    const answer=el('kw-answer');
    const region=area.value;
    const intros={
      coast:'Eagle River has a pedestrian bridge. Farther east, a roadside view at Jacob’s doesn’t guarantee a place to stop.',
      haven:'Look across the picnic grounds for a ribbon of water dropping through the trees. No gorge hike is needed.',
      hancock:'For a creek walk, start at Boston Creek. The bridge at Houghton-Douglass is short of the planned overlook.',
      tamarack:'Three waterfalls share one starting area. Choose your turnaround. The times below are alternatives, not three separate stops.',
      copper:'Both approaches take extra planning. For a short visit from a park, compare Lac La Belle.',
      ahmeek:'The entrance road follows an easement across private land. Check the approach before you turn off Tanskanen Road.'
    };
    d.querySelector('#keweenaw-trip .kw-lede').textContent=intros[region]||'';
    answer.textContent=!date.value?'Choose a visit date to compare stops.':
      region==='tamarack'&&!first&&(+day.value.slice(5,7)>=11||+day.value.slice(5,7)<=4)?'Winter approach · Leave the car below the unplowed hill. Confirm legal parking on 6th Street.':
      region==='copper'?'':
      first?'': 'No timed stop fits these choices. Check the notes below or change your plan.';
    showPhoto(cards.get((first||active[0])?.dataset.kwStop));
  }
  for(const li of rows){
    const id=li.dataset.kwStop,card=cards.get(id);
    const add=d.createElement('button');
    add.type='button';add.hidden=true;
    li.querySelector('.kw-links').appendChild(add);
    const open=d.createElement('a');
    open.href='#shortlist';open.className='kw-open';open.textContent='Open day sheet';open.hidden=true;
    open.addEventListener('click',()=>{
      if(el('upfall-day-sheet')?.hidden)el('open-day-sheet')?.click();
    });
    li.querySelector('.kw-links').appendChild(open);
    const original=card?.querySelector('.save');
    if(original)new MutationObserver(render).observe(original,{attributes:true,attributeFilter:['aria-pressed']});
    add.addEventListener('click',()=>{
      if(li.hidden||!original||!decision(li).offer||original.getAttribute('aria-pressed')==='true'){render();return;}
      if(d.querySelectorAll('[data-fall] .save[aria-pressed="true"]').length>=6){
        feedback.textContent='Your day already has six stops. Remove one before adding another.';return;
      }
      original.click();
    });
  }
  function fromLink(){
    const match=rows.find(li=>location.hash==='#kw-'+li.dataset.route);
    if(match)area.value=match.dataset.route;
    render();
    if(match||location.hash==='#keweenaw-trip')requestAnimationFrame(()=>el('keweenaw-trip').scrollIntoView({block:'start',behavior:'instant'}));
  }
  function shortcut(){el('kw-jump').hidden=el('region').value!=='Keweenaw Peninsula';}
  for(const id of ['visit-region','region'])el(id).addEventListener('change',shortcut);
  form.addEventListener('submit',e=>e.preventDefault());
  for(const type of ['change','input'])form.addEventListener(type,e=>{
    if(e.target===day&&date.value!==day.value){
      date.value=day.value;date.dispatchEvent(new Event('change',{bubbles:true}));
    }else render();
  });
  date.addEventListener('change',render);
  root.addEventListener('hashchange',fromLink);
  root.addEventListener('pageshow',render);
  form.hidden=false;el('kw-clock').hidden=false;
  shortcut();fromLink();
})(typeof window==='undefined'?null:window);
