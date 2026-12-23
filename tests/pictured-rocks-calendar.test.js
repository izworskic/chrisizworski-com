'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const calendar=require('../public/assets/pictured-rocks-v5.js');
const {check}=require('../scripts/check-pictured-rocks-schedule.cjs');
const today='2026-12-18';
const times=date=>calendar.cruiseTruth(date,today).slots.map(s=>s.time);

test('all 170 dates round trip to 1,416 unique daily timetable entries',()=>{
  let days=0,count=0;
  for(let ms=Date.parse('2027-01-01');ms<Date.parse('2028-01-01');ms+=86400000){
    const date=new Date(ms).toISOString().slice(0,10);
    const departures=times(date);
    if(date<'2027-05-08'||date>'2027-10-24'){
      assert.deepEqual(departures,[],date);
      continue;
    }
    days++;
    assert.ok(departures.length>0,date);
    assert.deepEqual(departures,[...new Set(departures)].sort(),date);
    for(const time of departures){
      const trip=calendar.commitment(date,time,today);
      assert.equal(trip.code,'SCHEDULE_SELECTED_NOT_BOOKED');
      assert.equal(trip.truth.sourceChecked,today);
      assert.equal(trip.returnEstimate,null);
      assert.deepEqual([trip.adultFare,trip.childFare,trip.infantFare],[60,23,1]);
      count++;
    }
  }
  assert.equal(days,170);
  assert.equal(count,1416);
});
test('published date boundaries including holiday weekends, summer changes and fall evenings',()=>{
  const boundaries=[
    ['05-08',2,'14:00','17:00'],['05-15',4,'10:00','17:00'],['05-29',11,'10:00','19:45'],
    ['05-31',7,'10:00','20:00'],['06-19',11,'10:00','20:00'],['07-17',11,'10:00','19:45'],
    ['08-07',11,'10:00','19:30'],['08-14',9,'10:00','19:15'],['08-21',9,'10:00','19:00'],
    ['08-28',9,'10:00','18:45'],['09-04',11,'09:00','18:45'],['09-06',8,'10:00','18:30'],
    ['09-13',8,'10:00','18:15'],['09-20',8,'10:00','18:00'],['09-27',8,'10:00','17:45'],
    ['10-04',8,'10:00','17:30'],['10-11',6,'10:00','17:15'],['10-18',6,'10:00','17:00']
  ];
  for(const [md,count,first,last] of boundaries){
    const row=times('2027-'+md);
    assert.deepEqual([row.length,row[0],row.at(-1)],[count,first,last],md);
  }
  assert.ok(times('2027-07-16').includes('17:00'));
  assert.ok(!times('2027-07-17').includes('17:00'));
  assert.ok(times('2027-08-06').includes('17:15'));
  assert.ok(times('2027-09-19').includes('16:15'));
  assert.deepEqual(times('2027-10-24'),['10:00','11:00','13:00','14:00','15:30','17:00']);
});
test('dock target, boarding time and late arrivals remain separate from any ticket claim',()=>{
  const d='2027-07-15';
  const selected=calendar.commitment(d,'14:00',today);
  assert.deepEqual([selected.checkIn,selected.boarding],['13:15','13:45']);
  assert.equal(calendar.commitment(d,'14:00',d,'13:15').shortNotice,false);
  assert.equal(calendar.commitment(d,'14:00',d,'13:16').shortNotice,true);
  assert.equal(calendar.commitment(d,'14:00',d,'14:00').slot,null);
  assert.equal(calendar.cruiseTruth(d,d,'20:00').code,'DAY_ENDED');
  assert.equal(calendar.nowDetroit(new Date('2027-07-15T18:00:00Z')),'14:00');
  assert.equal(calendar.todayDetroit(new Date('2027-07-16T02:00:00Z')),d);
});
test('outside the published windows the planner gives no departure, fare or arrival time',()=>{
  for(const [date,time] of [['2027-02-29','10:00'],['2027-05-07','14:00'],['2027-07-17','17:00'],
    ['2027-10-25','10:00'],['2028-07-15','10:00'],['2027-09-04','']]){
    const c=calendar.commitment(date,time,today);
    assert.equal(c.slot,null);
    assert.equal(c.checkIn,undefined);
    assert.equal(c.adultFare,undefined);
  }
});
test('source check rejects changed seasons, clocks, fares or boarding rules without publishing',()=>{
  const names=['','Jan','Feb','Mar','Apr','May','June','July','Aug','Sep','Oct'];
  const day=d=>names[+d.slice(5,7)]+' '+Number(d.slice(8));
  const rows=calendar.season2027.rows.map(([a,b,t])=>'<h3>'+day(a)+' &ndash; '+day(b)+'</h3>'+
    t.split(' ').map(x=>'<a>'+calendar.formatTime(x)+'</a>').join(''));
  const input=['2027 Pictured Rocks Cruise Schedule',...rows,'Boat Amenities','100 City Park Drive',
    'Arrive at least 30-45 minutes. Boarding begins 15 minutes before.',
    'Adults (13+) $60. Children $23. Infants $1.'].join('\n');
  assert.equal(check(input),18);
  for(const [from,to] of [['2027','2028'],['2:00 PM','3:00 PM'],['$60','$62'],['15 minutes','10 minutes']])
    assert.throws(()=>check(input.replace(from,to)));
});
