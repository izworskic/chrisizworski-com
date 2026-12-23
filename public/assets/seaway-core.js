/* Shared Seaway display math. Observations, examples, and reference geometry stay separate. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SeawayCore=factory();})(typeof window==='object'?window:this,function(){
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function fresh(v,now=Date.now()) {if(!v||typeof v.mmsi!=='string')return false;const age=now-Date.parse(v.seen);return /^(?!000000000)\d{9}$/.test(v.mmsi)&&Number.isFinite(age)&&age>=-60000&&age<=1800000&&Number.isFinite(v.lat)&&Number.isFinite(v.lon)&&Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180;}
  function visible(vessels,region,query='',kind='all',now=Date.now()) {
    const term=query.trim().toLowerCase();
    return vessels.filter(v=>fresh(v,now)&&(region==='all'||v.regionIds?.includes(region))&&(!term||(v.name||'').toLowerCase().includes(term)||v.mmsi.includes(term))&&(kind!=='cargo'||(v.shipType>=70&&v.shipType<90)));
  }
  function emptyReportState({loading=false,unavailable=false,filtered=false}={}) {
    if(loading)return {title:'Checking the river…',text:'Recent ship reports are still arriving. While we listen, explore a lock or choose a public place to watch.'};
    if(unavailable)return {title:'The receiver is out of reach.',text:'We cannot check this stretch right now. This does not tell us whether ships are present. Try Refresh or check the official transit information.'};
    return filtered?{title:'Try a wider search.',text:'No fresh received report matches these filters. Clear the ship search or show all reporting vessels.'}:{title:'No recent AIS report received.',text:'The provider returned no qualifying position for this stretch in the past 30 minutes. Receiver coverage here is not verified; this does not establish whether ships are present. Check official transit information or another river region.'};
  }
  function motion(v) {return !Number.isFinite(v.speedKnots)?'Speed unreported':v.speedKnots<0.5?'Slow or stopped':v.speedKnots.toFixed(1)+' kn reported';}
  function direction(v) {
    const bearing=Number.isFinite(v.heading)?v.heading:Number.isFinite(v.speedKnots)&&v.speedKnots>=.5&&Number.isFinite(v.course)?v.course:null;
    if(bearing===null)return 'Heading unreported';
    return ['N','NE','E','SE','S','SW','W','NW'][Math.round(bearing/45)%8]+(Number.isFinite(v.heading)?' reported heading':' course over ground');
  }
  function distance(a,b) {
    const r=Math.PI/180,dlat=(b.lat-a.lat)*r,dlon=(b.lon-a.lon)*r;
    return 6371*2*Math.asin(Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlon/2)**2));
  }
  // Straight-line proximity to a reference point, never channel miles or turn order.
  // Input is the current filtered, server-deduplicated list for the chosen stretch.
  function lockWatch(lock,vessels,now=Date.now()) {
    const nearby=visible(vessels,lock.region,'','all',now)
      .map(v=>({v,km:distance(lock,v)}))
      .filter(item=>item.km<=5)
      .sort((a,b)=>a.km-b.km||Date.parse(b.v.seen)-Date.parse(a.v.seen));
    return {count:nearby.length,closest:nearby[0]||null};
  }
  function orderLink(base,lock){
    if(!Number.isInteger(lock?.orderLocation))return base;
    return base+'?LocationId='+lock.orderLocation;
  }
  function fit(length,beam) {
    if(!Number.isFinite(length)||!Number.isFinite(beam)||length<=0||beam<=0||length>500||beam>100)return null;
    return {length,beam,remainingLength:233.5-length,remainingBeam:24.4-beam,withinReference:length<=233.5&&beam<=24.4};
  }
  function monthly(rows,year,field='vessel_transits') {
    return Array.from({length:12},(_,i)=>{
      const key=year+'-'+String(i+1).padStart(2,'0')+'-01';
      const r=rows.find(x=>x.month?.slice(0,10)===key),raw=r?.[field];
      const value=raw===undefined||raw===null||raw===''?null:Number(raw);
      return {month:i+1,value:Number.isFinite(value)?value:null};
    });
  }
  // Educational sequence, not elapsed real lockage time. Lower water is left,
  // upper water right. A downbound vessel reverses entry, water change and exit.
  function lockFrame(progress,lift=11.6,down=false) {
    const p=clamp(Number(progress)||0,0,100),high=200-clamp(lift,0,15)*7;
    const change=clamp((p-35)/35,0,1),start=down?high:200,end=down?200:high;
    const water=p<35?start:p>70?end:start+(end-start)*change;
    let x=p<25?(-110+(p/25)*465):p>80?355+((p-80)/20)*465:355;
    if(down)x=710-x;
    const stage=p<25?0:p<35?1:p<70?2:p<80?3:4;
    return {progress:p,stage,water,x,high,lowerOpen:down?p>=80:p<25,upperOpen:down?p<25:p>=80,changing:p>=35&&p<70};
  }
  // The ordered reference is geographic, not an inferred voyage or live ETA.
  const CORRIDOR=['montreal','beauharnois','massena','iroquois','thousand-islands'];
  function journeyContext(v,regions,selectedRegion='all') {
    const memberships=Array.isArray(v?.regionIds)?v.regionIds:[];
    const id=selectedRegion!=='all'&&memberships.includes(selectedRegion)?selectedRegion:CORRIDOR.find(x=>memberships.includes(x));
    const index=CORRIDOR.indexOf(id);
    const name=regions?.find(r=>r.id===id)?.name||'Unidentified river stretch';
    const neighbor=offset=>{
      const next=CORRIDOR[index+offset];
      return next?{id:next,name:regions?.find(r=>r.id===next)?.name||next}:null;
    };
    return {id:id||null,name,index,upbound:index<0?null:neighbor(1),downbound:index<0?null:neighbor(-1),
      meaning:'This is the chapter where a recent receiver heard the vessel. The next chapter depends on its actual voyage and may not be the next place it calls.',
      directionVerified:false,etaVerified:false};
  }

  // Group *actual* received AIS positions by projected screen distance, never
  // by invented harbor coordinates. The original reports remain selectable.
  // Union-find makes grouping independent of upstream sort order.
  function groupMapReports(vessels,project,radius=58,selectedMmsi=null) {
    const valid=vessels.map(v=>({v,point:project(v)}))
      .filter(x=>Number.isFinite(x.v.lat)&&Number.isFinite(x.v.lon)&&Number.isFinite(x.point?.x)&&Number.isFinite(x.point?.y));
    const parent=valid.map((_,i)=>i);
    function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
    function union(i,j){const a=root(i),b=root(j);if(a!==b)parent[b]=a;}
    const radiusSq=Math.max(0,radius)**2;
    for(let i=0;i<valid.length;i++)for(let j=i+1;j<valid.length;j++){
      if(String(valid[i].v.mmsi)===String(selectedMmsi)||String(valid[j].v.mmsi)===String(selectedMmsi))continue;
      const dx=valid[i].point.x-valid[j].point.x,dy=valid[i].point.y-valid[j].point.y;
      if(dx*dx+dy*dy<=radiusSq)union(i,j);
    }
    const grouped=new Map();
    for(let i=0;i<valid.length;i++){
      const key=root(i);if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(valid[i].v);
    }
    return [...grouped.values()].map(items=>{
      items.sort((a,b)=>String(a.mmsi).localeCompare(String(b.mmsi)));
      const lat=items.reduce((n,v)=>n+v.lat,0)/items.length;
      const lon=items.reduce((n,v)=>n+v.lon,0)/items.length;
      return {id:items.map(v=>String(v.mmsi)).join(':'),count:items.length,lat,lon,
        bounds:[[Math.min(...items.map(v=>v.lat)),Math.min(...items.map(v=>v.lon))],
          [Math.max(...items.map(v=>v.lat)),Math.max(...items.map(v=>v.lon))]],
        vessels:items};
    });
  }

  return {fresh,visible,lockWatch,orderLink,groupMapReports,emptyReportState,motion,direction,distance,fit,monthly,lockFrame,clamp,journeyContext,CORRIDOR};
});
