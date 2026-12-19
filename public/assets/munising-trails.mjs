// Parking evidence reviewed 2026-12-18. Trail uses documented by NPS and
// Valley Spur are route facts only. Access and grooming require a new check.
import {day, miles, readings, stamp, offset} from './winter-trip-core.mjs';

const park = 'https://www.nps.gov/places/';
const club = 'https://valleyspur.org/';
const xc = ['Valley Spur ski report','https://xcski.chrisizworski.com/trails/valleyspur/'];
const maps = 'https://www.google.com/maps/search/?api=1&query=';
export const lots = [
  {
    id:'east', area:'snowshoe-stop-1', name:'E. City Limits Road', place:'Pictured Rocks',
    sports:['classic','shoe'],
    note:'Pass the main H-58 entrance. Park on the left near the end of E. City Limits Road. Walk a few hundred yards farther to the 2.65-mile snowshoe loop. Keep snowshoes off the ski tracks.',
    links:[['NPS ski access',park+'munising-ski-area.htm'],['Snowshoe map & walk',park+'snowshoe-trail-piro.htm'],['Park conditions','https://www.nps.gov/piro/planyourvisit/conditions.htm']]
  },
  {
    id:'lodge', area:'xc-valleyspur', name:'Main lodge lot', place:'Valley Spur',
    sports:['classic','skate','shoe'],
    note:'Look for the lodge on M-94. The Snowman snowshoe trail starts to its left. Valley Spur lists both skate and classic skiing here.',
    links:[['Valley Spur parking',club],['Snowman trail',club+'snowshoe/'],xc,['Call the lodge','tel:+19063874918']]
  },
  {
    id:'upper', area:'xc-valleyspur', name:'Upper lot', place:'Valley Spur',
    sports:['classic','skate','bike'],
    note:'Start together at the upper lot. The skier can reach the flatter W and Y trails here. Ask the lodge which snow bike trails are in use today.',
    links:[['Valley Spur parking',club],xc,['Call the lodge','tel:+19063874918']]
  }
];

export function matchLots(ski, partner, excluded=[]) {
  if (!['classic','skate'].includes(ski) || !['shoe','bike'].includes(partner)) return [];
  return lots.filter(lot=>!excluded.includes(lot.id) &&
    lot.sports.includes(ski) && lot.sports.includes(partner));
}

const minutes = time => typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  ? Number(time.slice(0,2))*60 + Number(time.slice(3)) : NaN;

export function returnPlan(start, leave, ski, other) {
  const from=minutes(start), by=minutes(leave);
  if (!(by>from)) return {issue:'Choose a departure later than your start on the same day.'};
  if (![ski,other].every(n=>Number.isInteger(n) && n>0))
    return {issue:'Enter whole minutes for both people, including the walk back.'};
  const back=from+Math.max(ski,other);
  if (back>=1440) return {issue:'Both trips must end before midnight. Check the start and durations.'};
  return {from,by,back,returns:[from+ski,from+other],slack:by-back};
}

const clock = n => (Math.floor(n/60)%12||12)+':'+String(n%60).padStart(2,'0')+(n<720?' am':' pm');

export function nearbyReport(catalog,area,packet,now) {
  const point=Array.isArray(catalog) && catalog.find(p=>p?.id===area);
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
  const {reports}=readings(null,packet,now);
  const eligible=reports.filter(r=>r.name.trim() && miles(point,r)<=20);
  eligible.sort((a,b)=>Date.parse(b.time)-Date.parse(a.time) || miles(point,a)-miles(point,b));
  const report=eligible[0];
  return report ? {...report,distance:Math.round(miles(point,report))} : null;
}

export function reportAdvice(note,report,now) {
  const today=day(now);
  if (!note) return 'Check the latest ski update and confirm both routes and parking with the operator.';
  if (!/^\d{4}-\d\d-\d\d$/.test(note) || !Number.isFinite(Date.parse(note)) ||
      offset(note,0)!==note || note>today) return 'Check the date on the ski update. Use today or an earlier date in Munising.';
  const old=note<today?'That ski update predates today. ':'';
  if (report && day(Date.parse(report.time))>note)
    return old+'A nearby report is dated later. Ask about grooming again. The snowfall may have started before the update.';
  if (report && day(Date.parse(report.time))===note)
    return old+'Both dates match. Their order is unknown. Ask when the trails were last groomed.';
  return old+'Confirm current grooming and parking directly. The report cannot establish what changed on the trail.';
}

async function getJSON(url,signal) {
  const response=await fetch(url,{signal});
  if (!response.ok) throw Error('No report');
  return response.json();
}

