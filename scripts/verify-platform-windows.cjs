'use strict';

// Reproduce the comparison without provider calls. Optional saved NOAA
// files must match the documented station requests in the progress log.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { coastal } = require('../lib/fieldstate');
const local = require('../public/assets/ferry-planning-core');
const island = require('../public/assets/mackinac-ferry-decision');
const { islandVisit, tideVisit } = require('../tests/platform/visit-windows.cjs');
const { ferryInput, tideInput, originalTide } = require('../tests/platform/window-cases.cjs');
const { replay, exitCode } = require('../tests/platform/replay.cjs');

async function main(args) {
  const rows = await replay(['windows@1']);
  assert.equal(exitCode(rows,false),0,'Unexpected replay change');
  for (const r of rows.filter(r => r.status === 'HOLD')) console.log('HOLD', r.name, r.current, '->', r.shadow);

  const trip = ferryInput();
  const schedule = trip.feed.schedules[trip.route].data[0];
  schedule.out = [1200];
  schedule.back = [1410];
  trip.trip.by = '23:30';
  trip.durationMinutes = 120;
  const plan = island.compare({...trip.trip,date:trip.date,goal:trip.durationMinutes},trip.feed,{today:trip.date,now:420});
  const result = islandVisit(trip);
  console.log('Simulated ferry visit, total minutes', plan.options[0].usable,
    'whole daylight minutes', Math.floor(result.longestMs/60000), 'two-hour daylight activity', result.status);

  const tide = tideInput();
  console.log('Simulated tide predictions, original end', originalTide(tide)?.endT,
    'latest start with 30 min return', new Date(tideVisit(tide).windows[0].latestStartMs).toISOString());

  if (!args.length) return;
  if (args.length !== 2 || args[0] !== '--samples') throw Error('Usage: [--samples DIRECTORY]');
  const date = '2026-12-19';
  for (const id of ['la-jolla-cove','acadia-bar-island']) {
    const spot = coastal.TIDEPOOL_SPOTS.find(s=>s.id===id);
    const {predictions} = JSON.parse(fs.readFileSync(args[1]+'/'+spot.station+'.json','utf8'));
    const at = hm => local.localInstant(date,hm,spot.timeZone);
    // Input values come from the file. These evaluation and validity clocks
    // simulate a cached prediction. They never represent observation times.
    const forecast = {...tide.forecast,station:spot.station,predictions,
      checkedMs:at('09:00'),expiresMs:at('18:00')};
    const outcomes = ['10:00','12:00','14:00'].map(hm=>tideVisit({ ...tide,forecast,
      date,spotId:id,nowMs:at(hm),arrivalMs:at('10:00'),returnByMs:at('15:00') }));
    console.log('Saved predictions',spot.station,'at 10, 12 and 14 local',
      outcomes.map(r=>r.reason || r.status).join(', '));
    assert.deepEqual(outcomes.map(r=>r.status),['fits','no-fit','no-fit']);
    assert.equal(outcomes[0].windows[0].latestStartMs,at('11:00'));
    assert.equal(outcomes[1].longestMs,3600000);
  }
  const feed = JSON.parse(fs.readFileSync(args[1]+'/mackinac-ferry.json','utf8'));
  for (const day of [date,'2026-12-25']) {
    const visit = islandVisit({...trip,feed,date:day,route:'winter-stignace',
      trip:{trip:'day',adults:2,origin:'upper',arrive:'08:00'},nowMs:Date.parse(date+'T12:45Z')});
    console.log('Saved timetable',day,visit.status,visit.reason);
    assert.equal(visit.status,day===date?'unknown':'closed');
  }
}

main(process.argv.slice(2)).catch(err=>{console.error(err.message);process.exitCode=1;});
