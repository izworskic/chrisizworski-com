'use strict';

// Offline only. The real engines remain the sole source of public answers.
// Every request is for one date, one place and one uninterrupted activity.
const { fitWindows } = require('@izworskic/national-outdoor-core/windows/v1');
const { number } = require('@izworskic/national-outdoor-core/observations/v1');
const island = require('../../public/assets/mackinac-ferry-decision');
const { ZONES } = require('../../lib/mackinac-island/spatial');
const { localInstant } = require('../../public/assets/ferry-planning-core');
const solar = require('../../public/assets/daylight-core');
const { TIDEPOOL_SPOTS } = require('../../lib/fieldstate/coastal-hydro');

const minute = 60000;
const hour = 60 * minute;
const validDate = date => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
const scheduleMinute = v => Number.isInteger(v) && v >= 0 && v < 1440;
const clock = ms => Number.isSafeInteger(ms) && Math.abs(ms) < 8640000000000000;
const unknown = reason => ({ status: 'unknown', reason, windows: [] });
const range = (startMs, endMs) => ({ startMs, endMs });
const hhmm = minutes => [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':');

// These US pilot sites use one-hour DST changes. A repeated clock label
// without an offset does not identify a unique instant.
function at(date, minutes, zone) {
  const t = localInstant(date, hhmm(minutes), zone);
  if (!clock(t)) return null;
  for (const alt of [t-hour,t+hour]) {
    if (solar.localDate(alt, zone) === date && solar.localSeconds(alt, zone) === minutes * 60) return null;
  }
  return t;
}

function visit({ nowMs, date, durationMinutes }, subject, place, report, trip) {
  const day = solar.riseSet(date, place.lat, place.lon, place.timeZone);
  const daylight = { id:'daylight', kind:'constraint', subject, state:'ranges',
    ranges:[range(Math.ceil(day.rise), Math.floor(day.set))] };
  if (!Number.isFinite(day.rise) || !Number.isFinite(day.set)) daylight.state = 'unknown';
  return fitWindows({ subject, nowMs, durationMs:durationMinutes * minute,
    required:report.id === 'timetable' ? ['timetable','daylight'] : ['predictions','daylight','trip'],
    sources:[{...report,subject}, daylight, ...(trip ? [{...trip,subject,kind:'constraint'}] : [])] });
}

function validRequest(req) {
  return clock(req?.nowMs) && Number.isInteger(req.durationMinutes) && req.durationMinutes > 0 &&
    validDate(req.date);
}

// Use only one route, port and date. The planner still owns arrival,
// parking, Sunday exceptions, ride length and the island boarding buffer.
function islandVisit(req) {
  if (!validRequest(req) || req.trip?.trip !== 'day') return unknown('day_trip_required');
  const { trip, date, nowMs, route, feed } = req;
  if (typeof route !== 'string' ||
      !/^(?:(?:arnold|sheplers)-(?:mackinaw|stignace)|(?:classic|winter)-stignace)$/.test(route)) {
    return unknown('route');
  }
  const zone = 'America/Detroit';
  const today = solar.localDate(nowMs,zone);
  const entry = feed?.schedules?.[route];
  if (!entry || typeof entry.checked !== 'string' || feed.schema !== 1 || !Array.isArray(entry.data) ||
      !entry.data.every(r => validDate(r?.start) && validDate(r.end) && r.start <= r.end)) return unknown('schedule');
  const rows = entry.data.filter(row => row.start <= date && date <= row.end);
  if (rows.length !== 1 || !['out','back'].every(key => Array.isArray(rows[0][key]) &&
      rows[0][key].every((v,i,list) => scheduleMinute(v) && (!i || v > list[i-1]))) ||
      (rows[0].exceptSunday != null && (!Array.isArray(rows[0].exceptSunday) ||
        !rows[0].exceptSunday.every(scheduleMinute))) ||
      ['closed','conflict'].some(k=>k in rows[0] && typeof rows[0][k] !== 'boolean')) return unknown('schedule');

  const report = { id:'timetable', kind:'report', checkedMs:at(entry.checked,0,zone) };
  if (!clock(report.checkedMs) || date < today) return unknown('schedule_date');
  // The existing reader accepts the check date and the seven following local dates.
  report.expiresMs = at(solar.addDays(entry.checked,8),0,zone);
  const subject = 'mackinac:' + route + ':' + date;
  const place = { ...ZONES.downtown, timeZone:zone };
  // Isolate this sailing. Unknown fares or unrelated services cannot
  // supply or block a time-only comparison. Never infer a ticket price.
  const timetable = { schema:1, fares:{}, schedules:{[route]:entry} };
  const plan = island.compare({...trip,date},timetable,{
    today,now:Math.ceil((solar.localSeconds(nowMs,zone) + nowMs % 1000 / 1000) / 60)
  });
  if (plan.closures?.length && rows[0].closed === true) return visit(req,subject,place,{...report,state:'closed'});
  const option = plan.options.find(o => o.key === route);
  if (!option || option.partial) return unknown('schedule');
  if (option.conflict || !option.route.ride) return unknown('crossing_unconfirmed');
  if (!option.paired) return visit(req,subject,place,{...report,state:'none'});
  const departure = at(date,option.out[0],zone);
  const home = at(date,option.returns.at(-1),zone);
  if (!clock(departure) || !clock(home)) return unknown('clock');
  const startMs = departure + option.route.ride * minute;
  const endMs = home - (option.minimum - option.route.ride) * minute;
  return visit(req,subject,place,{...report,state:'ranges',ranges:[range(startMs,endMs)]});
}

