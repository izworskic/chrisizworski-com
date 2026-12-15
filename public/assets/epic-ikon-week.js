// All comparisons use the same policy engine as the form. Dates are civil ski days.
(function(){
  const E=window.PassDecoder, app=window.EpicIkonApp, $=id=>document.getElementById(id);
  if(!app||!E?.visitInput)return;
  const period=$('week-period'), strip=$('week-days'), detail=$('week-summary');
  const month=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  const weekday=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'});
  const atNoon=date=>new Date(date+'T12:00:00Z');
  const add=(date,n)=>new Date(atNoon(date).getTime()+n*86400000).toISOString().slice(0,10);
  const inside=d=>d>='2026-11-01'&&d<='2027-05-31'&&Number.isFinite(+atNoon(d));
  const when=d=>month.format(atNoon(d));
  const windows={thanksgiving:['2026-11-26',4],holiday:['2026-12-26',7],january:['2027-01-15',4],february:['2027-02-12',4]};
  function weekend(){
    const now=new Date(), today=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));
    today.setUTCDate(today.getUTCDate()+(today.getUTCDay()===0?-1:6-today.getUTCDay()));
    return today.toISOString().slice(0,10);
  }
  function spanFor(date){
    return Object.keys(windows).find(key=>{
      const [start,count]=windows[key];
      return date>=start&&date<=add(start,count-1);
    })||'selected';
  }
  function record(action){
    if(typeof window.gtag==='function')window.gtag('event','ski_calendar',{action,period:period.value});
  }
  function node(tag,text){
    const element=document.createElement(tag);
    element.textContent=text;
    return element;
  }
  function status(r){
    if(r.reason==='blackout')return 'Blackout';
    if(r.reason==='exhausted')return 'Used up';
    return {YES:'Eligible',NO:'Excluded',CHECK:'Check days',ACTION:'Reserve',UNKNOWN:'Details needed'}[r.status];
  }
  function apply(args){
    if(!app.applyPlan({...args,endDate:''}))return;
    record('check_day');
    const needs=['CHECK','ACTION','UNKNOWN'].includes(E.evaluate(args).status);
    if(needs)$('pass-details').open=true;
    const target=needs?$('pass-details').querySelector('summary'):$('verdict-title');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
  }
  function showDay(d){
    const plan=app.getInput(), args=E.visitInput(plan,plan.resort,d);
    const chosen=E.byId[args.resort], verdict=E.evaluate(args);
    for(const b of strip.children)b.setAttribute('aria-pressed',String(b.dataset.date===d));
    const title=node('strong',chosen.name+' · '+when(d)+' · '+verdict.title);
    detail.replaceChildren(title,node('p',verdict.explanation));
    if(chosen.reservation){
      detail.append(node('p','Lift reservation required at '+chosen.name+'. Check availability with the resort.'));
    }
    const check=node('button','Check '+when(d)+' only →');
    check.type='button';
    check.addEventListener('click',()=>apply(args));
    detail.append(check);
    const alternatives=E.resorts.filter(x=>x.brand===chosen.brand&&x.id!==chosen.id)
      .map(x=>{
        const input=E.visitInput(plan,x.id,d);
        return {mountain:x,input,result:E.evaluate(input)};
      }).filter(x=>['YES','CHECK','ACTION'].includes(x.result.status));
    const rank={YES:0,ACTION:1,CHECK:2};
    alternatives.sort((a,b)=>rank[a.result.status]-rank[b.result.status]||
      Number(b.mountain.region===chosen.region)-Number(a.mountain.region===chosen.region)||
      a.mountain.name.localeCompare(b.mountain.name));
    const choices=$('week-choices');
    choices.replaceChildren();
    const optionTitle=$('week-alternative-title');
    optionTitle.textContent='Other mountains on '+when(d)+' · '+alternatives.length+' to check';
    if(!alternatives.length){
      $('week-other').hidden=true;
      detail.append(node('p',verdict.status==='UNKNOWN'?'Complete the pass details to see other options.':'No other matching mountain in this list. Try another date.'));
    }else{
      $('week-other').hidden=false;
      for(const {mountain,input,result} of alternatives){
        const b=node('button',mountain.name+' · '+mountain.region);
        b.type='button';
        b.append(node('span',mountain.reservation?'Reservation required':status(result)));
        b.addEventListener('click',()=>{record('switch_mountain');apply(input);});
        choices.append(b);
      }
    }
  }
  let lastDate;
  function render(){
    const plan=app.getInput(), d=plan.date;
    if(lastDate!==d){period.value=spanFor(d);lastDate=d;}
    const saturday=weekend();
    period.querySelector('[value="weekend"]').disabled=!inside(saturday);
    document.querySelector('[data-compare="weekend"]').hidden=!inside(saturday);
    const [start,count]=period.value==='weekend'?[saturday,2]:windows[period.value]||[d,7];
    const days=inside(start)?Array.from({length:count},(_,i)=>add(start,i)).filter(inside):[];
    $('week-plan').textContent=E.PASS_NAMES[plan.pass]+' · '+E.byId[plan.resort].name;
    strip.replaceChildren();
    $('week-other').open=false;
    if(!days.length){
      detail.textContent='Choose a date from November 2026 through May 2027.';
      $('week-other').hidden=true;
      return;
    }
    for(const date of days){
      const verdict=E.evaluate(E.visitInput(plan,plan.resort,date));
      const b=node('button',weekday.format(atNoon(date)));
      b.type='button';b.dataset.date=date;b.dataset.state=verdict.status;
      b.append(node('strong',when(date)),node('span',status(verdict)));
      b.addEventListener('click',()=>{showDay(date);record('compare_day');});
      strip.append(b);
    }
    showDay(days.includes(d)?d:days[0]);
  }
  period.addEventListener('change',()=>{render();record('compare_period');});
  window.addEventListener('epicikon:rendered',render);
  window.addEventListener('pageshow',render);
  $('compare-week').hidden=false;
  $('week-link').hidden=false;
  document.querySelector('.desktop-week').hidden=false;
  $('date-shortcuts').hidden=false;
  for(const button of document.querySelectorAll('[data-compare]')){
    button.addEventListener('click',()=>{
      period.value=button.dataset.compare;
      render();
      record('quick_dates');
      period.focus({preventScroll:true});
      $('compare-week').scrollIntoView({block:'start'});
    });
  }
  const next=[...document.querySelectorAll('.peak-calendar thead th')].slice(1);
  const now=new Date();
  const today=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())).toISOString().slice(0,10);
  const upcoming=[...E.epicBlackouts,...E.ikonBlackouts].filter(d=>d>=today).sort()[0];
  if(upcoming){
    const column=['11','12','01','02'].indexOf(upcoming.slice(5,7));
    if(column>=0)next[column].classList.add('upcoming');
  }
  render();
})();
