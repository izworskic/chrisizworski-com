(function () {
  'use strict';
  const by = id => document.getElementById(id);
  const controls = by('replay-controls'), result = by('replay-result'), map = by('ship-map');
  const fixControls = by('fix-controls');
  const svgNS = 'http://www.w3.org/2000/svg';
  const tz = new Intl.DateTimeFormat('en-US',{timeZone:'America/Detroit',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const verifiedFix = p => Array.isArray(p) && p.length===2 &&
    p.every(Number.isFinite) && p[0]>=43.48 && p[0]<=43.66 && p[1]>=-83.99 && p[1]<=-83.8;

  function element(name, attrs, label, ns=svgNS) {
    const e = ns ? document.createElementNS(ns,name) : document.createElement(name);
    for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,String(v));
    if (label) e.textContent = label;
    return e;
  }

  async function json(url) {
    const res = await fetch(url,{signal:AbortSignal.timeout(6000)});
    if (!res.ok) throw Error('Source unavailable');
    return res.json();
  }

  // Geographic, locally scaled WGS84 at this latitude. The field map uses
  // the region's actual coordinates; it never extrapolates a vessel fix.
  const canvas = ([lat,lon]) => [75+(lon+83.908)*3650,52+(43.649-lat)*4920];
  const pairs = points => points.map(p=>canvas(p).map(x=>x.toFixed(1)).join(',')).join(' ');
  const ringPath = rings => rings.map(ring =>'M'+pairs(ring).replaceAll(' ',' L')+' Z').join(' ');
  function draw(data, sample, fix, focused) {
    const [x,y]=canvas(fix.point);
    const viewBox=focused ? [x-98,y-110,196,220].join(' ') : '0 0 430 482';
    const svg = element('svg',{viewBox,role:'img','aria-label':sample.mapDescription});
    svg.append(element('title',{},sample.title),element('desc',{},sample.mapDescription));
    for(const rings of (data.waterAreas || [])) svg.append(element('path',{d:ringPath(rings),class:'banks','fill-rule':'evenodd'}));
    svg.append(element('polyline',{points:pairs(data.channel.filter(p=>p[0]>=43.566)),class:data.waterAreas?.length?'nwn nwn-center':'nwn'}));
    for (const line of sample.lines) {
      if (line.length>=2) svg.append(element('polyline',{points:pairs(line),class:'track'}));
    }
    const [px,py]=canvas(data.park);
    svg.append(element('line',{x1:px-25,y1:py-6,x2:px+20,y2:py+3,class:'map-line'}));
    for(const spot of data.viewpoints||[]) {
      const [sx,sy]=canvas(spot.point);
      const marker=element('g',{'aria-hidden':'true'});
      marker.append(element('title',{},spot.name),element('circle',{cx:sx,cy:sy,r:9,class:'park'}),
        element('text',{x:sx,y:sy+3.4,class:'spot-number','text-anchor':'middle'},String(spot.number)));
      svg.append(marker);
    }

    for(const dock of data.docks) {
      const [dx,dy]=canvas(dock.point);
      svg.append(element('circle',{cx:dx,cy:dy,r:3.6,class:'dock'}));
    }
    if (!focused) for (const [lx,ly,label] of [[310,36,'Saginaw Bay'],[264,253,'Lower-river docks'],[36,413,'Upper river'],[24,28,'↑ N']])
      svg.append(element('text',{x:lx,y:ly,class:'map-copy'},label));
    // Shared Soo Locks/Duluth silhouettes. Only a validated archived type/length
    // controls shape and size; no ship direction is inferred from the icon.
    const silhouette = window.SeawayVesselIcons?.icon(sample.vessel,{zoom:12,selected:true});
    svg.append(element('line',{x1:x,y1:y,x2:x,y2:y-19,class:'ship-leader'}));
    svg.append(element('circle',{cx:x,cy:y,r:4,class:'track-dot'}));
    if(silhouette && typeof silhouette.html==='string') {
      const icon = new DOMParser().parseFromString(silhouette.html.replace('<svg ','<svg xmlns="'+svgNS+'" '),'image/svg+xml').documentElement;
      if(icon.localName==='svg') {
        const width = silhouette.size[0] * (focused ? .57 : .81), height=width/2;
        const group=element('g',{class:'archive-vessel '+silhouette.className,'aria-hidden':'true'});
        group.append(element('rect',{x:x-width/2-2,y:y-height-21,width:width+4,height:height+4,rx:4}));
        icon.setAttribute('x',String(x-width/2)); icon.setAttribute('y',String(y-height-19));
        icon.setAttribute('width',String(width)); icon.setAttribute('height',String(height));
        group.append(document.importNode(icon,true)); svg.append(group);
      }
    }
    map.replaceChildren(svg);
  }

  // Load the provider's own player only on an explicit click. The ordinary
  // watch page remains available if iframe playback is blocked or goes offline.
  const cam = by('saginaw-camera-toggle'), player = by('saginaw-camera-player');
  if (cam && player) {
    cam.hidden=false;
    cam.addEventListener('click',()=>{
      const loaded=cam.getAttribute('aria-expanded')==='true';
      if(loaded) {
        player.replaceChildren(); player.hidden=true;
      } else {
        const iframe=element('iframe',{
          src:'https://www.youtube-nocookie.com/embed/zWohYnhiBpg?rel=0',
          title:'City of Essexville Smith Park camera, lower Saginaw River',
          allow:'encrypted-media; fullscreen; picture-in-picture',
          allowfullscreen:'',referrerpolicy:'strict-origin-when-cross-origin'
        },null,null);
        player.replaceChildren(iframe); player.hidden=false;
      }
      cam.setAttribute('aria-expanded',String(!loaded));
      cam.textContent=loaded?'Load camera here':'Unload camera';
    });
  }

  Promise.all([json('./corridor.json'),json('./replays.json')]).then(([data,archive])=>{
    window.SaginawShipEvidence.corridor(data); // Reject incomplete or malformed geometry.
    const samples=archive?.samples;
    if (archive?.schema!==2 || !Array.isArray(samples) || !samples.length || samples.some(s=>
      !Array.isArray(s.fixes) || s.fixes.length<2 || s.fixes.some((f,i)=>{
        const t=window.GreatLakesAisEvidence.utcMs(f?.seen);
        return !verifiedFix(f?.point)||!Number.isFinite(t)||Date.parse('2025-01-01T00:00Z')>t||
          t>=Date.parse('2026-01-01T00:00Z') || (i>0&&t<=Date.parse(s.fixes[i-1].seen));
      }) || !Array.isArray(s.lines) || s.lines.some(l=>!Array.isArray(l)||!l.every(verifiedFix)))) throw Error('Replay unavailable');

    const node=(n,a,t)=>element(n,a,t,null);
    const label=node('label',{for:'replay-example',class:'scenario-label'},'Voyage');
    const select=node('select',{id:'replay-example',class:'scenario-select'});
    const fixLabel=node('label',{for:'replay-fix',class:'scenario-label'},'Recorded positions');
    const range=node('input',{type:'range',id:'replay-fix',min:0,step:1});
    const prev=node('button',{type:'button',class:'button secondary'},'Previous fix');
    const next=node('button',{type:'button',class:'button secondary'},'Next fix');
    const focus=node('button',{type:'button',class:'button secondary','aria-pressed':'false'},'Focus the ship');
    const position=node('output',{for:'replay-fix',id:'replay-fix-caption','aria-live':'polite'});
    const run=node('div',{class:'replay-steps'});
    run.append(prev,next,focus); fixControls.append(fixLabel,range,run,position);
    samples.forEach((caseData,i)=>select.append(node('option',{value:i},caseData.title)));

    let sample, i=0, focused=false;
    function update() {
      const fix=sample.fixes[i], info=window.SeawayVesselIcons;
      const length=info?.sizeBand(sample.vessel)==='unknown' || !info ? 'length not verified' : sample.vessel.lengthMeters+' m reported';
      const type=info?.KINDS.find(k=>k.kind===info.classify(sample.vessel))?.label ?? 'Type unknown';
      const date=tz.format(Date.parse(fix.seen));
      range.value=String(i);
      range.setAttribute('aria-valuetext',date+' · archived fix '+(i+1)+' of '+sample.fixes.length);
      position.textContent=date+' · '+type+' · '+length;
      // aria-disabled preserves keyboard focus if this click reaches an end.
      prev.setAttribute('aria-disabled',String(i===0)); next.setAttribute('aria-disabled',String(i===sample.fixes.length-1));
      draw(data,sample,fix,focused);
    }
    function render() {
      sample=samples[Number(select.value)];
      const strong=node('strong',{},sample.result+' ');
      result.replaceChildren(strong,document.createTextNode(sample.explanation));
      range.max=String(sample.fixes.length-1);
      const witness=sample.crossing?.secondFix?.seen;
      const witnessed=sample.fixes.findIndex(f=>f.seen===witness);
      i=witnessed>=0?witnessed:sample.fixes.length-1;
      update();
    }
    select.addEventListener('change',render);
    range.addEventListener('input',()=>{i=Number(range.value);update()});
    prev.addEventListener('click',()=>{if(i>0){i-=1;update()}});
    next.addEventListener('click',()=>{if(i<sample.fixes.length-1){i+=1;update()}});
    focus.addEventListener('click',()=>{focused=!focused;focus.setAttribute('aria-pressed',String(focused));focus.textContent=focused?'Show full river':'Focus the ship';update()});
    controls.append(label,select);
    controls.hidden=false;fixControls.hidden=false;
    render();
  }).catch(()=>{
    controls.hidden=true;fixControls.hidden=true;
    result.textContent='Historical replay unavailable. The public-view links and external passage list still work.';
  });
})();
