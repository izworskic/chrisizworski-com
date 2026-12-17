/* Pair a station's depth, snowfall and change on the same observing day.
 * This context never enters routing, a grooming grade or a ride score. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./snowmobile-comparison.js'));
  else root.SnowmobileRide=factory(root.SnowmobileComparison);
})(globalThis,function(comparison){
  'use strict';
  const HOUR=3600000,DAY=24*HOUR;
  const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Detroit'});
  function miles(a,b){
    const rad=Math.PI/180;
    const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
    return 7917.6*Math.asin(Math.sqrt(h));
  }
  function valid(value){return value==='T'||(Number.isFinite(value)&&value>=0&&value<=300);}
  function stationAt(hub,data,now=Date.now()){
    const age=now-Date.parse(data?.checked);
    if(!(age>=-300000&&age<=2*HOUR)||!Array.isArray(data?.rows)||!Array.isArray(data.dates)||data.dates.length!==2)return null;
    const today=Date.parse(calendar.format(now));
    const days=data.dates.map(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)?Date.parse(d):NaN);
    if(!days.every((d,i)=>Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===data.dates[i])||
       days[1]-days[0]!==DAY||days[1]!==Date.parse(calendar.format(Date.parse(data.checked))))return null;
    let nearest=null;
    for(const row of data.rows){
      if(!Number.isFinite(row?.lat)||!Number.isFinite(row?.lon)||typeof row.name!=='string'||!row.name.trim()||
        row.lat<41.5||row.lat>48.5||row.lon< -91||row.lon> -82||!Array.isArray(row.days)||row.days.length!==2)continue;
      const distance=miles(hub,row);
      if(!(distance<=25))continue;
      for(const i of [1,0]){
        if(days[i]>today||today-days[i]>DAY||!Array.isArray(row.days[i]))continue;
        const [depth,snow]=row.days[i];
        if(!valid(depth))continue;
        const date=data.dates[i];
        if(nearest&&(nearest.date>date||(nearest.date===date&&nearest.distance<=distance)))break;
        const prior=i===1&&Array.isArray(row.days[0])?row.days[0][0]:null;
        nearest={name:row.name,date,distance,depth,snow:valid(snow)?snow:null,
          change:valid(prior)&&Number.isFinite(prior)&&Number.isFinite(depth)?Math.round((depth-prior)*10)/10:null};
        break;
      }
    }
    return nearest;
  }
  function contrast(station,outlook){
    if(!station)return 'No recent depth reading within 25 miles. Check the local report before towing.';
    const {snow,depth,change}=station;
    if(snow>0&&(depth===0||depth==='T'))return 'Snow fell, but the station found little left on the ground. Ask the club about the base.';
    if(snow>0&&change!==null&&change<=0)return 'New snow fell without adding depth at this station. Check the trail base with the club.';
    if(change<0)return 'Snow depth fell by '+Math.abs(change)+'″ since the previous reading. Check for thin stretches.';
    const warmHours=outlook?.days?.[0]?.temperature?.aboveFreezingHours;
    if(Number.isFinite(warmHours)&&warmHours>0&&depth>0)
      return 'Snow is on the ground, but the forecast calls for time above freezing. Recheck the surface before towing.';
    if(change>0)return 'The station gained '+change+'″ of depth since the previous reading. Check when the groomer last passed.';
    if(depth===0||depth==='T')return 'Little or no cover at the station. Check the exact stretch you plan to ride.';
    return 'Check the club report for the packed trail base and last grooming pass.';
  }
  function report(hub,bundle,depths,clubData,now=Date.now()){
    const station=stationAt(hub,depths,now);
    const fresh=comparison.bundleFresh(bundle,now);
    const r=fresh&&Array.isArray(bundle.regions)?bundle.regions.find(item=>item?.key===hub.key):null;
    const club=comparison.clubEvidence(clubData,hub.key,now);
    const recency=field=>((a,b)=>(b[field]||'').localeCompare(a[field]||''));
    const groom=club?.reports.filter(item=>item.grooming).sort(recency('lastGroomedAt'))[0];
    const posting=club?.reports.filter(item=>item.state==='RECENT').sort(recency('reportedAt'))[0];
    const forecast=r&&!r.error&&comparison.currentOutlook(r.weather,now);
    const first=forecast?.days[0];
    const outlook=first&&Date.parse(first.startAt)===Date.parse(forecast.startAt)&&
      Date.parse(first.endAt)-Date.parse(first.startAt)===DAY&&Date.parse(first.startAt)<=now+HOUR?forecast:null;
    const info={station,change:contrast(station,outlook),outlook,club,groom,posting,trails:[],checked:r&&!r.error?bundle.generatedAt:null};
    const result=(state,title,reason)=>({...info,state,title,reason});
    if(!r||r.error)return result('unknown','Check the DNR map', 'Current trail checks are unavailable. Use the regional map and local sources below.');
    if(bundle.season?.active===false)return result('season','Plan for the next season','Designated trails run December 1 through March 31. Check restrictions again in season.');
    const checked=bundle.statewide?.closuresVerified===true;
    const decision=comparison.evaluate(r,{fresh,active:bundle.season?.active===true,closuresVerified:checked});
    const matches=r.restrictions;
    if(decision.state==='CLOSED'){
      info.trails=Array.isArray(matches?.trails)?matches.trails.filter(t=>typeof t==='string'&&t.length>0):[];
      const partial=!checked||!matches?.complete;
      return result('notice','DNR restrictions on mapped segments',partial?'Coverage is incomplete. Check the DNR map for other restrictions.':
        'Check the affected stretches before choosing a loop. Other trails need their own check.');
    }
    if(!checked||!matches?.complete||matches.matchedSegments!==0||!Number.isInteger(matches.checkedSegments)||matches.checkedSegments<=0||
       r.route?.legalVerification!=='CURRENT_LAYER_CHECKED'||bundle.season?.active!==true)
      return result('unknown','Closure check incomplete','Verify your route on the DNR map before setting out.');
    const next=decision.state==='AVOID'?'The surface reports argue against a long drive.':
      decision.state==='BORDERLINE'?'Conditions look marginal for a long drive.':
      decision.state==='CANDIDATE'?'Check the weakest stretch and last grooming before towing.':
      'The trail surface still needs a local check.';
    return result('check','No DNR closure matched',next+' Check signs and local restrictions.');
  }
  return {stationAt,contrast,report};
});
