'use strict';

const { islandVisit, tideVisit } = require('./visit-windows.cjs');
const { coastal } = require('../../lib/fieldstate');
const island = require('../../public/assets/mackinac-ferry-decision');
const { fitWindows } = require('@izworskic/national-outdoor-core/windows/v1');
const date = '2026-06-21';
const at = h => Date.parse(date + 'T00:00Z') + h * 3600000;

// Fixed synthetic data. These are not published departures or live tides.
function ferryInput() {
  const key = 'sheplers-mackinaw';
  const row = {start:date,end:date,out:[540,600],back:[840,930]};
  return { date, nowMs:at(11), durationMinutes:240, route:key,
    trip:{trip:'day',adults:2,origin:'lower',arrive:'08:00',by:'15:30'},
    feed:{schema:1,fares:{},schedules:{[key]:{checked:date,data:[row]}}} };
}

function tideInput() {
  const predictions = Array.from({length:24},(_,h)=>({
    t:date + ' ' + String(h).padStart(2,'0') + ':00',
    v:h >= 11 && h <= 13 ? '0' : '3'
  }));
  return { date, spotId:'la-jolla-cove', nowMs:at(17), durationMinutes:90,
    arrivalMs:at(17), returnByMs:at(22), returnMinutes:30,
    forecast:{ station:'9410230',product:'predictions',units:'english',time_zone:'lst_ldt',
      datum:'MLLW',interval:'h',predictions,checkedMs:at(16),expiresMs:at(23) } };
}

function originalTide(input) {
  const spot = coastal.TIDEPOOL_SPOTS.find(s=>s.id===input.spotId);
  const localTime = require('../../public/assets/daylight-core').localMinutes(input.nowMs,spot.timeZone);
  const observedTime = input.date + ' ' + [Math.floor(localTime/60),localTime%60]
    .map(v=>String(v).padStart(2,'0')).join(':');
  return coastal.analyzeTidepoolSpot(spot, {hourly:input.forecast.predictions,
    observedFt:3, observedTime}).nextWindow;
}

function register(check) {
  check('windows@1','two disjoint visits cannot add up',null,()=>fitWindows({
    subject:'visit',required:['daylight'],nowMs:0,durationMs:60,
    sources:[{subject:'visit',id:'daylight',kind:'constraint',state:'ranges',
      ranges:[{startMs:10,endMs:45},{startMs:50,endMs:85}]}]
  }).reason,'too_short');

  check('island-visit@1','island minutes after boarding allowance',ferryInput(),input=>{
    const plan = island.compare({...input.trip,date},input.feed,{today:date,now:420});
    return plan.options.find(o=>o.key===input.route).usable;
  },344,{candidate:input=>{
    const [win] = islandVisit(input).windows;
    return (win.endMs-win.startMs)/60000;
  }});

  // Only compare whether a window is shown. The original product makes
  // no claim to check the duration or personal return deadline.
  const candidate = input => {
    const result = tideVisit(input);
    return result.status === 'fits' ? 'window' : result.status;
  };
  const current = input => originalTide(input) ? 'window' : 'no-fit';
  check('tide-visit@1','consecutive daytime low samples',tideInput(),current,'window',{candidate});
  check('tide-visit@1','all daylight windows elapsed',{...tideInput(),nowMs:at(21)},current,'no-fit',
    {known:'window',candidate});
  const gap = tideInput();
  gap.forecast.predictions.splice(12,1);
  check('tide-visit@1','missing middle prediction',gap,current,'unknown',{known:'window',candidate});
}
module.exports = { ferryInput, tideInput, originalTide, register };
