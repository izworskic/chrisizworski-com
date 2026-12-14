(function(){
'use strict';
const E=window.PortWatchPrototype,M=window.VisitorMapLinks;if(!E)return;
const $=id=>document.getElementById(id),scenario=$('scenario');
const localClock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',dateStyle:'medium',timeStyle:'short'});
function renderList(id,rows){
 const list=$(id);list.replaceChildren();
 if(!rows.length){const li=document.createElement('li');li.textContent='No qualifying example reports in this group.';list.append(li);return;}
 for(const v of rows){const li=document.createElement('li'),name=document.createElement('strong'),info=document.createElement('small');
  name.textContent=v.name;const motion=v.motion==='moving'?'Reported moving':v.motion==='low-reported-speed'?'Low reported speed':'Motion unknown';
  info.textContent=motion+' · Destination: '+(v.destination||'not reported')+' · Example report '+localClock.format(new Date(v.seen));
  li.append(name,info);list.append(li);
 }
}
function render(){
 const now=Date.now(),r=E.evaluate(E.sample(scenario.value,now),E.THUNDER_BAY,now);
 const summary=r.state==='unavailable'?['Ship reports unavailable','Use the port authority vessel page or plan a public waterfront visit.']:r.state==='stale'?['Recent ship reports not available','Old reports are withheld; this does not establish an empty harbor.']:r.local.length?[r.local.length+' example ship reports within the broad port area','Public waterfront viewing may be of interest; these examples do not establish berth, visibility or arrival time.']:r.destinations.length?[r.destinations.length+' example destination reports outside the port area','A reported destination alone does not establish arrival or a time to go.']:['No qualifying example reports','A lack of reports is not evidence that no vessels are present.'];
 $('answer').textContent=summary[0];$('detail').textContent=summary[1];
 $('time').textContent=r.checkedAt?'Synthetic snapshot: '+localClock.format(new Date(r.checkedAt))+' Thunder Bay time':'No current synthetic snapshot.';
 $('local-count').textContent='('+r.local.length+')';$('remote-count').textContent='('+r.destinations.length+')';renderList('local-list',r.local);renderList('remote-list',r.destinations);
}
if(M){$('park-map').href=M.placeSearch({role:'public-place',query:"Lorne Allard Fisherman's Park, Thunder Bay, Ontario, Canada"});$('marina-map').href=M.placeSearch({role:'public-place',query:"Prince Arthur's Landing, Thunder Bay, Ontario, Canada"});}
scenario.addEventListener('change',render);render();
})();
