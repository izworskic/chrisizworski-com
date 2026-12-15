(function(){'use strict';
const P=window.MackinacPassagePlanner,S=window.MackinacStraits,by=id=>document.getElementById(id);if(!P||!S||!by('bridge-planner'))return;
const model=P.createPlanner(),key='mackinac-viewing-preferences-v1',fmt=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Detroit',timeZoneName:'short'}),clock=t=>fmt.format(new Date(t));
let saved=false,last={};const load=()=>{try{const raw=localStorage.getItem(key);saved=raw!==null;return P.preferences(JSON.parse(raw));}catch{return P.preferences(null);}};
const initial=load(),shore=by('plan-shore'),delay=by('plan-delay'),duration=by('plan-duration'),save=by('plan-save');
shore.value=initial.shore;delay.value=String(initial.delay);duration.value=String(initial.duration);
const prefs=()=>P.preferences({shore:shore.value,delay:Number(delay.value),duration:Number(duration.value)});
const parks={north:{name:'Bridge View Park',town:'St. Ignace',note:'North shore near the bridge approach. Check current public access.'},south:{name:'Alexander Henry Park',town:'Mackinaw City',note:'South shore waterfront near the lighthouse. Check current public access.'}};
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function updateSave(){save.setAttribute('aria-pressed',String(saved));save.textContent=saved?'Forget saved viewing preferences':'Remember my shore and time';}
function persist(){try{localStorage.setItem(key,JSON.stringify(prefs()));return true;}catch{return false;}}
function render(){
 const now=Date.now(),p=prefs(),s=P.session(p,now),result=model.read(last,now),park=parks[p.shore],box=by('plan-windows'),focused=box.contains(document.activeElement)?document.activeElement.dataset.planShip:null;
 by('plan-session').textContent='Your planned shore time: '+clock(s.start)+'–'+clock(s.end)+'. Measured from now, not a driving estimate.';
 by('plan-park-name').textContent=park.name;by('plan-park-note').textContent=park.note;
 by('plan-park-link').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(park.name+', '+park.town+', MI');
 for(const k of ['west','east','span'])by('plan-'+k).textContent=result.state==='observed'?String(result[k].length):'—';
 const fits=result.windows.filter(w=>P.overlap(w,s)==='fits'),partial=result.windows.filter(w=>P.overlap(w,s)==='partial'),total=result.west.length+result.east.length;
 let answer=result.state==='unavailable'?'Recent reports unavailable. Check the camera or independent passage reports.':fits.length?fits.length+' experimental passage window'+(fits.length===1?' fits':'s fit')+' your planned shore time.':partial.length?'An experimental passage window overlaps part of your planned shore time.':result.windows.length?'No current experimental window overlaps your planned shore time.':result.span.length?'A vessel is reported near the center span. Check the camera now.':total?total+' recent approaching vessel report'+(total===1?'':'s')+'. A bridge passage time is not established.':'No qualifying approach or center-span reports. This does not mean the Straits are empty.';
 by('plan-answer').textContent=answer;
 box.replaceChildren();
 const labels={fits:'Entire experimental window fits your time',partial:'Part of experimental window overlaps your time',before:'Experimental window ends before you plan to arrive',after:'Experimental window starts after you plan to leave'};
 for(const w of result.windows){const row=node('article',undefined,'plan-window'),h=node('h3',w.name),b=node('button','Show vessel on map');b.type='button';b.dataset.planShip=w.mmsi;b.setAttribute('aria-label','Show on map: '+w.name);b.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('shipwatch:select',{detail:{mmsi:w.mmsi}})));row.append(h,node('p',clock(w.start)+'–'+clock(w.end)+' · '+w.direction),node('p',labels[P.overlap(w,s)]),node('p','Experimental, not calibrated · source '+w.source+' · position reported '+clock(w.seen)),b);box.append(row);}
 if(!result.windows.length)box.append(node('p',result.timing==='not-authorized'?'Passage timing is not enabled for the current source authorization. Observed positions remain available.':result.timing==='insufficient'?'No experimental window from the available fresh, consistent report pairs. Refresh after another distinct report.':'Use the independent camera or passage reports while live timing is unavailable.','note'));
 if(focused)([...box.querySelectorAll('button')].find(x=>x.dataset.planShip===focused)||shore).focus({preventScroll:true});
}
for(const e of [shore,delay,duration])e.addEventListener('change',()=>{if(saved&&!persist()){saved=false;updateSave();by('plan-save-note').textContent='Device storage is unavailable.';}render();});
save.addEventListener('click',()=>{try{if(saved){localStorage.removeItem(key);saved=false;by('plan-save-note').textContent='Saved preferences removed.';}else{saved=persist();by('plan-save-note').textContent=saved?'Only your shore and time preferences are saved on this device.':'Device storage is unavailable.';}}catch{by('plan-save-note').textContent='Device storage is unavailable.';}updateSave();});
document.addEventListener('shipwatch:update',e=>{if(e.detail?.site==='mackinac'){last=e.detail;render();}});
updateSave();render();
})();