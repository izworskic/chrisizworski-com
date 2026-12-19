/* Rebuild with python3 scripts/up-waterfalls-western-spring.py --compare.
 * Ordered yearly medians, one array per half month, April through June. */
(function(){
  'use strict';
  const windows={"04044755": [[115.0, 22.5, 85.1, 113.0, 66.9, 71.1, 38.0, 54.8], [130.0, 58.6, 223.0, 98.6, 51.8, 156.0, 120.0, 38.2], [70.9, 176.0, 119.0, 122.0, 43.9, 85.5, 180.0, 53.8], [70.8, 54.05, 86.1, 77.85, 29.1, 48.0, 71.35, 40.3], [51.8, 37.5, 56.1, 51.8, 23.7, 30.2, 34.8, 32.8], [90.7, 26.7, 40.3, 40.1, 21.2, 25.0, 32.0, 73.9]], "04031000": [[481.0, 540.0, null, 878.0, 1550.0, 549.0, null, 833.5, 547.0, 528.0], [773.0, 789.0, null, 2300.0, 617.0, 422.0, 1220.0, 1990.0, 382.0, 1140.0], [226.0, 366.0, 485.0, 541.0, 313.0, 192.0, 620.0, 1120.0, 283.0, 218.0], [157.5, 535.5, 144.5, 449.0, 139.5, 114.0, 378.5, 141.5, 235.0, 67.9], [440.0, 84.2, 190.0, 99.5, 225.0, 37.2, 119.0, 46.6, 290.0, 54.5], [102.0, 86.3, 404.0, 45.9, 75.2, 43.7, 53.3, 37.4, 208.0, 48.1]], "04033000": [[null, 328.0, null, 380.0, 664.0, 343.0, 252.0, 186.0, 174.0, 183.5], [null, 413.0, null, 965.0, 385.0, 299.0, 729.0, 777.0, 163.0, 503.0], [174.0, 300.0, 312.0, 456.0, 345.0, 214.0, 593.0, 796.0, 208.0, 235.0], [139.5, 403.5, 153.5, 454.5, 209.5, 167.0, 353.5, 172.5, 141.0, 129.0], [230.0, 240.0, 176.0, 224.0, 203.5, 129.0, 205.0, 112.0, 129.0, 118.0], [null, 235.0, 316.0, 148.0, 190.0, 147.0, 145.0, 109.0, 172.0, 147.0]]};
  const rivers={
    '04044755':{period:'2017–2024',title:'Miners River',id:'munising',note:'The Miners River record ends in 2024. The park reopens roads after snowmelt. Use Wagner Falls as a shorter backup and check its lot first.'},
    '04031000':{period:'2016–2025',title:'Black River near Bessemer',id:'rainbow',note:'These measurements are near Bessemer. Check each trail and platform on the Forest Service repair list. Leave Sandstone off the drive.'},
    '04033000':{period:'2016–2025',title:'Middle Branch near Paulding',id:'bond',note:'The gauge is above the reservoir. Dam releases change the view at Bond Falls. The main lot typically opens in mid-May, weather permitting.'}
  };
  const labels=['Apr 1–15','Apr 16–30','May 1–15','May 16–31','Jun 1–15','Jun 16–30'];
  function half(day){
    if(typeof day!=='string'||!/^\d{4}-0[456]-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return -1;
    return (+day.slice(5,7)-4)*2+Number(+day.slice(8)>15);
  }
  function median(a){
    const b=a.slice().sort((x,y)=>x-y);
    return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2;
  }
  function compare(code,a,b){
    if(!Object.hasOwn(windows,code))return null;
    const i=half(a),j=half(b);
    if(i<0||j<0)return null;
    const left=[],right=[];
    let wins=0,losses=0;
    windows[code][i].forEach((x,k)=>{
      const y=windows[code][j][k];
      if(!Number.isFinite(x)||!Number.isFinite(y))return;
      left.push(x);right.push(y);
      if(x>y)wins++;
      if(y>x)losses++;
    });
    if(left.length<8)return {short:true,n:left.length};
    return {i,j,wins,losses,n:left.length,values:[median(left),median(right)]};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={compare,half};return;}
  const el=id=>document.getElementById('spring-'+id);
  if(!el('water'))return;
  function openComparison(){
    const parent=el('water').closest('details');
    if(parent)parent.open=true;
    el('water').scrollIntoView({block:'start'});
  }
  if(location.hash==='#spring-water')requestAnimationFrame(openComparison);
  document.getElementById('spring-jump')?.addEventListener('click',openComparison);
  window.addEventListener('hashchange',()=>{if(location.hash==='#spring-water')requestAnimationFrame(openComparison);});
  const code=el('river'),dates=[el('a'),el('b')],now=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'}).format(new Date());
  const input=document.getElementById('mu-day')||document.getElementById('visit-date');
  const year=half(input?.value)>=0?Number(input.value.slice(0,4)):Number(now.slice(0,4))+(now.slice(5)>'06-30'?1:0);
  function saturday(month,day){
    const t=Date.UTC(year,month-1,day);
    return new Date(t+(6-new Date(t).getUTCDay())*86400000).toISOString().slice(0,10);
  }
  dates[0].value=half(input?.value)>=0?input.value:saturday(4,16);
  dates[1].value=half(dates[0].value)===4?saturday(4,16):saturday(6,8);
  function show(){
    const river=rivers[code.value],r=compare(code.value,dates[0].value,dates[1].value);
    el('bars').hidden=!r||!!r.short;
    el('notes').textContent=river.note;
    el('station').href='https://waterdata.usgs.gov/monitoring-location/USGS-'+code.value+'/';
    el('station').textContent='USGS '+code.value+' · '+river.period;
    const rows=[...el('bars').querySelectorAll('li')];
    for(const li of rows)li.querySelector('a').removeAttribute('href');
    if(!r||r.short){
      el('answer').textContent=r?'Only '+r.n+' springs have enough readings for both dates. Choose another pair.':'Choose two dates in April, May or June. The historical comparison covers those three months.';
      return;
    }
    const same=r.i===r.j;
    el('answer').textContent=same?'Both dates share the same half-month. Pick the day with better access.':
      r.wins===r.losses?'The two periods split evenly. Let parking and road access decide.':
      labels[r.wins>r.losses?r.i:r.j]+' had higher river flow in '+Math.max(r.wins,r.losses)+' of '+r.n+' comparable springs.';
    rows.forEach((li,k)=>{
      const day=dates[k].value,when=[r.i,r.j][k],link=li.querySelector('a');
      li.querySelector('b').textContent=labels[when];
      li.querySelector('strong').textContent=Math.round(10*r.values[k])/10+' cfs';
      li.querySelector('i').style.width=(100*r.values[k]/Math.max(1,...r.values))+'%';
      const q=new URLSearchParams({day});
      if(river.id==='munising'){
        q.set('total',document.getElementById('mu-total')?.value||'240');
        q.set('reserve',document.getElementById('mu-reserve')?.value||'120');
      }
      link.href='/upper-peninsula-waterfalls/'+river.id+'-falls/?'+q+(river.id==='munising'?'#walks':'#west-form');
      const label=river.id==='bond'?(when<2?'Check the gate':when<4?'Check opening date':'Plan the boardwalk'):
        river.id==='munising'?(when<4?'Check road access':'Plan a walk'):'Check byway stops';
      link.textContent=label+' · '+Number(day.slice(5,7))+'/'+Number(day.slice(8))+' →';
    });
  }
  for(const node of [code,...dates,document.getElementById('mu-total'),document.getElementById('mu-reserve')]){
    for(const type of ['input','change'])node?.addEventListener(type,show);
  }
  // Follow the travel date until the reader starts their own comparison.
  let customized=false;
  for(const date of dates)date.addEventListener('input',()=>{customized=true;});
  input?.addEventListener('change',()=>{
    if(!customized&&half(input.value)>=0){
      dates[0].value=input.value;
      if(half(dates[0].value)===half(dates[1].value))dates[1].value=half(dates[0].value)===4?saturday(4,16):saturday(6,8);
      show();
    }
  });
  el('interactive').hidden=false;
  window.addEventListener('pageshow',show);
  show();
})();
