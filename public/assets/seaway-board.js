/* The board reads the map's validated observations. No additional requests or tracking. */
(function(root){
  'use strict';
  function compare(date,time){
    const day=new Date(date+'T12:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(+day)||day.toISOString().slice(0,10)!==date||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return 'Choose a date and time in Massena.';
    // Peak schedule includes the last Monday in May through the first Monday in September.
    const year=day.getUTCFullYear(),may=new Date(Date.UTC(year,4,31,12)),sep=new Date(Date.UTC(year,8,1,12));
    const peak=day>=+may-((may.getUTCDay()+6)%7)*86400000 && day<=+sep+((8-sep.getUTCDay())%7)*86400000;
    if(!peak&&[1,2].includes(day.getUTCDay()))return 'Outside regular visiting days. Off-season visits run Wednesday through Sunday.';
    if(time<'09:00')return 'Before the 9 a.m. opening. Check the list for a later ship.';
    if(time>='17:00')return 'At or after the 5 p.m. closing. Check the list for an earlier ship.';
    return 'Within regular visiting hours. Check for holiday closures. The ship could pass earlier or later, even after closing.';
  }
  function attach({D,C,read,select,visit,age,unavailable,busy}){
    const get=id=>document.getElementById(id);
    const board=get('river-board'),picker=get('sl-select'),mobile=matchMedia('(max-width:740px)');
    const locks=D.locks.map(lock=>({
      reach:board.querySelector('[data-near="'+lock.id+'"]').textContent,
      lock, row:board.querySelector('[data-board="'+lock.id+'"]'),
      card:board.querySelector('[data-chamber="'+lock.id+'"]'),
      line:board.querySelector('[data-signal="'+lock.id+'"]'),
      near:board.querySelector('[data-near="'+lock.id+'"]')
    }));
    let current=null;
    const localDay=()=>{
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
      return ['year','month','day'].map(key=>parts.find(p=>p.type===key).value).join('-');
    };
    get('visitDay').value=localDay();
    const updateTime=()=>{get('visitResult').textContent=compare(get('visitDay').value,get('visitTime').value)};
    for(const id of ['visitTime','visitDay'])get(id).addEventListener('input',updateTime);
    function focusBoard(lock){
      const item=locks.find(x=>x.lock.id===lock);
      const target=item&&mobile.matches?item.card.querySelector('h2'):item?.row||locks[0].row;
      target.focus({preventScroll:true});
      board.scrollIntoView({block:'start',behavior:'instant'});
    }
    function pick(id){
      select(id);
      if(mobile.matches)focusBoard(id);
    }
    for(const {row,lock} of locks){
      row.href='?lock='+lock.id+'#river-board';
      row.addEventListener('click',e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();pick(lock.id);
      });
    }
    picker.addEventListener('change',()=>{select(picker.value);picker.focus({preventScroll:true})});
    for(const link of document.querySelectorAll('[data-all-locks]')){
      link.addEventListener('click',e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();const last=current;select(null);
        const row=locks.find(x=>x.lock.id===last)?.row||locks[0].row;
        row.focus({preventScroll:true});board.scrollIntoView({behavior:'instant',block:'start'});
      });
    }
    for(const link of board.querySelectorAll('[data-shore]')){
      link.addEventListener('click',e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();visit(link.dataset.shore);
        get('viewingSide').focus({preventScroll:true});
      });
    }
    function update(active){
      current=active?.id||null;
      const key=current||'eisenhower';
      board.dataset.detail=String(!!current);
      picker.value=key;
      for(const {lock,row,card,line,near,reach} of locks){
        const shown=lock.id===key;
        card.hidden=!shown;
        if(shown&&(current||!mobile.matches))row.setAttribute('aria-current','true');
        else row.removeAttribute('aria-current');
        const packet=read(lock.region);
        const status=packet?.regions?.find(r=>r.id===lock.region);
        const failed=unavailable(lock.region)||status?.state==='unavailable'||packet?.state==='unavailable';
        const {closest,count}=C.lockWatch(lock,packet?.vessels||[]);
        let note=reach,text;
        if(closest&&status){
          const {v,km}=closest;
          const dist=km<0.1?'under 0.1 km':km.toFixed(1)+' km';
          const label=failed?'Saved AIS':'AIS';
          note=label+' · '+(v.name||v.mmsi)+' · '+age(v.seen);
          text=label+' · '+(v.name||v.mmsi)+' was '+dist+' away '+age(v.seen)+'. '+
            (count>1?count+' reports within 5 km. ':'')+'Check the official list for the order.';
        }else if(failed)text='Local reports unavailable. Use the official list to check traffic.';
        else if(!status)text=busy(lock.region)?'Checking for nearby ships…':'Select this lock to check local reports.';
        else if(packet.vessels.some(v=>v?.regionIds?.includes(lock.region)&&
            Date.now()-Date.parse(v.seen)>1800000&&Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&
            C.distance(v,lock)<=5))text='Nearby reports are over 30 minutes old. Check the official list for this lock.';
        else text='No ship reports within 5 km in the last 30 minutes. Ships can still pass.';
        if(status?.state==='partial'||status?.truncated)text+=' Partial coverage.';
        if(near.textContent!==note)near.textContent=note;
        if(line.textContent!==text)line.textContent=text;
      }
      const any=locks.some(x=>x.near.textContent!==x.reach);
      board.querySelector('.sl-label span').textContent=any?'Lock & nearby reports':'Lock & river section';
    }
    mobile.addEventListener('change',()=>update(D.locks.find(l=>l.id===current)));
    return update;
  }
  if(typeof module==='object'&&module.exports)module.exports={compare};
  else root.SeawayBoard={attach};
})(typeof window==='object'?window:this);
