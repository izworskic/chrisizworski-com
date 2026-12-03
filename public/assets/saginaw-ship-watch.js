(function () {
  'use strict';
  const by = id => document.getElementById(id);
  const controls = by('replay-controls'), result = by('replay-result'), map = by('ship-map');
  const svgNS = 'http://www.w3.org/2000/svg';
  function element(name, attrs, label) {
    const e = document.createElementNS(svgNS, name);
    for (const [k,v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    if (label) e.textContent = label;
    return e;
  }
  async function json(url) {
    const res = await fetch(url,{signal:AbortSignal.timeout(6000)});
    if (!res.ok) throw Error('Source unavailable');
    return res.json();
  }
  // Fixed, geographic, north-up diagram. Linework and plotted ship fixes are distinct.
  const canvas = ([lat,lon]) => [75+(lon+83.908)*3650,52+(43.649-lat)*4920];
  const pairs = points => points.map(p=>canvas(p).map(x=>x.toFixed(1)).join(',')).join(' ');
  function draw(data, sample) {
    const svg = element('svg',{viewBox:'0 0 430 482',role:'img','aria-label':sample.mapDescription});
    svg.append(element('title',{},sample.title),element('desc',{},sample.mapDescription));
    const crop=data.channel.filter(p=>p[0]>=43.566);
    svg.append(element('polyline',{points:pairs(crop),class:'nwn'}));
    for (const line of sample.lines) {
      if (line.length<2) continue;
      svg.append(element('polyline',{points:pairs(line),class:'track'}));
      const [x,y]=canvas(line.at(-1)); svg.append(element('circle',{cx:x,cy:y,r:4,class:'track-dot'}));
    }
    const [px,py]=canvas(data.park);
    svg.append(element('line',{x1:px-25,y1:py-6,x2:px+20,y2:py+3,class:'map-line'}));
    svg.append(element('circle',{cx:px,cy:py,r:6,class:'park'}));
    svg.append(element('text',{x:px+21,y:py+8,class:'map-copy'},'Wenonah Park'));
    for(const dock of data.docks) {
      const [x,y]=canvas(dock.point);
      svg.append(element('circle',{cx:x,cy:y,r:3.6,class:'dock'}));
    }
    svg.append(element('text',{x:306,y:36,class:'map-copy'},'Saginaw Bay'));
    svg.append(element('text',{x:267,y:253,class:'map-copy'},'Lower-river docks'));
    svg.append(element('text',{x:36,y:413,class:'map-copy'},'Upper river'));
    svg.append(element('text',{x:24,y:28,class:'map-copy'},'↑ N'));
    map.replaceChildren(svg);
  }
  Promise.all([json('./corridor.json'),json('./replays.json')]).then(([data, archive])=>{
    window.SaginawShipEvidence.corridor(data); // Reject incomplete or malformed geometry.
    if (!Array.isArray(archive?.samples) || !archive.samples.length ||
        archive.samples.some(s=>!Array.isArray(s.lines) || !s.lines.every(l=>Array.isArray(l) &&
          l.every(p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite))))) throw Error('Replay unavailable');
    const label=document.createElement('label'),select=document.createElement('select');
    select.id='replay-example';
    select.className='scenario-select';
    label.className='scenario-label';
    label.htmlFor=select.id;
    label.textContent='Replay a real voyage';
    archive.samples.forEach((caseData,i)=>{
      const option=document.createElement('option');
      option.value=String(i);
      option.textContent=caseData.title;
      select.append(option);
    });
    function render() {
      const sample=archive.samples[Number(select.value)];
      const strong=document.createElement('strong');
      strong.textContent=sample.result+' ';
      result.replaceChildren(strong,document.createTextNode(sample.explanation));
      draw(data,sample);
    }
    select.addEventListener('change',render);
    controls.append(label,select);
    controls.hidden=false;
    render();
  }).catch(()=>{
    result.textContent='Historical replay unavailable. The public-view links and live passage list still work.';
  });
})();