export function mount(root) {
  const get=id=>root.querySelector('#mp-'+id);
  const form=get('form');
  const excluded=new Set();
  let lot, preference, edited=false, packet, catalog, pending, expiry;
  const focusResult=()=>get('lot').focus();

  function renderTime() {
    const ski=get('ski-min').valueAsNumber, second=get('other-min').valueAsNumber;
    const plan=returnPlan(get('start').value,get('leave').value,ski,second);
    const other=get('partner').value==='shoe'?'Snowshoe':'Snow bike';
    get('other-label').textContent=other+' minutes';
    get('example').textContent=edited?'Your estimates · check for this lot':'Example times · edit for your routes';
    get('bars').hidden=Boolean(plan.issue);
    get('time').textContent=plan.issue||'Both back by '+clock(plan.back);
    get('margin').textContent='';
    get('timeline').classList.toggle('mp-late',plan.slack<0);
    if (plan.issue) return;
    const {from,back,returns,slack,by}=plan;
    const span=Math.max(back,by)-from;
    for (const [i,n] of returns.entries()) {
      get('line'+i).style.width=((n-from)/span*100)+'%';
      get('end'+i).textContent=(i===0?'Ski':other)+' · '+clock(n);
    }
    get('deadline').style.left=((by-from)/span*100)+'%';
    const over=returns.map(t=>t-by);
    const cuts=['ski',other.toLowerCase()].flatMap((name,i)=>over[i]>0 ?
      [name+' outing by '+over[i]+' min']:[]);
    get('margin').textContent=slack<0 ? 'Late for '+clock(by)+'. Shorten the '+cuts.join(' and the ')+'.' :
      slack===0 ? 'Right at departure. No spare time.' : slack+' min left before you leave at '+clock(by)+'.';
  }

  function showReport() {
    if (!lot) return;
    const now=Date.now();
    const r=nearbyReport(catalog,lot.area,packet,now);
    get('note').max=day(now);
    get('advice').textContent=reportAdvice(get('note').value,r,now);
    get('report').textContent=pending?'Checking nearby reports…':r?
      'NWS · '+r.name+' · '+r.amount+'″ snowfall reported '+stamp(r.time)+'. About '+r.distance+' mi from the trail area. Totals cover different periods.':
      packet===undefined?'No snow report checked yet.':'No recent measured report verified within 20 miles. Snowfall is unknown here.';
    clearTimeout(expiry);
    if (r) expiry=setTimeout(showReport,Math.max(1,Math.min(60000,
      Date.parse(packet.generatedAt)+10800000-now,Date.parse(r.time)+86400000-now)));
  }

  async function checkSnow() {
    pending?.abort();
    const controller=pending=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    get('check').disabled=true;
    showReport();
    try {
      const results=await Promise.all(['/assets/winter-trip-catalog.json','/api/michigan-snow-totals']
        .map(url=>getJSON(url,controller.signal)));
      if (pending===controller) [catalog,packet]=results;
    } catch {
      if (pending===controller) packet=null;
    } finally {
      clearTimeout(timer);
      if (pending===controller) {
        pending=null;
        get('check').disabled=false;
        showReport();
      }
    }
  }

  function renderLot() {
    const ski=get('ski').value, partner=get('partner').value;
    const options=matchLots(ski,partner,[...excluded]);
    const next=options.find(x=>x.id===preference)||options[0];
    if (lot?.id!==next?.id) {
      pending?.abort();
      pending=null;
      clearTimeout(expiry);
      get('check').disabled=false;
      get('note').value='';
      packet=undefined;
    }
    lot=next;
    const alternative=options.find(x=>x!==lot);
    get('where').textContent=lot?lot.place+' · check access':'No remaining match';
    get('lot').textContent=lot?.name||'Check the lots before leaving';
    get('rule').textContent=partner==='bike'?'Valley Spur specifies the upper lot for snow bikes. The main lot lists mountain biking.':
      ski==='skate'?'Pictured Rocks allows classic skiing only. Skate skiers need a different start.':
      'Ski and snowshoe from the same lot on separate trails.';
    get('directions').textContent=lot?.note||'Confirm which lot serves both activities with the operator, or change the pairing. No meeting time is shown.';
    get('other').hidden=!alternative;
    get('other').textContent=alternative?'Try '+alternative.place+' · '+alternative.name:'';
    get('skip').hidden=!lot;
    get('restore').hidden=!excluded.size;
    get('plan').hidden=!lot;
    get('links').replaceChildren();
    const links=lot?[...lot.links]:[['Valley Spur',club],['NPS ski access',park+'munising-ski-area.htm']];
    // Area orientation only. The Valley Spur lodge is not the upper lot.
    if (lot && lot.id!=='upper') {
      const place=lot.id==='east'?'East City Limits Road, Munising, MI':'Valley Spur Lodge, Munising, MI';
      links.push(['View in Google Maps · '+(lot.id==='east'?'road':'lodge'),maps+encodeURIComponent(place)]);
    }
    for (const [label,url] of links) {
      const link=document.createElement('a');
      link.href=url;
      link.textContent=label;
      get('links').append(link);
    }
    if (lot) { renderTime(); showReport(); }
  }

  get('other').onclick=()=>{
    preference=matchLots(get('ski').value,get('partner').value,[...excluded]).find(x=>x!==lot)?.id;
    renderLot(); focusResult();
  };
  get('skip').onclick=()=>{ if (lot) excluded.add(lot.id); renderLot(); focusResult(); };
  get('restore').onclick=()=>{ excluded.clear(); preference=null; renderLot(); focusResult(); };
  for (const field of ['ski','partner']) get(field).onchange=()=>{ preference=null; renderLot(); };
  for (const field of ['start','leave','ski-min','other-min'])
    get(field).oninput=()=>{ edited=true; renderTime(); };
  get('note').onchange=showReport;
  get('check').onclick=checkSnow;
  form.onsubmit=e=>e.preventDefault();
  root.ontoggle=()=>{ if(root.open) showReport(); };
  window.addEventListener('pageshow',()=>{ if(root.open) renderLot(); });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden && root.open) showReport(); });
  renderLot();
  get('static').hidden=true;
  form.hidden=false;
}

if (typeof document!=='undefined') {
  const root=document.getElementById('munising');
  if (root) {
    mount(root);
    const reveal=()=>{
      if(location.hash==='#munising') {root.open=true; root.scrollIntoView({block:'start'});}
    };
    reveal();
    window.addEventListener('hashchange',reveal);
  }
}
