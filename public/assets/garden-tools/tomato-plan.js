/* First ripe tomatoes. Calendar comparisons only. The journal owns observations. */
(function (root, factory) {
  'use strict';
  const planner = factory();
  if (typeof module === 'object' && module.exports) module.exports = planner;
  else {
    root.TomatoPlan = planner;
    if (root.GardenKit && root.MIFrost && root.PlantNow) planner.mount(root);
  }
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  // Keep the catalogue in lockstep with the ten printed guide cards (tested).
  const varieties = [
    ['Cherokee Purple',80,80,'Beefsteak'],
    ['Brandywine (Pink)',80,100,'Beefsteak'],
    ['Black Krim',75,80,'Beefsteak'],
    ['Mortgage Lifter',80,80,'Beefsteak'],
    ['Green Zebra',75,75,'Medium Slicer'],
    ['Stupice',52,60,'Small Slicer'],
    ["Aunt Ruby's German Green",80,80,'Beefsteak'],
    ['San Marzano',78,80,'Paste'],
    ['Yellow Pear',78,78,'Cherry'],
    ['Principe Borghese',75,75,'Small Paste']
  ].map(([name,low,high,type])=>({name,low,high,type}));
  const key = 'fvfTomatoPlansV1';
  const day = 86400000;
  const epoch = iso => Date.parse(iso+'T12:00Z');
  const add = (iso,n) => new Date(epoch(iso)+n*day).toISOString().slice(0,10);
  const diff = (later,earlier) => (epoch(later)-epoch(earlier))/day;
  const valid = s => typeof s==='string' && /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(epoch(s)) && add(s,0)===s;
  const short = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  const fmt = s => short.format(new Date(epoch(s)));
  const range = (a,b) => a===b ? fmt(a) : fmt(a)+' – '+fmt(b);
  const id = p => [p.station,p.start.slice(0,4),p.name].join('/');
  const label = (p,st) => p.name+' tomato · '+st.n;
  const region = slug => ({'detroit-city':'detroit','detroit-metro':'detroit','marquette-wso':'marquette'})[slug] || slug;
  function validPlan(p,stations) {
    return p && stations.some(s=>s.s===p.station) && varieties.some(v=>v.name===p.name) &&
      valid(p.start) && valid(p.goal) && p.start.slice(0,4)===p.goal.slice(0,4) &&
      (p.days===null || (Number.isInteger(p.days) && p.days>=1 && p.days<=365));
  }
  function read(raw,stations) {
    const rows = raw===null ? [] : JSON.parse(raw);
    if (!Array.isArray(rows) || rows.some(p=>!validPlan(p,stations)) ||
        new Set(rows.map(id)).size!==rows.length) throw Error('Invalid saved plans');
    return rows;
  }
  // Only these five values persist. Days away are optional and stay in the form.
  function upsert(rows,{station,name,start,goal,days}) {
    const row={station,name,start,goal,days};
    return [row,...rows.filter(p=>id(p)!==id(row))];
  }
  function compare(p,bounds,away) {
    const v=varieties.find(item=>item.name===p.name);
    const low=p.days??v.low, high=p.days??v.high;
    const first=add(p.start,low), last=add(p.start,high);
    const before=p.start<bounds.spring;
    const fall=bounds.fall;
    const latest=add(p.goal,-high);
    const overlap=!!away && first<=away.end && last>=away.start;
    const timing=first>p.goal?'late':last>p.goal?'close':'fits';
    const status=before?'spring':!fall?'unknown':last>=fall?'frost':timing;
    return {v,first,last,latest,overlap,timing,status,before,fall,margin:diff(p.goal,last)};
  }
  function journalRows(snapshot,p,st) {
    if(!snapshot) return [];
    return snapshot.plantings.filter(b=>b.guideCropId==='tomatoes' && b.crop===label(p,st)).map(b=>{
      const ripe=snapshot.entries.filter(e=>e.plantingId===b.id && e.kind==='first-ripe-harvest')
        .map(e=>e.date).sort()[0];
      return {bed:b,ripe,elapsed:ripe?diff(ripe,b.date):null};
    });
  }
  const verdict = {spring:'Check spring frost',unknown:'Fall date unknown',frost:'Fall frost may interfere',
    late:'After your goal',close:'Your goal falls inside the range',fits:'Fits on paper'};
  function mount(w) {
    const doc=w.document, get=id=>doc.getElementById(id);
    const form=get('tp-planner'), home=get('tomato-plans');
    if (!form && !home) return;
    const K=w.GardenKit, F=w.MIFrost, E=w.PlantNow, h=K.h;
    const dateNow=()=>E.detroitToday().iso;
    const today=dateNow();
    const season=Number(today.slice(0,4))+(today.slice(5)>='09-01'?1:0);
    const note=t=>h('p',{class:'tp-note'},t);
    const link=(url,t)=>h('a',{href:url},t);
    function button(t,fn,cls='') {
      const b=h('button',{type:'button',class:cls},t);
      b.addEventListener('click',fn);
      return b;
    }
    function bounds(p) {
      const st=F.station(p.station), frost=E.frostOf(st), year=p.start.slice(0,4);
      return {spring:K.toISO(frost.cautious,year),fall:frost.fallText?K.toISO(frost.fall,year):null};
    }
    let raw, rows=[], blocked=false, snapshot=null, notice='';
    function refresh() {
      try {
        raw=w.localStorage.getItem(key);
        rows=read(raw,F.STATIONS);
        blocked=false;
      } catch { blocked=true; rows=[]; }
    }
    function write(next) {
      try {
        if(blocked || w.localStorage.getItem(key)!==raw) return false;
        const str=JSON.stringify(next);
        read(str,F.STATIONS);
        w.localStorage.setItem(key,str);
        raw=str; rows=next;
        return true;
      } catch { return false; }
    }
    refresh();
    const unavailable='Could not update saved plans. Check browser storage or reload if another tab changed them.';
    function drawHome() {
      if(!home) return;
      home.replaceChildren();
      home.hidden=!rows.length && !notice && !blocked;
      if(home.hidden) return;
      home.append(h('p',{class:'tp-eyebrow'},'Freighter View Farms · '+fmt(dateNow())),
        h('h2',null,'Today in my garden'));
      if(blocked) home.append(note('Saved tomato plans are unavailable in this browser. You can still use the garden tools below.'));
      if(notice) home.append(h('p',{role:'status'},notice));
      for(const p of rows) {
        const st=F.station(p.station), year=p.start.slice(0,4), now=dateNow();
        const records=journalRows(snapshot,p,st);
        const active=records.filter(r=>r.bed.date.slice(0,4)===year);
        const past=records.filter(r=>r.ripe && r.bed.date.slice(0,4)<year);
        const b=bounds(p), result=compare(p,b);
        const row=h('div',{class:'tp-record'});
        const heading=h('h3',null,p.name+' · '+st.n+' · '+year);
        row.append(heading,note('First ripe by '+fmt(p.goal)+' · Planned transplant '+fmt(p.start)));
        if(!active.length) {
          const indoor=add(p.start,-56);
          let next=now<indoor?'Check your packet and seed supply.':
            now<add(p.start,-42)?'Check the packet for indoor starting time.':
            now<p.start?'Check your seedlings, soil warmth and local frost outlook before transplanting.':
            'Already transplanted? Record the day the plant went outside to adjust the dates.';
          if(now.slice(0,4)>year || (b.fall && now>=b.fall)) next='Review the season. A missing journal entry leaves the outcome unknown.';
          else if(result.before) next='Revisit the transplant date. It falls before the station’s spring reference.';
          row.append(h('p',null,next),note('First pick estimate '+range(result.first,result.last)+' · '+verdict[result.status]+
            (p.days?' · Your packet, '+p.days+' days':'')));
          if(snapshot && now.slice(0,4)>=year) row.append(button('Record actual transplant',()=>{
            snapshot.prepare(label(p,st),region(st.s),p.days,null,'tomatoes');
          }));
        }
        for(const {bed,ripe,elapsed} of active) {
          const actual=compare({...p,start:bed.date,days:bed.packetDays??p.days},b);
          const block=h('div',{class:'tp-bed'});
          block.append(h('strong',null,bed.bed+' · Transplanted '+fmt(bed.date)));
          if(ripe) {
            block.append(h('p',null,'First ripe '+fmt(ripe)+' · '+elapsed+' days after transplant · '+
              (ripe<=p.goal?'Reached your goal.':'After your goal.')));
          } else {
            block.append(h('p',null,actual.last.slice(0,4)!==year?'This estimate goes beyond the growing year. Check the recorded date and packet.':'Revised first pick '+range(actual.first,actual.last)+' · '+verdict[actual.status]));
            if(bed.productivity?.complete) block.append(note('Finished planting. No first ripe date recorded.'));
            else {
              block.append(note(now<actual.first?'Watch for the first blush of color.':'Has one ripened? Log the date when you see it.'));
              block.append(button('Log first ripe tomato',()=>snapshot.open(bed.id,'first-ripe-harvest')));
            }
          }
          block.append(button('Review harvest',()=>snapshot.open(bed.id,'productivity'),'tp-text'));
          row.append(block);
        }
        if(!active.length && !snapshot) row.append(note('The field journal has not loaded. Only plan dates are shown.'));
        if(past.length) {
          row.append(note('Your earlier first ripe records for this variety and station'));
          for(const r of past) {
            const replay=add(p.start,r.elapsed);
            row.append(note(r.bed.date.slice(0,4)+' · '+r.bed.bed+' · '+r.elapsed+' days from transplant. '+
              (replay.slice(0,4)===year?'At that pace this plan would reach '+fmt(replay)+'.':'')));
          }
        }
        const edit=link('/heirloom-tomatoes-michigan/#tp-planner','Review dates');
        edit.addEventListener('click',()=>{try{ w.sessionStorage.setItem('fvfTomatoReview',id(p)); }catch{}});
        const controls=h('div',{class:'tp-tools'},edit,button('Remove plan',()=>{
          if(!w.confirm('Remove the '+year+' '+p.name+' plan? Your field journal will stay intact.')) return;
          notice=write(rows.filter(r=>id(r)!==id(p)))?'Plan removed. Journal entries kept.':unavailable;
          drawHome();home.focus();
        },'tp-text'));
        row.append(controls);home.append(row);
      }
      home.append(note('Calendar estimates only. Frost and weather can shift the harvest. Plans are saved on this device.'),
        link('/heirloom-tomatoes-michigan/#tp-planner','Compare tomatoes'));
    }
    if(home) {
      w.TomatoPlan.journal = data=>{ snapshot=data; drawHome(); };
      drawHome();
      w.addEventListener('storage',e=>{if(!e.key || e.key===key){refresh();drawHome();}});
      w.addEventListener('pageshow',e=>{if(e.persisted){refresh();drawHome();}});
      return;
    }
    const start=get('tp-start'), goal=get('tp-goal'), packet=get('tp-days');
    const station=get('tp-place'), variety=get('tp-variety'), saved=get('tp-saved');
    const save=get('tp-save'), result=get('tp-out'), message=get('tp-message');
    const awayStart=get('tp-away-start'), awayEnd=get('tp-away-end');
    const opt=(value,label)=>h('option',{value},label);
    for (const st of F.STATIONS) station.append(opt(st.s,st.n));
    for (const v of varieties) variety.append(opt(v.name,v.name));
    function choices() {
      saved.replaceChildren(opt('','Choose a saved plan'));
      for(const p of rows) saved.append(opt(id(p),p.name+' · '+F.station(p.station).n+' · '+p.start.slice(0,4)));
      get('tp-restore').hidden=!rows.length;
    }
    function fill(p) {
      station.value=p.station;
      variety.value=p.name;
      start.value=p.start;
      goal.value=p.goal;
      packet.value=p.days??'';
      awayStart.value=awayEnd.value='';
      saved.value=id(p);
      paint();
    }
    function inputs() {
      return {station:station.value,name:variety.value,start:start.value,goal:goal.value,
        days:packet.value===''?null:Number(packet.value)};
    }
    function invalid(t) {
      save.disabled=true;
      result.replaceChildren(h('p',{class:'tp-warning'},t));
      get('tp-comparison').hidden=true;
    }
    function paint() {
      const p=inputs();
      message.textContent=blocked?'Planning still works. This browser cannot load saved plans.':'';
      const year=p.start.slice(0,4);
      if(!validPlan(p,F.STATIONS) || packet.validity?.badInput) {
        invalid('Use two complete dates in the same year, 2000–2099. Packet days must be a whole number from 1 to 365 or blank.');
        return;
      }
      if (p.days && add(p.start,p.days).slice(0,4)!==year) {
        invalid('The packet estimate extends into next year. Check the number of days and the outdoor planting date.');
        return;
      }
      if(add(p.start,100).slice(0,4)!==year) {
        invalid('This is too late to compare all ten outdoor tomatoes this year. Try a spring transplant date next season.');
        return;
      }
      const a=awayStart.value, z=awayEnd.value;
      if((a||z) && (!valid(a)||!valid(z)||a>z||a.slice(0,4)!==year||z.slice(0,4)!==year)) {
        invalid('Enter both days away in order within the planting year, or clear both dates.');
        return;
      }
      const b=bounds(p), st=F.station(p.station), away=a?{start:a,end:z}:null;
      const r=compare(p,b,away);
      const state=r.status==='fits'?'tp-ready':'tp-warning';
      const sub=p.days?'Packet · '+p.days+' days':r.v.type+' · '+(r.v.low===r.v.high?r.v.low:r.v.low+'–'+r.v.high)+' days';
      const span=range(r.first,r.last);
      let advice=r.timing==='fits'?(r.margin===0?'The estimate reaches your goal exactly.':'The estimate leaves '+r.margin+(r.margin===1?' day':' days')+' before your goal.'):
        r.timing==='late'?'Even the earliest estimate misses by '+diff(r.first,p.goal)+(diff(r.first,p.goal)===1?' day.':' days.'):'Only the earlier part of the range meets your goal.';
      if(r.before) advice='This transplant is earlier than the spring reference. Check local frost risk, warm soil and the forecast before planting.';
      else if(r.status==='frost') advice='The estimate reaches or passes the typical first fall frost. Compare an earlier variety.';
      else if(!r.fall) advice+=' No published fall date here. Check a nearby station.';
      const deadline=r.latest<b.spring?'Even starting at the spring reference leaves too little time for the full estimate.':
        'Counting back '+(p.days??r.v.high)+' days from '+fmt(p.goal)+' gives '+fmt(r.latest)+' for transplanting.';
      const outcome=h('div',{class:'tp-verdict '+state},
        h('p',{class:'tp-eyebrow'},verdict[r.status]+' · '+year),
        h('h3',null,p.name+' · '+span),note(sub+' from transplant'),
        h('p',null,advice),note(deadline));
      if(away) outcome.append(h('p',{class:'tp-trip'},r.overlap?
        'The first pick could fall during your trip. Ask someone to check the plants.':
        'The first-pick estimate misses your trip. Later fruit could still ripen while you’re away.'));
      const spring=st.n+' · In about 1 in 4 years it still freezes on or after '+fmt(b.spring)+'. ';
      result.replaceChildren(outcome,note(spring+(r.fall?'Typical first fall frost '+fmt(r.fall)+'.':'Fall reference unavailable.')));
      const list=get('tp-options');
      list.replaceChildren();
      const alternatives=varieties.map(v=>compare({...p,name:v.name,days:v.name===p.name?p.days:null},b,away))
        .sort((x,y)=>x.last.localeCompare(y.last)||x.first.localeCompare(y.first));
      const count=alternatives.filter(x=>x.status==='fits').length;
      get('tp-summary').textContent='Compare all ten · '+count+(count===1?' fits':' fit')+' on paper';
      for(const alt of alternatives) {
        const selected=p.name===alt.v.name;
        const choice=button(alt.v.name,()=>{
          if(!selected) { variety.value=alt.v.name; packet.value=''; paint(); variety.focus(); }
        },'tp-choose');
        choice.setAttribute('aria-pressed',String(selected));
        const text=verdict[alt.status]+(alt.overlap?' · Away':'');
        list.append(h('div',{class:'tp-choice'},h('div',null,choice,note(alt.v.type)),
          h('div',null,h('strong',null,range(alt.first,alt.last)),note(text))));
      }
      get('tp-comparison').hidden=false;
      save.disabled=blocked;
      const exists=rows.some(s=>id(s)===id(p));
      save.textContent=exists?'Update this plan':'Save to my garden';
      get('tp-buy').href='/seed-finder/?q='+encodeURIComponent(p.name.replace(' (Pink)',' Pink').replace("'","")+' tomato');
      get('tp-buy').textContent='Find '+p.name+' seeds';
    }
    function resetPlan(stationKey='bay-city') {
      fill({station:stationKey,name:'Stupice',start:season+'-06-01',goal:season+'-08-01',days:null});
    }
    function resume() {
      refresh();choices();
      let request=null;
      try {
        request=w.sessionStorage.getItem('fvfTomatoReview');
        w.sessionStorage.removeItem('fvfTomatoReview');
      } catch {}
      const plan=rows.find(p=>id(p)===request) || rows[0];
      if(plan) fill(plan);
      else {
        let initial;
        try { initial=E.locate(w.localStorage.getItem('plantNowPlace'))?.station.s; } catch {}
        resetPlan(initial);
      }
    }
    const change=()=>{saved.value='';paint();};
    for (const f of [station,variety]) f.addEventListener('change',()=>{
      if (f===variety) packet.value='';
      change();
    });
    for (const f of [start,goal,packet,awayStart,awayEnd]) f.addEventListener('input',change);
    get('tp-clear').addEventListener('click',()=>{awayStart.value=awayEnd.value='';change();});
    for (const [field,n] of [['tp-later',14],['tp-sooner',-14]]) get(field).addEventListener('click',()=>{
      if(!valid(start.value)) return;
      const d=add(start.value,n);
      if(d.slice(0,4)!==start.value.slice(0,4)) {
        message.textContent='Choose a transplant day within the same season.';return;
      }
      start.value=d;change();
    });
    saved.addEventListener('change',()=>{const p=rows.find(x=>id(x)===saved.value);if(p)fill(p);});
    get('tp-reset').addEventListener('click',()=>resetPlan());
    save.addEventListener('click',()=>{
      paint();
      if(save.disabled) return;
      const p=inputs();
      if(!write(upsert(rows,p))) {message.textContent=unavailable;return;}
      choices();saved.value=id(p);paint();
      const target=link('/michigan-gardening/#tomato-plans','Open my garden');
      message.replaceChildren('Saved in this browser. ',target);
      target.focus();
    });
    doc.querySelectorAll('.variety-card').forEach(card=>{
      const name=card.querySelector('.variety-name')?.textContent.trim();
      if(!varieties.some(v=>v.name===name)) return;
      card.append(button('Check my harvest dates',()=>{
        if(variety.value!==name) {variety.value=name; packet.value='';}
        change();form.scrollIntoView({block:'start'});variety.focus({preventScroll:true});
      },'tp-check'));
    });
    resume();
    form.hidden=false;
    const shortcut=doc.querySelector('.tp-skip');
    if(shortcut) shortcut.hidden=false;
    w.addEventListener('pageshow',e=>{if(e.persisted)resume();});
  }
  return {varieties,compare,read,upsert,validPlan,add,journalRows,label,mount};
});
