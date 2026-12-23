/* These are approximate parking references, never waterfall coordinates or gate status.
 * The catalog records the land manager and the orthophoto used for each cross-check. */
(function(root){
  'use strict';
  const sites = {
    'miners-falls': [46.47401,-86.54286,'https://www.nps.gov/places/miners-falls.htm'],
    'chapel-falls': [46.51934,-86.46174,'https://www.nps.gov/places/chapel-falls.htm'],
    'laughing-whitefish-falls': [46.382215,-87.077335,'https://www.michigan.gov/recsearch/parks/laughingwhitefish']
  };
  const has=id=>Object.hasOwn(sites,id);
  const month=day=>typeof day==='string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day ? +day.slice(5,7) : 0;
  const matches=d=>!!d && has(d.id) && d.arrivalVerified==='verified' && d.status==='verify' &&
    (Number(d.lat)!==Number(d.parkingLat)||Number(d.lng)!==Number(d.parkingLng)) && d.parkingSource===sites[d.id][2] && Number(d.parkingLat)===sites[d.id][0] && Number(d.parkingLng)===sites[d.id][1];
  function policy(id,day){
    const m=month(day);
    if(!m||!has(id))return {allow:false,note:'Choose a valid visit date.'};
    const state=id==='laughing-whitefish-falls';
    if(m===12||m<=3)return {allow:false,note:state?
      'The seasonal entrance road is unplowed and has no turnaround in winter. Leave the car route off this plan.':
      'From December through March, unplowed park roads are closed to cars. Skip the regular trailhead drive.'};
    if(m<6||m>9)return {allow:false,note:state?
      'Check the seasonal dirt road with the DNR. This planner shows the drive only from June through September.':
      'Check road conditions with the visitor center. This planner shows the drive only from June through September. Snowmelt determines spring access.'};
    return {allow:true,note:state?'Turn off Sundell Road at the park sign. Check the last 0.4 mile of dirt road for mud.':
      id==='miners-falls'?'Use the lot off H-11. The park advises against vehicles longer than 32 feet.':
      'Allow for five rough miles on Chapel Road. The lot often fills by 9 a.m. in summer and early fall.'};
  }
  function destination(id,day){
    if(!policy(id,day).allow)return '';
    return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+encodeURIComponent(sites[id].slice(0,2).join(','));
  }
  function update(link,href){
    if(!link)return;
    link.hidden=!href;
    if(href)link.href=href;
    else link.removeAttribute('href');
  }
  function muTrip(ids,day,roundTrip=false){
    if(!Array.isArray(ids)||!month(day)||!ids.length)return '';
    if(ids.length===1&&!roundTrip)return destination(ids[0]+'-falls',day);
    // Use only the guide's approved outings. A single timed hike also needs the return leg.
    if(ids.length===1){
      if(!['miners','chapel'].includes(ids[0])||!policy(ids[0]+'-falls',day).allow)return '';
    }else if(ids.length!==2||ids[0]!=='wagner'||ids[1]!=='miners'||!policy('miners-falls',day).allow)return '';
    const origin='46.4309,-86.6194'; // Census Munising reference
    const waypoints=ids.map(k=>k==='wagner'?'46.388944,-86.648995':sites[k+'-falls'].slice(0,2).join(',')).join('|');
    return 'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin,destination:origin,travelmode:'driving',waypoints});
  }
  const api=Object.freeze({has,month,matches,policy,destination,muTrip,update});
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
  root.UPTripAccess=api;
  const box=document.querySelector('[data-lot-guide]');
  if(!box)return;
  const id=box.dataset.lotGuide;
  if(!has(id))return;
  const input=box.querySelector('input'),query=new URLSearchParams(location.search);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(new Date());
  input.value=query.has('day')?(month(query.get('day'))?query.get('day'):''):today;
  function render(){
    const choice=policy(id,input.value);
    box.querySelector('[role=status]').textContent=choice.allow?'Check for closures and posted limits before leaving. A parking space is not guaranteed.':choice.note;
    update(box.querySelector('[data-drive]'),destination(id,input.value));
    const plan=box.querySelector('[data-sheet]');
    update(plan,policy(id,input.value).allow?'/upper-peninsula-waterfalls/?'+new URLSearchParams({falls:id,day:input.value})+'#shortlist':'');
  }
  box.querySelector('label').hidden=false;
  for(const type of ['input','change'])input.addEventListener(type,render);
  root.addEventListener('pageshow',render);
  render();
})(typeof window==='undefined'?null:window);
