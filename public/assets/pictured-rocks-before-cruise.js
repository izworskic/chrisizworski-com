/* Two alternatives, never a combined itinerary. Keep visitor times in this tab.
   Walk budgets and parking points are checked against the waterfall guides in tests. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.PicturedRocksBeforeCruise=factory();
})(typeof window==='undefined'?null:window,function(){
'use strict';
const stops={
  wagner:{name:'Wagner Falls',visit:30,lot:[46.388944,-86.648995]},
  miners:{name:'Miners Falls',visit:80,lot:[46.47401,-86.54286]}
};
const reserve=10;
const zone='America/Detroit';
const dock=[46.4112,-86.6571];
const keys=Object.keys(stops);
function minutes(raw){
  return typeof raw==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)?60*Number(raw.slice(0,2))+Number(raw.slice(3)):null;
}
function duration(raw){
  return /^[1-9]\d{0,2}$/.test(String(raw))&&Number(raw)<=720?Number(raw):null;
}
function clock(t){
  const h=Math.floor(t/60);
  return ((h+11)%12+1)+':'+String(t%60).padStart(2,'0')+(h>=12?' PM':' AM');
}
function lightWindow(day,lot,sun){
  if(typeof sun?.riseSet!=='function'||typeof sun.localSeconds!=='function')return null;
  const windows=[dock,lot].map(([lat,lon])=>sun.riseSet(day,lat,lon,zone));
  if(windows.some(w=>!Number.isFinite(w?.rise)||!Number.isFinite(w?.set)))return null;
  // Match the waterfall planner's daylight margins. Round inwards to whole minutes.
  const first=Math.ceil(Math.max(...windows.map(w=>sun.localSeconds(w.rise,zone)))/60)+15;
  const last=Math.floor(Math.min(...windows.map(w=>sun.localSeconds(w.set,zone)))/60)-45;
  return first<last?{first,last}:null;
}
function access(id,day,walk,party,roads){
  if(!roads?.month?.(day)||typeof roads.policy!=='function')return 'Road guidance unavailable. Check the route before making a timed plan.';
  if(party==='limited')return 'There are steps on this walk. Check the trail guide before planning around a sailing.';
  if(id==='miners'){
    if(roads.policy('miners-falls',day)?.allow!==true)
      return 'We only time this drive June through September. Check the access road with the park, especially during snowmelt.';
    if(walk==='easy')return 'The 1.2-mile round trip exceeds your under-one-mile walking choice.';
  }
  return '';
}
function route(id){
  const params=new URLSearchParams({api:'1',origin:'Munising, MI',waypoints:stops[id].lot.join(','),
    destination:'100 City Park Drive, Munising, MI',travelmode:'driving'});
  return 'https://www.google.com/maps/dir/?'+params;
}
// The parent supplies the dated operator commitment and Detroit clock, never a freeform sailing time.
function evaluate(id,input,trip,roads,sun){
  const stop=stops[id],target=minutes(trip.checkIn),start=minutes(input.start);
  if(!stop||target===null||trip.canceled||trip.shortNotice||!trip.active||trip.day<trip.today)return {state:'off'};
  const hold=access(id,trip.day,trip.walk,trip.party,roads);
  if(hold)return {state:'held',message:hold};
  if(start===null)return {state:'empty',message:'Enter the time you can leave Munising.'};
  if(trip.day===trip.today&&(minutes(trip.now)===null||start<minutes(trip.now)))
    return {state:'past',message:'That start time has passed in Munising. Enter a later time.'};
  if(start>=target)return {state:'late',message:'Skip the stop. Your start is at or after the dock target.'};
  const light=lightWindow(trip.day,stop.lot,sun);
  if(!light)return {state:'unknown',message:'Daylight check unavailable. Leave this stop out of the timed plan.'};
  const limit=Math.min(target,light.last);
  if(start<light.first)return {state:'early',message:'For daylight, try a start at or after '+clock(light.first)+' ET.'};
  const [out,park,back,dockWalk]=[input.out,input.park,input.back,input.dockWalk].map(duration);
  const room=limit-start-reserve-stop.visit;
  const bound=limit<target?'daylight limit':'dock target';
  if(room<=0)return {state:'late',message:'Skip '+stop.name+'. The visit and reserve leave no time for driving and parking before the '+bound+'.'};
  if([out,park,back,dockWalk].includes(null)){
    const available=room-(dockWalk||0);
    if(available<=0)return {state:'late',message:'Skip '+stop.name+'. No time remains for both drives and parking at the falls.'};
    return {state:'budget',room:available,message:available+' min left for both drives'+
      (dockWalk?' and parking at the falls.':', parking and the walk to the dock.')+' Enter each time in whole minutes (1–720).'};
  }
  const total=out+park+stop.visit+back+dockWalk;
  const slack=limit-start-total-reserve;
  if(slack<0)return {state:'late',slack,message:'Skip '+stop.name+'. You need '+(-slack)+' more min to keep the 10-minute reserve before the '+bound+'.'};
  if(input.checked!==true)return {state:'unconfirmed',message:'Check the road, trail and parking plan before counting on this stop.'};
  const latestStart=start+slack,leaveLot=limit-reserve-back-dockWalk,arrival=start+total;
  return {state:'fits',slack,latestStart,leaveLot,arrival,target,
    message:'Leave Munising by '+clock(latestStart)+' and the falls lot by '+clock(leaveLot)+'.',
    detail:'Starting at '+clock(start)+' puts you at the dock around '+clock(arrival)+' ET. '+
      (target-arrival)+' min before the '+clock(target)+' target, including the 10-minute reserve.'};
}
function mount(doc){
  const el=id=>doc.getElementById(id),panel=el('beforeCruise'),form=el('tripForm'),summary=el('fallsSummary');
  if(!panel||!summary)return;
  const input=id=>el('falls-'+id);
  const sites=keys.map(id=>{
    const box=input(id),name=stops[id].name;
    const field=(key,label)=>'<label class="v5-input-label">'+label+'<input type="text" inputmode="numeric" autocomplete="off" aria-label="'+name+' '+label+' in minutes" id="falls-'+id+'-'+key+'"></label>';
    box.querySelector('.falls-legs').innerHTML=field('out','Drive out')+field('park','Park at falls')+field('back','Drive back');
    return {id,name,box,link:box.querySelector('[data-route]'),check:input(id+'-check'),answer:input(id+'-answer')};
  });
  let trip=null;
  function clear(){
    for(const node of panel.querySelectorAll('input')){
      if(node.type==='checkbox')node.checked=false;
      else node.value='';
    }
  }
  function draw(){
    summary.hidden=true;
    summary.replaceChildren();
    if(!trip){
      for(const {answer,link} of sites){
        answer.replaceChildren();
        answer.removeAttribute('data-state');
        link.removeAttribute('href');
      }
      return;
    }
    const start=input('start').value;
    const lines=[];
    for(const {id,name,box,check,answer,link} of sites){
      const val=k=>input(id+'-'+k).value.trim();
      const row=evaluate(id,{start,dockWalk:input('dock').value.trim(),out:val('out'),park:val('park'),
        back:val('back'),checked:check.checked},trip,window.UPTripAccess,window.DaylightCore);
      const held=row.state==='held';
      box.querySelector('.falls-entry').hidden=held;
      if(held){
        link.removeAttribute('href');
        check.checked=false;
      }else link.href=route(id);
      answer.dataset.state=row.state;
      const lead=doc.createElement('strong');
      lead.textContent=row.state==='fits'?name+' fits your times.':row.message;
      answer.replaceChildren(lead);
      if(row.state==='fits'){
        const times=doc.createElement('p');
        times.textContent=row.message;
        answer.append(times,row.detail);
        lines.push(name+' · '+row.message+' '+row.detail);
      }else if(row.state==='late'||row.state==='past'||row.state==='early'||row.state==='unknown'||row.state==='unconfirmed'){
        lines.push(row.message.startsWith('Skip '+name)?row.message:name+' · '+row.message);
      }
    }
    if(start&&lines.length){
      const title=doc.createElement('strong');
      title.textContent='Before the boat · choose at most one stop';
      summary.append(title);
      for(const line of lines){
        const p=doc.createElement('p');
        p.textContent=line;
        summary.append(p);
      }
      if(trip.time==='half')summary.append('Check your total time too. The boat and check-in alone take nearly three hours. ');
      const edit=doc.createElement('a');
      edit.href='#beforeCruise';
      edit.textContent='Recheck travel times and access';
      edit.addEventListener('click',()=>{panel.open=true;input('start').focus();});
      summary.append(edit);
      summary.hidden=false;
    }
  }
  function refresh(value,day,today,now,canceled){
    const answers=Object.fromEntries(['base','party','walk','priority','time','water'].map(k=>[k,form.elements[k].value]));
    const active=!canceled&&value.slot&&!value.shortNotice&&beforeTarget(day,today,now,value.checkIn)&&
      answers.water==='cruise'&&window.PicturedRocksPlannerEngine?.plan(answers).ids.includes('cruise');
    if(!active||trip?.day!==day)clear();
    else if(trip.now===now&&trip.today===today&&trip.checkIn===value.checkIn&&
      Object.keys(answers).every(k=>answers[k]===trip[k]))return;
    trip=active?{...answers,active:true,day,today,now,checkIn:value.checkIn}:null;
    panel.hidden=!trip;
    if(!trip)panel.open=false;
    else{
      input('target').textContent=clock(minutes(value.checkIn))+' ET';
      input('short').hidden=answers.time!=='half';
    }
    draw();
  }
  function beforeTarget(day,today,now,checkIn){
    return day>today||(day===today&&now<checkIn);
  }
  panel.addEventListener('input',draw);
  return {refresh};
}
return {evaluate,mount,route,lightWindow,stops};
});
