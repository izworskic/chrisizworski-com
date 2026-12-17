(() => {
  'use strict';
  const M=window.MyWinter, $=id=>document.getElementById(id);
  let previous, last=0;
  async function refresh(){
    previous?.abort();
    const task=previous=new AbortController();
    const timer=setTimeout(()=>task.abort(),16000);
    last=Date.now();
    $('open').hash='';
    $('place').textContent='Local snowfall';
    $('answer').textContent='Checking the forecast…';
    $('issued').textContent='';
    try {
      const key=new URLSearchParams(location.hash.slice(1)).get('place');
      if (!key) throw Error('Missing town');
      const p=await M.place(key,task.signal);
      if (task!==previous) return;
      $('open').hash=new URLSearchParams({place:p.key});
      $('place').textContent=p.name;
      const w=(await M.snow(p,task.signal))?.[0];
      if (task!==previous) return;
      $('answer').textContent=M.summary(p,w);
      $('issued').textContent=w?'NWS grid issued '+M.time(p,w.issued,true,true)+' local time.':'No recent forecast available.';
    } catch {if(task===previous) $('answer').textContent='Snow estimate unavailable.';}
    finally {clearTimeout(timer);}
  }
  const check=()=>{if(!document.hidden&&Date.now()-last>=900000)refresh();};
  window.addEventListener('hashchange',refresh);
  document.addEventListener('visibilitychange',check);
  setInterval(check,60000);
  refresh();
})();
