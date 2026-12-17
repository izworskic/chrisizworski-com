(() => {
  'use strict';
  const M=window.MyWinter, S=window.ToolShareV1, D=window.DaylightCore;
  const $=id=>document.getElementById(id);
  const set=(id,s)=>{$(id).textContent=s;};
  const show=(id,b)=>{$(id).hidden=!b;};
  const key='ci:my-winter:v1';
  let active, current, forecast, period=0, saved='', light, last=0;
  const track=event=>{if(typeof window.gtag==='function')window.gtag('event',event);};
  try { const s=localStorage.getItem(key); if(M.valid(s)) saved=s; } catch {}
  function button(id,b){$(id).setAttribute('aria-pressed',String(b));}
  function savedState(){
    const mine=current?.key===saved;
    button('save',mine);
    set('save',mine?'Unsave town':'Save town');
    $('home').replaceChildren();
    if (saved && !mine){
      const a=document.createElement('a');
      a.href='#'+new URLSearchParams({place:saved});
      a.textContent='Open saved town · '+(M.preset(saved)?.name || saved);
      $('home').append(a);
    }
  }
  $('save').onclick=()=>{
    if (!current) return;
    const next=current.key===saved?'':current.key;
    try {
      if (next) localStorage.setItem(key,next); else localStorage.removeItem(key);
      saved=next;
      set('memory',next?current.name+' will open on your next visit to My Winter in this browser.':'Saved town removed from this browser.');
      savedState();
      if (next) track('winter_town_saved');
    } catch { set('memory','Saving is off in this browser. Use Share report to copy a link instead.'); }
  };
  // The arc spans local sunrise to sunset. The marker follows elapsed daylight.
  // The forest is an illustration, never a camera view or a weather observation.
  function sky(c,w,h,day,compact=false,now=Date.now()){
    const mobile=w/h>2.6;
    const left=mobile ? .13 : .28, right=mobile ? .87 : .89;
    const glow=c.createLinearGradient(0,0,0,h);
    for(const [stop,color] of [[0,'#102e48'],[.32,'#183d5a'],[.59,'#527b9a'],[.73,'#f3b591'],[.83,'#ffe1a5'],[1,'#284256']])glow.addColorStop(stop,color);
    c.fillStyle=glow;c.fillRect(0,0,w,h);
    let seed=93;
    const rand=()=>((seed=(seed*16807)%2147483647)/2147483647);
    c.fillStyle='#ffffffa8';
    for(let i=0;i<48;i++){
      const x=rand()*w,y=rand()*.52*h;
      c.fillRect(x,y,w/500,w/500);
    }
    const arc=t=>[w*(left+(right-left)*t),h*(.76-.32*Math.sin(Math.PI*t))];
    if (day?.length>0){
      c.setLineDash([w/150,w/160]);c.lineWidth=w/420;c.strokeStyle='#fff4d9';
      c.beginPath();for(let i=0;i<=80;i++) c.lineTo(...arc(i/80));c.stroke();c.setLineDash([]);
      const frac=(now-day.rise)/day.length;
      for(const t of [0,1,frac]){
        if(t<0||t>1)continue;
        const [x,y]=arc(t);
        c.fillStyle='#fff5c6';c.shadowBlur=w/35;c.shadowColor='#ffba66';
        c.beginPath();c.arc(x,y,w*(t===frac ? .021 : .007),0,2*Math.PI);c.fill();c.shadowBlur=0;
      }
    }
    // Layered tree lines, offset from the chart.
    for(const [base,color,amplitude,size] of [[.805,'#59748b',.034,.08],[.855,'#2b5066',.043,.13],[.90,'#102f45',.03,.18]]){
      c.fillStyle=color;
      for(let i=0;i<=180;i++){
        const x=w*i/180, y=h*(base+amplitude*Math.sin(i/17+base*64));
        const n=h*size*(.15+rand()*.83)*(i>172||i<12?2:1);
        c.fillRect(x,y,w/170,h-y);
        c.beginPath();c.moveTo(x,y-n);
        for(let k=1;k<=3;k++){c.lineTo(x+k*n*.090,y-n*(1-k*.35));c.lineTo(x+k*n*.037,y-n*(1-k*.35));}
        for(let k=3;k>=1;k--){c.lineTo(x-k*n*.090,y-n*(1-k*.35));c.lineTo(x-k*n*.037,y-n*(1-(k-1)*.35));}
        c.fill();
      }
    }
    const shade=c.createLinearGradient(0,h*.7,0,h);shade.addColorStop(0,'transparent');shade.addColorStop(.74,'#0b253e');c.fillStyle=shade;c.fillRect(0,0,w,h);
    if(compact){
      const wash=c.createLinearGradient(0,0,w,0);
      wash.addColorStop(0,'#102b43');wash.addColorStop(.55,'#102b43ee');wash.addColorStop(1,'#102b4377');
      c.fillStyle=wash;c.fillRect(0,0,w,h);
    }
  }
  function draw(){
    if(!light)return;
    const canvas=$('scene'),c=canvas.getContext('2d');
    if(!c)return;
    canvas.height=matchMedia('(max-width:710px)').matches?385:560;
    sky(c,canvas.width,canvas.height,light);
  }
  function sun(p){
    const today=D.localDate(Date.now(),p.tz);
    const d=D.riseSet(today,p.lat,p.lon,p.tz);
    const before=D.riseSet(D.addDays(today,-1),p.lat,p.lon,p.tz);
    light=d;
    set('date',new Date().toLocaleDateString('en-US',{timeZone:p.tz,weekday:'long',month:'long',day:'numeric'}));
    const mins=Math.round(d.length/60000);
    const change=Math.round((d.length-before.length)/60000);
    set('daylight',d.polar?(d.polar==='day'?'Midnight sun':'Polar night'):Math.floor(mins/60)+'h '+mins%60+'m');
    const event=Date.now()<d.rise?'Sunrise':Date.now()<d.set?'Sunset':null;
    const until=Math.round(((event==='Sunrise'?d.rise:d.set)-Date.now())/60000);
    set('change',d.polar||before.polar?'':event?event+' in '+Math.floor(until/60)+'h '+until%60+'m':
      change?Math.abs(change)+' min '+(change>0?'more':'less')+' than yesterday':'Within 1 min of yesterday');
    set('rise',d.rise?'Sunrise '+M.time(p,d.rise,false,true):'');
    set('set',d.set?'Sunset '+M.time(p,d.set,false,true):'');
    draw();
  }
  window.addEventListener('resize',draw);
  function range(b){
    return M.time(current,b.from,D.localDate(b.from,current.tz)!==D.localDate(Date.now(),current.tz))+' – '+M.time(current,b.to,D.localDate(b.to,current.tz)!==D.localDate(b.from,current.tz));
  }
  function selectBlock(w,i) {
    const b=w.parts[i];
    [...$('bars').children].forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)));
    set('interval',range(b)+' · '+(b.snow===null?'No estimate':M.inches(b.snow)+' forecast')+
      (b.temp===null?'':' · '+b.temp+'°F at start')+(b.mix?' · Mixed precipitation':''));
  }
  function chart(){
    const w=forecast?.[period];
    button('first',period===0);button('second',period===1);
    set('period','New snow · '+(period?'24–48 hours ahead':'next 24 hours'));
    $('bars').replaceChildren();
    for(const id of ['issued','interval','range'])set(id,'');
    show('bars',!!w);
    if(!w){
      set('amount',forecast===undefined?'Checking…':'No estimate');
      set('peak',forecast===undefined?'Looking up snowfall times.':'No fresh forecast. Try the NWS link below.');
      set('range',forecast===undefined?'Checking the NWS forecast…':'Timing unavailable. Refresh to try again.');
      return;
    }
    set('amount',w.total===null?'Incomplete':M.inches(w.total));
    set('peak',w.total===null?'Some hours have no estimate.':
      w.total===0?'No new accumulation forecast.':
      w.total<.1?'A dusting is possible.':'Heaviest around '+range(w.peak));
    set('range',M.time(current,w.start,true)+' – '+M.time(current,w.end,true));
    set('issued','NWS grid issued '+M.time(current,w.issued,true,true)+'. Timing is approximate.');
    const highest=Math.max(.1,w.peak?.snow||0);
    w.parts.forEach((b,i)=>{
      const el=document.createElement('button'),val=document.createElement('span'),bar=document.createElement('i'),lab=document.createElement('small');
      val.textContent=b.snow===null?'—':M.inches(b.snow).replace(' in','″');
      bar.style.height=(b.snow===null?0:b.snow>0?Math.max(6,Math.round((matchMedia('(max-width:445px)').matches?36:68)*b.snow/highest)):2)+'px';
      lab.textContent=M.time(current,b.from).replace(' ','').toLowerCase();
      el.setAttribute('aria-label',M.time(current,b.from,true)+' for three hours, '+M.inches(b.snow));
      el.append(val,bar,lab);el.onclick=()=>selectBlock(w,i);$('bars').append(el);
    });
    selectBlock(w,w.peak?w.parts.indexOf(w.peak):0);
  }
  function ground(s){
    set('depth',s===undefined?'Checking…':!s?'No report':M.inches(s.value));
    set('station',s===undefined?'':!s?'No recent station reading within 25 miles was available.':s.station+' · '+s.mi+' mi away'+(s.ft===null?'':' · '+s.ft.toLocaleString('en-US')+' ft elevation'));
    set('observation',s?'NOAA · '+M.time(current,s.at,true,true)+'. Depth can differ in town.':'');
  }
  function closePanel(){
    show('send',false);$('share').setAttribute('aria-expanded','false');show('manual',false);set('sent','');
  }
  function pick(n){
    period=n; chart(); closePanel();
    const u=new URL(location.href);
    u.hash=new URLSearchParams({place:current.key,...(period?{day:'2'}:{})});
    history.replaceState(null,'',u);
  }
  $('first').onclick=()=>pick(0);$('second').onclick=()=>pick(1);
  const shareUrl=()=>S.url('/my-winter/',{place:current.key,...(period?{day:'2'}:{})});
  $('share').onclick=()=>{
    if(!$('send').hidden)return closePanel();
    set('sharetitle','Share '+current.name+' · '+(period?'24–48h':'next 24h'));
    show('native',!!navigator.share);
    show('send',true);$('share').setAttribute('aria-expanded','true');
    $(navigator.share?'native':'copy').focus();
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('send').hidden){closePanel();$('share').focus();}});
  for(const id of ['copy','embed','native']){
    $(id).onclick=async()=>{
      show('manual',false);
      const title='My Winter · '+current.name;
      const result=id==='native'? await S.send({title,url:shareUrl()},$('manual')):
        await S.copy(id==='copy'?shareUrl():S.embed('/embed/my-winter/',{place:current.key},title,320),$('manual'))?'copied':'manual';
      set('sent',result==='manual'?'Select and copy the text above.':result==='copied'?(id==='embed'?'Widget code copied. Paste into your website’s HTML.':'Link copied.'):result==='shared'?'Shared.':'');
      if(result==='copied'||result==='shared')track('winter_'+id);
    };
  }
  $('picture').onclick=()=>{
    const w=forecast?.[period];
    const canvas=S.card({label:'MY WINTER   /   '+(period?'24–48 HOURS AHEAD':'NEXT 24 HOURS'),title:current.name,
      answer:M.summary(current,w),detail:w?M.time(current,w.start,true)+' – '+M.time(current,w.end,true):'Check the local forecast again later.',
      dated:(w?'NWS grid issued '+M.time(current,w.issued,true,true):'Checked '+M.time(current,Date.now(),true,true))+' · '+current.tz+' · '+new Date().toLocaleDateString('en-US',{year:'numeric',timeZone:current.tz}),
      footer:'chrisizworski.com/my-winter/   ·   Forecast may change',paint:(c,x,y)=>sky(c,x,y,null,true)});
    S.download(canvas,'my-winter-'+D.localDate(Date.now(),current.tz)+'.png');
    track('winter_picture');
  };
  function report(p){
    set('city',p.name);set('notice','');set('memory','');show('report',true);
    $('lookup').value='';
    const q='?q='+encodeURIComponent(/^\d{5}$/.test(p.key)?p.key:p.name);
    $('school').href='/snow-day-calculator/'+q;
    $('hours').href='/days-getting-longer/'+q;
    $('timeline').href='/snow-storm-timeline/'+q;
    $('weather').href='https://forecast.weather.gov/MapClick.php?'+M.query(p);
    $('pack').href='https://www.nohrsc.noaa.gov/nsa/?region=National&units=e&var=snowdepth';
    document.querySelectorAll('.towns nav a').forEach(a=>{
      if(a.hash==='#place='+p.key)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
    });
    savedState();sun(p);chart();ground(undefined);
  }
  async function load(automatic=false){
    active?.abort();const task=active=new AbortController();
    const timeout=setTimeout(()=>task.abort(),18000);
    const hash=new URLSearchParams(location.hash.slice(1));
    const k=hash.get('place')||new URLSearchParams(location.search).get('q')||saved||M.towns[0].key;
    period=hash.get('day')==='2'?1:0;
    const typed=automatic?$('lookup').value:'';
    current=null; light=null;forecast=undefined;last=Date.now();
    closePanel();show('report',false);savedState();set('notice','Finding your town…');
    try{
      const p=await M.place(k,task.signal);
      if(task!==active)return;
      current=p;report(p);$('lookup').value=typed;
      const finish=(promise,fn)=>promise.catch(()=>null).then(data=>{if(task===active)fn(data);});
      await Promise.all([finish(M.snow(p,task.signal),data=>{
        forecast=data;chart();
        if(data?.[0].total!=null && !automatic)track('winter_report_ready');
      }),finish(M.ground(p,task.signal),ground)]);
    }catch{
      if(task===active){set('notice','We couldn’t load that town. Try a U.S. town and state, a ZIP or a town below.');$('lookup').focus();}
    }finally{clearTimeout(timeout);}
  }
  $('search').onsubmit=e=>{
    e.preventDefault();
    const q=$('lookup').value.trim();
    if(!M.valid(q)){set('notice','Enter a U.S. town and state or a five-digit ZIP.');return;}
    history.pushState(null,'',location.pathname+'#'+new URLSearchParams({place:q}));
    load();
  };
  $('reload').onclick=()=>{load();$('lookup').focus();};
  window.addEventListener('hashchange',()=>{load();window.scrollTo(0,0);});
  const refresh=()=>{
    if(document.hidden)return;
    if(Date.now()-last>=900000 || Math.floor(Date.now()/3600000)!==Math.floor(last/3600000))load(true);
    else if(current)sun(current);
  };
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pageshow',refresh);
  setInterval(refresh,60000);
  load();
})();
