/* Grounded natural-language intent. No model, network requests or unverified place inference.
 * Town reference coordinates copied from lib/mackinac-island/origins.js, Michigan rows only.
 * Hard filters are never derived from an embedding or a subjective description. */
(function(root){
'use strict';
const TOWNS=[["Mackinaw City",45.7839,-84.7278],["St. Ignace",45.8661,-84.7275],["Detroit",42.3314,-83.0458],["Ann Arbor",42.2808,-83.743],["Lansing",42.7325,-84.5555],["East Lansing",42.737,-84.4839],["Grand Rapids",42.9634,-85.6681],["Kalamazoo",42.2917,-85.5872],["Flint",43.0125,-83.6875],["Saginaw",43.4195,-83.9508],["Bay City",43.5945,-83.8889],["Midland",43.6156,-84.2472],["Traverse City",44.7631,-85.6206],["Petoskey",45.3736,-84.9553],["Cheboygan",45.6469,-84.4745],["Gaylord",45.0275,-84.6748],["Mount Pleasant",43.5978,-84.7675],["Alpena",45.0617,-83.4327],["Muskegon",43.2342,-86.2484],["Holland",42.7875,-86.1089],["Battle Creek",42.3212,-85.1797],["Jackson",42.2459,-84.4013],["Troy",42.6064,-83.1498],["Novi",42.4806,-83.4755],["Livonia",42.3684,-83.3527],["Warren",42.5145,-83.0147],["Sterling Heights",42.5803,-83.0302],["Dearborn",42.3223,-83.1763],["Port Huron",42.9709,-82.4249],["Frankenmuth",43.3317,-83.738],["Grayling",44.6614,-84.7148],["Cadillac",44.2519,-85.4012],["Ludington",43.9553,-86.4526],["Houghton Lake",44.3142,-84.7648],["Charlevoix",45.318,-85.2584],["Harbor Springs",45.4317,-84.992],["Marquette",46.5436,-87.3954],["Sault Ste. Marie",46.4953,-84.3453],["Escanaba",45.7453,-87.0646],["Houghton",47.1211,-88.5694],["Munising",46.4111,-86.6479],["Newberry",46.3547,-85.5096]];
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[\u2010-\u2015-]/g,' ').replace(/[^a-z0-9. ]/g,' ').replace(/\s+/g,' ').trim();
const words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12};
const includes=(q,s)=>(' '+q+' ').includes(' '+norm(s)+' ');
const number=v=>Object.hasOwn(words,v)?words[v]:Number(v);
const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const REGION_ALIASES=[
 ['western upper peninsula',['western upper peninsula','western up','western u.p.','western u p'],['up-west']],
 ['central upper peninsula',['central upper peninsula','central up','central u.p.','central u p'],['up-central']],
 ['eastern upper peninsula',['eastern upper peninsula','eastern up','eastern u.p.','eastern u p'],['up-east']],
 ['northeast lower peninsula',['northeast lower peninsula','northeastern michigan','northeast michigan','northeast lower'],['north-east']],
 ['northwest lower peninsula',['northwest lower peninsula','northwestern michigan','northwest michigan','northwest lower'],['north-west']],
 ['west central michigan',['west central michigan','west central lower peninsula'],['central-west']],
 ['east central michigan',['east central michigan','thumb'],['central-east']],
 ['southwest michigan',['southwest michigan','southwestern michigan'],['south-west']],
 ['southeast michigan',['southeast michigan','southeastern michigan'],['south-east']],
 ['upper peninsula',['upper peninsula','the up','the u.p.','the u p'],['up-west','up-central','up-east']],
 ['northern lower michigan',['northern michigan','northern lower michigan','northern lower peninsula','up north'],['north-west','north-east']],
 ['southern michigan',['southern michigan','southern lower peninsula'],['south-west','south-east']],
 ['central michigan',['central michigan','mid michigan'],['central-west','central-east']]
];
function shiftDate(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function parse(query,{rivers=[],today}={}){
 const raw=String(query||'').trim().slice(0,240),q=norm(raw),notes=[],problems=[],labels=[];
 const out={hours:null,regions:[],regionLabel:null,river:null,town:null,radiusMiles:null,date:null,time:null,parkingOnly:false,publicOnly:false,obstacles:null,notes,problems,labels};
 if(!q){problems.push('Describe the trip you want.');return out;}
 if(/\b(?:or|either)\b/.test(q))problems.push('Choose one alternative at a time; “or” searches are not supported.');
 if(/\b(?:not|avoid|except|excluding)\b.{0,15}\b(?:parking|public|michigan|river|grayling)\b/.test(q)||/\b(?:not|avoid|except|excluding)\s+(?:near\s+)?/.test(q)&&TOWNS.some(t=>includes(q,t[0])))problems.push('That exclusion is not supported; use one positive place or access requirement.');
 const durations=[...q.matchAll(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(?:hours?|hrs?|hr|h)\b/g)].map(m=>number(m[1]));
 const mins=[...q.matchAll(/\b(\d+)\s*(?:minutes?|mins?)\b/g)].map(m=>Number(m[1])/60);
 if(/\bhalf day\b/.test(q))durations.push(4);
 if(/\bfull day\b/.test(q))durations.push(8);
 const all=[...durations,...mins];
 if(all.length>1||/\b\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?)\b/i.test(raw)||/\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight)\s+(?:to|through|or)\s+(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight)\s+hours?\b/.test(q))problems.push('Use one paddling duration, not a range or combined units.');
 else if(all.length===1){if(all[0]<.5||all[0]>8)problems.push('Paddling time must be 30 minutes to 8 hours.');else{out.hours=all[0];labels.push('Up to '+out.hours+' h at the slower 2 mph estimate');}}
 const regionMatches=REGION_ALIASES.filter(r=>r[1].some(a=>includes(q,a)));
 // Prefer the specific regional phrase over a nested general region.
 if(regionMatches.length){const chosen=regionMatches[0];if(regionMatches.some(r=>!r[2].every(id=>chosen[2].includes(id))&&!chosen[2].every(id=>r[2].includes(id))))problems.push('Multiple regions named; choose one.');out.regions=chosen[2];out.regionLabel=chosen[0];labels.push(chosen[0]+(chosen[0]==='northern lower michigan'?' (Lower Peninsula; choose Upper Peninsula separately)':''));}
 const towns=TOWNS.filter(t=>includes(q,t[0])).sort((a,b)=>b[0].length-a[0].length);
 const near=/\b(?:near|close to)\b/.test(q)||/\b(?:around|within)\s+(?!\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|half\b)[a-z]/.test(q)||!!(towns.length&&/\bwithin \d+(?:\.\d+)? (?:mi|miles?)\b/.test(q));
 const town=towns[0];
 if(town&&near){
  const distinct=towns.filter(t=>!norm(town[0]).includes(norm(t[0])));
  if(distinct.length)problems.push('Multiple towns named; choose one.');
  const radius=q.match(/\bwithin (\d+(?:\.\d+)?) (?:mi|miles?)\b/);
  const n=radius?Number(radius[1]):25;
  if(n<=0||n>100)problems.push('Town radius must be greater than 0 and at most 100 miles.');
  out.town={name:town[0],lat:town[1],lon:town[2]};out.radiusMiles=n;labels.push('Put-in within '+n+' straight-line miles of '+town[0]);
 }else if(near)problems.push('Nearby place not recognized. Try a supported Michigan town such as Grayling, Gaylord, Cadillac or Marquette.');
 else if(town&&!/\b(?:river|creek)\b/.test(q))problems.push('Use “near '+town[0]+'” for a town search.');
 const riverMatches=rivers.filter(r=>includes(q,r)).sort((a,b)=>b.length-a.length);
 if(riverMatches.length){
  const picked=riverMatches[0],other=riverMatches.filter(r=>!norm(picked).includes(norm(r)));
  if(other.length)problems.push('Multiple rivers named; choose one.');
  out.river=picked;labels.push(picked);
 }else{
  const aliases=rivers.filter(r=>/\b(?:river|creek)\s*$/i.test(r)&&norm(r).replace(/\s+(?:river|creek)$/,'').length>=5&&includes(q,norm(r).replace(/\s+(?:river|creek)$/,''))).sort((a,b)=>b.length-a.length);
  if(aliases.length===1&&!town){out.river=aliases[0];labels.push(aliases[0]);}
  else if(aliases.length>1&&!town)problems.push('River name is ambiguous; use its full name.');
  else if(/\b(?:on|along|paddle)\s+(?:the\s+)?[a-z ]{2,40}\s+(?:river|creek)\b/.test(q)&&!town&&!out.regions.length)problems.push('Named river was not recognized in the mapped inventory.');
 }
 if(/\b(?:parking|park(?:ed|ing)? (?:my|the|a) car|two car shuttle|car shuttle)\b/.test(q)){
  if(/\b(?:free|overnight|trailer|guaranteed|reserved|no)\s+(?:car\s+)?parking\b/.test(q))problems.push('Free, overnight, trailer or guaranteed parking cannot be established by the car-space inventory.');
  else{out.parkingOnly=true;out.publicOnly=true;labels.push('Both endpoints listed public with DNR-reported car spaces (not availability)');}
 }
 if(/\bpublic (?:access|launch(?:es)?|put in|take out)\b/.test(q)){out.publicOnly=true;labels.push('Listed public access at both ends');}
 if(/\b(?:without|no|avoid)\s+(?:any\s+)?(?:recorded\s+|mapped\s+)?(?:dams?|weirs?|waterfalls?|obstacles?|hazards?|portages?)\b/.test(q)||/\bdam free\b/.test(q)){
  out.obstacles='none-recorded';labels.push('No recorded dams, weirs or waterfalls; unknown obstacle coverage excluded');notes.push('This is not a guarantee of an unobstructed river or no portages.');
 }
 if(/\b(?:safe|safest|beginner|easy|family friendly|kid friendly|calm|gentle|flatwater|no rapids|whitewater|swimming)\b/.test(q))notes.push('Difficulty, rapids and safety are not rated; these requests cannot be verified.');
 if(/\b(?:scenic|beautiful|wilderness|remote|quiet|secluded|uncrowded|wild|forest|wooded|peaceful|solitude|nature)\b/.test(q))notes.push('Scenery, remoteness and crowd levels are not measured; not used as filters or rankings.');
 if(/\b(?:no rain|dry|sunny|warm|low wind|good weather|best weather)\b/.test(q))notes.push('Use the endpoint weather comparison on the returned trips; weather is not guaranteed or used as a hard filter.');
 if(today&&/^\d{4}-\d{2}-\d{2}$/.test(today)){
  const iso=raw.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if(iso){const d=new Date(iso[0]+'T12:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==iso[0]||iso[0]<today)problems.push('Choose a valid future or current date.');else out.date=iso[0];}
  else if(/\btomorrow\b/.test(q))out.date=shiftDate(today,1);
  else if(/\btoday\b/.test(q))out.date=today;
  else{const days=weekdays.filter(d=>includes(q,d));if(days.length>1)problems.push('Choose one departure date.');else if(days.length===1){const dow=new Date(today+'T12:00:00Z').getUTCDay(),target=weekdays.indexOf(days[0]);let delta=(target-dow+7)%7;if(delta===0&&includes(q,'next '+days[0]))delta=7;out.date=shiftDate(today,delta);}else if(/\b(?:weekend|next week|next month|christmas|summer|spring|fall|autumn|winter)\b/.test(q))notes.push('Choose the exact paddling date in the date control.');}
 }
 if(out.date)labels.push('Departure date '+out.date);
 const clock=raw.match(/\b(?:at|leave at|launch at|start at)\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/i);
 if(clock){let h=Number(clock[1]),m=Number(clock[2]||0);if(h<1||h>12||m>59)problems.push('Invalid departure time.');else{h=h%12+(/^p/i.test(clock[3])?12:0);out.time=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');labels.push('Launch '+out.time+' Eastern');}}
 if(/\b(?:round trip|loop|overnight|multi day|camping|canoe camping|upstream|out and back)\b/.test(q))problems.push('This planner currently covers downstream day floats, not loops or overnight expeditions.');
 if(!labels.length&&!problems.length)problems.push('No supported trip constraints recognized. Try a time, region, river, town, or parking requirement.');
 return out;
}
function match(item,intent,distanceKm){
 if(!intent)return true;
 if(intent.regions.length&&!intent.regions.includes(item.region))return false;
 if(intent.river&&item.river!==intent.river)return false;
 if(intent.parkingOnly&&!item.logistics.bothCars)return false;
 if(intent.publicOnly&&(item.from.publicAccess!=='yes'||item.to.publicAccess!=='yes'))return false;
 if(intent.obstacles==='none-recorded'&&item.hazards!==0)return false;
 if(intent.hours!==null&&item.miles/2>intent.hours)return false;
 if(intent.town){if(!Number.isFinite(item.from.lat)||!Number.isFinite(item.from.lon))return false;const mi=distanceKm([item.from.lat,item.from.lon],[intent.town.lat,intent.town.lon])/1.609344;if(!Number.isFinite(mi)||mi>intent.radiusMiles)return false;}
 return true;
}
const api={parse,match,TOWNS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PaddleTripIntent=api;
})(typeof window!=='undefined'?window:globalThis);
