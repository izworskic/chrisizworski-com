// Same-day Nub’s Nob pilot. The API knows the lift hours and daylight.
// The skier's plan is local to this page and never goes into a request.
(function(){
'use strict';
const minute=60000, zone='America/Detroit';
const stamp=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
function day(ms){
  const p=Object.fromEntries(stamp.formatToParts(ms).map(x=>[x.type,x.value]));
  return [p.year,p.month,p.day].join('-');
}
const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'});
const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
const reportUrl='https://www.nubsnob.com/conditions-tables/';
const time=value=>{
  const m=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m?(+m[1]*60+Number(m[2]))*minute:NaN;
};

function evaluate(official,now,plan={}){
  const w=official?.liftWindow;
  const hold={status:'unknown'};
  if(official?.url!==reportUrl||w?.version!==1||!Number.isSafeInteger(now)||now<=0||now>=4102444800000||
     !Number.isSafeInteger(w.checkedMs)||w.checkedMs<=0||w.checkedMs!==Date.parse(official.checkedAt)||
     w.checkedMs>now||w.expiresMs!==w.checkedMs+60*minute||day(w.checkedMs)!==w.date)return hold;
  if(now>=w.expiresMs||day(now)!==w.date)return {status:'expired'};
  if(official.reportUpdatedAt!==w.date)return hold;
  if(w.status==='zero'&&official.status==='CLOSED_PER_OPERATOR'&&official.lifts?.open===0)return {status:'zero'};
  if(official.status!=='OPEN_PER_OPERATOR'||official.lifts?.open!==2||
     !Number.isInteger(official.trails?.open)||official.trails.open<=0)return hold;
  const h=w.hours;
  if(!h||![h.startMs,h.endMs].every(ms=>Number.isSafeInteger(ms)&&ms>0&&ms<4102444800000&&day(ms)===w.date)||
     h.startMs>=h.endMs)return hold;
  if(w.status==='elapsed'&&Number.isSafeInteger(w.endMs)&&w.endMs>h.startMs&&w.endMs<=h.endMs&&now>=w.endMs)return {status:'elapsed'};
  if(w.status!=='published'||!Number.isSafeInteger(w.startMs)||!Number.isSafeInteger(w.endMs)||
     w.startMs<Math.max(h.startMs,w.checkedMs)||w.endMs>h.endMs||w.endMs<=w.startMs||
     w.limit!==(w.endMs===h.endMs?'lifts':'daylight'))return hold;
  if(now>=w.endMs)return {status:'elapsed'};

  // The reader withholds shifts on days that skip or repeat a local hour.
  const midnight=Math.floor(now/minute)*minute-time(parts.format(now));
  const {arrival='',home='',travel='',goal=120}=plan;
  const arrivalMs=arrival===''?now:midnight+time(arrival);
  const returnMs=home===''?Infinity:midnight+time(home)-Number(travel)*minute;
  if(plan.invalid||![60,90,120,180,240].includes(goal)||!Number.isFinite(arrivalMs)||
     (home===''&&travel!=='')||(home!==''&&(!/^\d{1,3}$/.test(travel)||!Number.isFinite(returnMs))))
    return {status:'input'};
  const startMs=Math.max(now,w.startMs,arrivalMs);
  const endMs=Math.min(w.endMs,returnMs);
  const available=Math.max(0,Math.floor((endMs-startMs)/minute));
  return {status:available>=goal?'fits':'short',available,goal,startMs,endMs,
    limit:returnMs<w.endMs?'return':w.limit,latestMs:endMs-goal*minute};
}

if(typeof module==='object'&&module.exports){module.exports={evaluate};return;}
const root=document.querySelector('[data-resort="nubs-nob"] #lift-window');
if(!root)return;
const get=id=>root.querySelector('#lift-'+id);
const duration=n=>[n>=60?Math.floor(n/60)+'h':'',n%60?n%60+'m':''].filter(Boolean).join(' ')||'0m';
const reasons={unknown:'Today’s lift hours are unconfirmed.',expired:'The lift check has expired.',
  zero:'The resort reported zero lifts today.',elapsed:'Today’s reported daylight window has ended.',
  input:'Enter both a home deadline and minutes to get back, or leave both blank.'};
const limits={return:'your trip home',daylight:'sunset',lifts:'posted lift hours'};
let official,timer;
function update(){
  clearTimeout(timer);
  const now=Date.now(), w=official?.liftWindow;
  const fields=['arrival','home','travel','goal'].map(get);
  const [arrival,home,travel,goal]=fields;
  const result=evaluate(official,now,{arrival:arrival.value,home:home.value,travel:travel.value,
    goal:Number(goal.value),invalid:fields.some(field=>!field.validity.valid)});
  const {status,available,limit,endMs,latestMs}=result;
  const planning=['fits','short','input'].includes(status);
  get('plan').hidden=!planning;
  get('retry').hidden=planning;
  let headline=reasons[status],detail='';
  if(status==='fits'||status==='short'){
    headline=available?'Up to '+duration(available)+' on the slopes':'This trip leaves less than a minute to ski';
    const cutoff=clock.format(endMs);
    const target=duration(result.goal);
    detail=status==='fits'?'Be ready by '+clock.format(latestMs)+' for '+target+'. ':
      duration(result.goal-available)+' short of your '+target+' goal. ';
    detail+=available?'Finish by '+cutoff+' for '+limits[limit]+'.':
      limit==='return'?'Check the time you need to get home.':'Your start is too late for '+limits[limit]+'.';
  }
  const answer=get('answer');
  const message=[headline,detail].filter(Boolean).join(' · ');
  if(answer.textContent!==message)answer.textContent=message;
  get('source').textContent=(planning||status==='elapsed')&&w?.hours?
    'Green and Purple · '+clock.format(w.hours.startMs)+' – '+clock.format(w.hours.endMs)+
    ' ET · Report dated '+w.date+' · Checked '+clock.format(w.checkedMs)+' ET.':
    status==='zero'?'Report dated '+w.date+' · Checked '+clock.format(w.checkedMs)+' ET.':
      'A lift count alone can’t tell you how much time you have.';
  if(planning||status==='zero'||status==='elapsed'){
    // The first millisecond after an exact fit is already short.
    const rollover=available>0?endMs-available*minute+1:Infinity;
    const next=Math.min(w.expiresMs,Math.floor(now/minute)*minute+minute,
      status==='elapsed'?Infinity:(w.endMs??Infinity),rollover);
    timer=setTimeout(update,Math.max(1,next-now));
  }
}
function receive(value){official=value;update();}
document.addEventListener('michigan-ski:data',event=>{
  const rows=event.detail?.resorts?.filter(r=>r.slug==='nubs-nob');
  receive(rows?.length===1?rows[0].official:null);
});
document.addEventListener('michigan-ski:error',()=>receive(null));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
window.addEventListener('pageshow',event=>{if(event.persisted)update();});
get('plan').addEventListener('input',update);
get('reset').addEventListener('click',()=>{
  for(const key of ['arrival','home','travel'])get(key).value='';
  get('goal').value='120';
  update();
});
get('retry').addEventListener('click',()=>location.reload());
})();
