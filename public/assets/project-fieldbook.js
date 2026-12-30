(() => {
'use strict';
// All dates are local labels, calculated in a fixed offset to avoid device-time-zone drift.
const planner = (() => {
  const fields = {}, run = {};
  const day = 86400000, minute = 60000;
  const number = n => Number(n.toFixed(2)).toLocaleString('en-US',{maximumFractionDigits:2});
  const duration = t => {
    t = Math.round(t);
    return t<60 ? t+' min' : Math.floor(t/60)+' hr'+(t%60 ? ' '+t%60+' min':'');
  };
  const display = (d,clock=false) => new Date(d).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC',...(clock?{hour:'numeric',minute:'2-digit'}:{})});
  const register = (m,labels,examples,help,fn) => {
    fields[m]={inputs:labels.map(([label,type='number',min=0,max=100000,step='any'])=>({label,type,min,max,step})),examples,help};
    run[m]=fn;
  };
  const date = l => [l,'date'], stamp=l=>[l,'datetime-local'], whole=(l,min=0,max=100000)=>[l,'number',min,max,1], minutes=l=>whole(l+' (min)',0,1440);
  const same='Use one local time zone and include the date after midnight. These are clock times without a daylight saving adjustment.';
  const ex='2027-05-24', t='2027-05-24T14:30', u='2027-05-24T15:20';
  const compare=(a,b)=>'Route A takes '+duration(a)+'. Route B takes '+duration(b)+'. '+(a===b?'The totals match.':'Route '+(a<b?'A':'B')+' saves '+duration(Math.abs(a-b))+' on these estimates.');
  register('tomatoes',[date('Outdoor transplant date')],[ex],'Typical days from transplant in the variety guide. Cool weather can delay the first ripe fruit.',a=>'Stupice · '+display(a+52*day)+' – '+display(a+60*day)+'\nCherokee Purple · around '+display(a+80*day)+'\nPink Brandywine · '+display(a+80*day)+' – '+display(a+100*day));
  register('sow',[date('Tentative transplant day')],[ex],'This indoor starting range counts back 56 to 42 days. Recheck the garden before planting out.',a=>'Sow indoors between '+display(a-56*day)+' and '+display(a-42*day)+'.');
  register('maturity',[date('Transplant day'),whole('Packet days from transplant',1,730)],[ex,70],'Use only packets that count from transplant. Fruit color and local weather can change picking time.',(a,b)=>'Estimated maturity around '+display(a+b*day)+'.');
  for (const m of ['watch','ferry']){
    register(m,[stamp(m==='watch'?'Estimated passage':'Required check-in'),minutes('Drive'),minutes(m==='watch'?'Parking and walking':'Parking and unloading'),minutes('Extra time')],[t,35,10,15],same+' Recheck the original source for changes.',(a,b,c,d)=>'Leave by '+display(a-(b+c+d)*minute,true)+'.\nAllow '+duration(b+c+d)+' in all, including your '+duration(d)+' buffer.');
  }
  register('border',[minutes('A · drive excluding wait'),minutes('A · border wait'),minutes('B · drive excluding wait'),minutes('B · border wait')],[32,20,45,4],'Count driving on both sides. Leave a wait blank if unknown. Check route availability separately.',(a,b,c,d)=>compare(a+b,c+d));
  register('drive',[minutes('A · drive via bridge'),minutes('B · alternate drive')],[32,59],'Use current estimates for the same endpoints. A shorter time does not establish access.',compare);
  register('age',[stamp('Report time'),stamp('Time you checked')],[t,u],same+' Age alone cannot establish current conditions.',(a,b)=>b<a?'The report comes after your check. Confirm the dates and time zone.':'The report was '+duration((b-a)/minute)+' old at the time of your check.');
  register('days',[date('First recorded date'),date('Date to compare')],[ex,'2027-05-30'],'Count whole calendar days from the first date. An observation only establishes what was seen then.',(a,b)=>b<a?'Put the earlier date first.':(b-a)/day+' calendar '+(b-a===day?'day':'days')+' between dates.');
  register('years',[whole('First year',1000,2200),whole('Second year',1000,2200)],[1896,1968],'Compare calendar years. Check full dates if the exact anniversary matters.',(a,b)=>Math.abs(a-b)+' calendar '+(Math.abs(a-b)===1?'year':'years')+' apart.');
  register('odds',[['First estimate (%)','number',0,100],['Second estimate (%)','number',0,100]],[45,60],'Compare the same event definition. This measures the gap between two estimates.',(a,b)=>a===b?'The estimates match.':'The second estimate is '+number(Math.abs(b-a))+' percentage '+(Math.abs(b-a)===1?'point':'points')+(b>a?' higher.':' lower.'));
  for (const m of ['snow','depth']) {
    register(m,[['First reading (in)'],['Second reading (in)']],[5.5,3],m==='snow'?'Use snowfall for the same accumulation period.':'Use depth on the ground for the same observation date.',(a,b)=>a===b?'The readings match.':'The second reading is '+number(Math.abs(b-a))+' in '+(b>a?'greater.':'less.'));
  }
  register('germ',[whole('Seeds tested',1),whole('Seeds that sprouted')],[20,17],'Test a sample from one lot under the same conditions. A small sample can vary.',(a,b)=>b>a?'Sprouts cannot outnumber seeds tested.':number(b/a*100)+'% sprouted. '+(a-b)+' of '+a+' did not sprout in this test.');
  register('sap',[['Collection (US gal)'],whole('Working taps',1)],[12,8],'Use one collection interval and count only the taps included in the batch.',(a,b)=>number(a/b)+' gallons per tap for this collection.');
  for(const m of ['birds','deer']) {
    register(m,[whole('First count'),whole('First visit (min)',1,1440),whole('Second count'),whole('Second visit (min)',1,1440)],[8,30,12,60],'Use the same species and counting method. This compares observation rates only.',(a,b,c,d)=>'First visit · '+number(60*a/b)+' per hour\nSecond visit · '+number(60*c/d)+' per hour');
  }
  register('pace',[['Loop distance (mi)','number',0.01,200],['Moving speed (mph)','number',0.1,50],minutes('Stops')],[4.5,3,15],'Use your own pace on comparable terrain. Route conditions can add time.',(a,b,c)=>duration(Math.ceil(a/b*60)+c)+' including '+duration(c)+' for stops.');
  register('float',[minutes('Estimated time afloat'),minutes('Shuttle'),minutes('Breaks and carries')],[180,50,35],'Sum the estimates from your river plan. Check current conditions and access separately.',(a,b,c)=>duration(a+b+c)+' total. '+duration(b+c)+' of that is off the water.');
  register('tour',[['Route length (mi)','number',0.1,20000],whole('Trip days',1,365),whole('Days without driving',0,365)],[1300,10,2],'Include detours in total mileage. This is an average, so check individual days separately.',(a,b,c)=>b<=c?'Allow at least one driving day.':number(a/(b-c))+' miles per driving day over '+(b-c)+' driving '+(b-c===1?'day.':'days.'));
  register('carry',[['One-way trail total (mi)','number',0.01,200],whole('Loads per person',1,10)],[0.5,2],'Each load adds one loaded walk. All but the final load also require a return walk. Use one paddler’s route.',(a,b)=>number(a*(2*b-1))+' miles on foot per person.\n'+number(a*b)+' mi loaded and '+number(a*(b-1))+' mi returning empty.');
  register('stop',[minutes('Drive in'),minutes('Time on site'),minutes('Drive back')],[15,35,20],'Enter both driving legs separately. Include parking and the walk in your time on site.',(a,b,c)=>duration(a+b+c)+' for this stop, including '+duration(a+c)+' on the road.');
  register('overlap',[stamp('Event starts'),stamp('Event ends'),stamp('You’re available from'),stamp('You’re available until')],[t,u,'2027-05-24T15:00','2027-05-24T16:00'],same,(a,b,c,d)=>{
    if(b<=a||d<=c)return 'Check each end time and date. Both windows need to run forward.';
    const l=Math.max(a,c), r=Math.min(b,d);
    return r<=l?'The two windows do not overlap.':duration((r-l)/minute)+' in common.\n'+display(l,true)+' to '+display(r,true)+'.';
  });
  for(const [m,one,two,detail] of [['connect','Arrival','Boarding cutoff','between arrival and boarding cutoff, before any transfer time'],['interval','Cold period begins','Cold period ends','in this selected period. Outdoor temperatures cannot establish whether a pipe is frozen'],['evening','Finish work','Local sunset','from finishing work to sunset']]){
    register(m,[stamp(one),stamp(two)],[t,u],same,(a,b)=>b<a?(m==='connect'?'Arrival is after the cutoff. Verify alternatives with the airline.':m==='evening'?'Sunset is before your finish time. Check the dates.':'The end comes before the start. Check both dates.'):duration((b-a)/minute)+' '+detail+'.');
  }
  function solve(m,raw){
    let f=fields[m].inputs,values=[];
    if(raw.length!==f.length || raw.some(a=>a===null||a===undefined||String(a).trim()===''))return 'Enter all the values to see the result.';
    for (let i=0;i<f.length;i++){
      const x=f[i],v=String(raw[i]).trim();
      if(x.type==='number'){
        const n=Number(v);
        if (!Number.isFinite(n)||n<x.min||n>x.max||x.step===1&&!Number.isInteger(n)) return 'Check '+x.label+'. Enter '+(x.step===1?'a whole number':'a value')+' from '+x.min+' to '+x.max+'.';
        values.push(n);
      }else{
        const iso=v+(x.type==='date'?'T00:00':'')+':00.000Z',n=Date.parse(iso);
        if(!Number.isFinite(n)||new Date(n).toISOString()!==iso||+v.slice(0,4)<1000||+v.slice(0,4)>9998)return 'Check '+x.label+' and use a complete date.';
        values.push(n);
      }
    }
    return run[m](...values);
  }
  return {fields,solve};
})();
  if (typeof module!=='undefined' && module.exports) module.exports=planner;
  if (typeof document==='undefined') return;
  // A planner can be loaded directly without opening the project index.
  function comparison(root){
    const plans=Array.from(root.querySelectorAll('[data-scenario]'));
    const heading=root.querySelector('[data-state]');
    const note=root.querySelector('[data-example]');
    const restart=root.querySelector('[data-restart]');
    const restore=root.querySelector('[data-restore]');
    const confirm=root.querySelector('[data-confirm]');
    const first=plans[0].querySelector('input');
    const all=Array.from(root.querySelectorAll('[data-scenario] input'));
    const mode=root.dataset.mode;
    let editing=false;
    function update(){
      const isBlank=all.every(el=>el.value===''&&!el.validity.badInput);
      note.hidden=editing;
      heading.textContent=editing?'Your comparison':'Worked example';
      restart.hidden=editing&&isBlank;
      restore.hidden=!editing;
      restart.textContent=editing?'Clear numbers':'Use my numbers';
      for(const plan of plans){
        const inputs=Array.from(plan.querySelectorAll('input'));
        const output=plan.querySelector('output');
        const complete=inputs.every(el=>el.value!==''&&el.validity.valid);
        const invalid=inputs.find(el=>!el.validity.valid);
        const text=invalid?'Check '+invalid.dataset.label+' and its allowed range.':planner.solve(mode,inputs.map(el=>el.value));
        output.textContent=text;
        plan.querySelector('[data-output-label]').textContent=!editing?'Example result':complete?'Calculation':'Your numbers';
        plan.querySelector('[data-scenario-title]').textContent=editing?'Plan '+plan.dataset.scenario:plan.dataset.caption;
      }
      root.querySelector('[data-example-hint]').hidden=editing;
      root.querySelector('[data-mixed]').hidden=!editing||!all.some(el=>el.dataset.sample==='yes'&&el.value!=='');
    }
    function setForm(useExamples){
      editing=!useExamples;
      for (const input of all){
        input.value=useExamples?input.defaultValue:'';
        input.dataset.sample=useExamples?'yes':'no';
      }
      confirm.hidden=true;
      update();
      first.focus({preventScroll:true});
    }
    function change(event){
      if(!all.includes(event.target))return;
      editing=true;
      event.target.dataset.sample='no';
      confirm.hidden=true;
      update();
    }
    root.addEventListener('input',change);
    root.addEventListener('change',change);
    function reset(example){
      if(!editing||!all.some(el=>el.value!==''||el.validity.badInput))return setForm(example);
      confirm.hidden=false;
      confirm.querySelector('span').textContent=example?'Replace both plans with the examples?':'Clear both sets of numbers?';
      const apply=confirm.querySelector('[data-yes]');
      apply.textContent=example?'Restore both':'Clear both';
      apply.onclick=()=>setForm(example);
      const cancel=confirm.querySelector('[data-no]');
      cancel.onclick=()=>{confirm.hidden=true;(example?restore:restart).focus()};
      cancel.focus();
    }
    restart.onclick=()=>reset(false);
    restore.onclick=()=>reset(true);
    root.querySelector('[data-print]').onclick=()=>window.print();
    for(const input of all){
      input.readOnly=false;
      input.dataset.sample=input.value===input.defaultValue?'yes':'no';
      if(input.value!==input.defaultValue)editing=true;
    }
    update();
    root.querySelector('[data-actions]').hidden=false;
    const todos=Array.from(root.querySelectorAll('[data-check]'));
    const tick=()=>{root.querySelector('[data-progress]').textContent=todos.filter(box=>box.checked).length+' of '+todos.length+' done'};
    for(const todo of todos)todo.addEventListener('change',tick);
    tick();
    window.addEventListener('pageshow',()=>{update();tick()});
  }
  const book=document.getElementById('fieldbook');
  if (!book) {
    const page=document.querySelector('main[data-comparison]');
    if(page)comparison(page);
    return;
  }
  const controls=book.querySelector('.fb-filter');
  const query=controls.querySelector('input'), topic=controls.querySelector('select');
  const entries=Array.from(book.querySelectorAll('.fb-guide'));
  const normalize=s=>s.toLowerCase().replace(/[-–—]/g,' ').replace(/\s+/g,' ').trim();
  const index=entries.map(d=>normalize(d.textContent));
  const create=(tag,text,cls='')=>{
    const el=document.createElement(tag);
    el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  function filter(){
    const terms=normalize(query.value).split(' ');
    let n=0;
    entries.forEach((d,i)=>{
      d.hidden=Boolean(topic.value && topic.value!==d.dataset.topic)||!terms.every(t=>index[i].includes(t));
      if (!d.hidden)n++;
    });
    controls.querySelector('[role="status"]').textContent=n===0?'No matches. Try a shorter search or reset the filters.':n+(n===1?' guide':' guides');
  }
  function reset(){query.value='';topic.value='';filter()}
  controls.querySelector('button').addEventListener('click',()=>{reset();query.focus()});
  query.addEventListener('input',filter);
  topic.addEventListener('change',filter);
  filter();
  controls.hidden=false;

  function mount(entry){
    const m=entry.dataset.plan, config=planner.fields[m], section=entry.querySelector('.fb-plan');
    if (!section.hidden || !config) return;
    const group=create('div','','fb-values');
    const fields=config.inputs.map(spec=>{
      const label=create('label',spec.label), el=document.createElement('input');
      el.type=spec.type;
      if(spec.type==='number'){
        el.min=spec.min;el.max=spec.max;el.step=spec.step;
        el.inputMode=spec.step===1?'numeric':'decimal';
      }else{
        const clock=spec.type==='datetime-local';
        el.min='1000-01-01'+(clock?'T00:00':'');
        el.max='9998-12-31'+(clock?'T23:59':'');
      }
      el.autocomplete='off';
      label.append(el);
      group.append(label);
      return el;
    });
    const out=create('output',''), sample=create('button','Try an example'), clear=create('button','Clear');
    const buttons=create('div','','fb-actions');
    sample.type=clear.type='button';
    out.setAttribute('aria-live','polite');
    function update(example=false){
      const blank=fields.every(el=>!el.value&&!el.validity.badInput);
      sample.disabled=!blank;
      clear.disabled=blank;
      const result=fields.some(el=>!el.validity.valid)?'Check the range and units of each entry.':planner.solve(m,fields.map(el=>el.value));
      out.textContent=(example?'Example · ':'')+result;
    }
    group.addEventListener('input',()=>update());
    group.addEventListener('change',()=>update());
    sample.addEventListener('click',()=>{
      fields.forEach((el,i)=>el.value=config.examples[i]);
      update(true);
      clear.focus({preventScroll:true});
    });
    clear.addEventListener('click',()=>{
      fields.forEach(el=>el.value='');
      update();
      fields[0].focus();
    });
    buttons.append(sample,clear);
    section.append(create('p',config.help),group,out,buttons);
    update();
    section.hidden=false;
  }
  for (const d of entries){
    d.addEventListener('toggle',()=>{if(d.open)mount(d)});
    if(d.open)mount(d);
  }
  function reveal(){
    const key=location.hash.slice(1), entry=entries.find(d=>d.id===key);
    if (!entry && key!=='fieldbook') return;
    reset();
    book.open=true;
    if (entry){
      entry.open=true;
      mount(entry);
    }
    const target=entry||book;
    requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
  }
  book.addEventListener('click',event=>{
    const link=event.target.closest('a[href^="#fieldbook"]');
    if (link && link.hash===location.hash)reveal();
  });
  window.addEventListener('hashchange',reveal);
  reveal();
})();