// Prediction-only comparison. No current water measurement, surge inference,
// verified trail access or advice to cross. Bind metadata to the originating
// CO-OPS request. Local-time dates with ambiguous or missing hours are held.
function tideVisit(req) {
  if (!validRequest(req)) return unknown('request');
  const { spotId, date, forecast, arrivalMs, returnByMs, returnMinutes } = req;
  const spot = TIDEPOOL_SPOTS.find(s => s.id === spotId);
  if (!spot || forecast?.station !== spot.station || forecast.product !== 'predictions' ||
      forecast.datum !== 'MLLW' || forecast.units !== 'english' || forecast.interval !== 'h' ||
      forecast.time_zone !== 'lst_ldt' || !Array.isArray(forecast.predictions)) return unknown('forecast_scope');
  if (!clock(arrivalMs) || !clock(returnByMs) || !Number.isInteger(returnMinutes) ||
      returnMinutes < 0 || returnMinutes >= 1440 || returnByMs <= arrivalMs ||
      solar.localDate(arrivalMs,spot.timeZone) !== date ||
      solar.localDate(returnByMs-1,spot.timeZone) !== date) return unknown('trip_limits');

  const readings = new Map();
  for (const row of forecast.predictions) {
    if (typeof row?.t !== 'string' || !/^\d{4}-\d\d-\d\d (?:[01]\d|2[0-3]):00$/.test(row.t)) return unknown('prediction_time');
    if (!row.t.startsWith(date + ' ')) continue;
    const value = number(row.v);
    if (value === null || readings.has(row.t)) return unknown('prediction_value');
    readings.set(row.t,value);
  }
  if (readings.size !== 24) return unknown('coverage');
  const ranges = [];
  let first, previous;
  for (let i = 0; i < 24; i++) {
    const t = at(date,i*60,spot.timeZone);
    if (!clock(t)) return unknown('clock');
    if (readings.get(date + ' ' + hhmm(i*60)) <= spot.exposeFt) {
      first ??= t;
    } else if (first !== undefined) {
      // End at the last qualifying sample, never at the first high point.
      if (previous > first) ranges.push(range(first,previous));
      first = undefined;
    }
    previous = t;
  }
  if (first !== undefined && previous > first) ranges.push(range(first,previous));
  const report = { id:'predictions', kind:'report', checkedMs:forecast.checkedMs, expiresMs:forecast.expiresMs,
    ...(ranges.length ? { state:'ranges', ranges } : { state:'none' }) };
  // Keep the entire return allowance inside ALL three limits.
  const trip = { id:'trip', state:'ranges', ranges:[range(arrivalMs,returnByMs)] };
  return visit({...req,durationMinutes:req.durationMinutes + returnMinutes},
    'tide:' + spot.id + ':' + date,spot,report,trip);
}

module.exports = { islandVisit, tideVisit };
