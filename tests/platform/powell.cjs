'use strict';
// Synthetic provider payload. Includes similarly named rows that must never
// supply a status to a different launch.
function table() {
  const row = (name, motorized = 'CLOSED', nonMotorized = 'CLOSED', houseboats = motorized) => ({
    name, motorized, nonMotorized, houseboats, thresholdConflict: false, minSafe: 3520
  });
  return {
    ok: true, id: 'lake-powell-ramp-status',
    source: {url:'https://www.nps.gov/glca/learn/changing-lake-levels.htm'},
    sourcePublishedDate:'2026-12-18',
    sourceExcerpt:'Lake Level Effects to Launch Ramps and Services Location Availability Minimum Safe Elevation More Information Houseboats Small Motorized Vessels Non-motorized Vessels',
    ramps:[
      row('Wahweap Stateline Auxiliary Launch Ramp','OPEN','CLOSED','AT YOUR OWN RISK'),
      row('Wahweap Main Launch Ramp','CLOSED','AT YOUR OWN RISK'),
      row('Bullfrog North Launch Ramp','AT YOUR OWN RISK','AT YOUR OWN RISK'),
      row('Antelope Point Public Launch Ramp'),
      row('Halls Crossing Launch Ramp'),
      row('Wahweap Stateline Launch Ramp','OPEN','OPEN'),
      row('Antelope Point Business Ramp','OPEN','OPEN'),
      row('Bullfrog Main Launch Ramp Spur','OPEN','OPEN'),
      ...Array.from({length:5},(_,i)=>row('Other launch '+i))
    ]
  };
}
module.exports = { table };
