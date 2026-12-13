'use strict';

// Pure NOAA-formula solar daylight & civil twilight calculator (zero external deps).
// Returns civilDawn, sunrise, sunset, civilDusk as local fractional hours (0-24) and formatted HH:MM strings.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function dayOfYear(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const start = Date.UTC(y, 0, 1);
  const cur = Date.UTC(y, (m || 1) - 1, d || 1);
  return Math.floor((cur - start) / 86400000) + 1;
}

function solveSolarHour(lat, lon, doy, zenithDeg, isRising, tzOffsetHours) {
  const lngHour = lon / 15;
  const t = doy + ((isRising ? 6 : 18) - lngHour) / 24;
  const M = 0.9856 * t - 3.289;
  let L = M + 1.916 * Math.sin(M * DEG) + 0.02 * Math.sin(2 * M * DEG) + 282.634;
  L = ((L % 360) + 360) % 360;

  let RA = Math.atan(0.91764 * Math.tan(L * DEG)) * RAD;
  RA = ((RA % 360) + 360) % 360;
  const Lquad = Math.floor(L / 90) * 90;
  const RAquad = Math.floor(RA / 90) * 90;
  RA = (RA + (Lquad - RAquad)) / 15;

  const sinDec = 0.39782 * Math.sin(L * DEG);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(zenithDeg * DEG) - sinDec * Math.sin(lat * DEG)) / (cosDec * Math.cos(lat * DEG));
  if (cosH > 1) return null; // polar night
  if (cosH < -1) return isRising ? 0 : 24; // midnight sun

  const H = (isRising ? 360 - Math.acos(cosH) * RAD : Math.acos(cosH) * RAD) / 15;
  const T = H + RA - 0.06571 * t - 6.622;
  let ut = ((T - lngHour) % 24 + 24) % 24;
  let local = ((ut + tzOffsetHours) % 24 + 24) % 24;
  return Math.round(local * 100) / 100;
}

function formatHour(h) {
  if (h === null || !Number.isFinite(h)) return 'N/A';
  const totalMin = Math.round(h * 60) % 1440;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}

function getTzOffsetHours(timeZone, dateStr) {
  try {
    const dt = new Date(`${dateStr}T12:00:00Z`);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(dt);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT-5';
    const m = tzPart.match(/GMT([+-]\d+)(?::(\d+))?/);
    if (!m) return -5;
    const hrs = Number(m[1]);
    const mins = Number(m[2] || 0) / 60;
    return hrs >= 0 ? hrs + mins : hrs - mins;
  } catch {
    return -5;
  }
}

function computeDaylight({ lat, lon, dateStr, timeZone = 'America/New_York' }) {
  const doy = dayOfYear(dateStr);
  const tzOffset = getTzOffsetHours(timeZone, dateStr);
  const civilDawnH = solveSolarHour(lat, lon, doy, 96, true, tzOffset);
  const sunriseH = solveSolarHour(lat, lon, doy, 90.833, true, tzOffset);
  const sunsetH = solveSolarHour(lat, lon, doy, 90.833, false, tzOffset);
  const civilDuskH = solveSolarHour(lat, lon, doy, 96, false, tzOffset);
  return {
    date: dateStr,
    tzOffsetHours: tzOffset,
    civilDawnH,
    sunriseH,
    sunsetH,
    civilDuskH,
    civilDawn: formatHour(civilDawnH),
    sunrise: formatHour(sunriseH),
    sunset: formatHour(sunsetH),
    civilDusk: formatHour(civilDuskH),
  };
}

module.exports = { computeDaylight, formatHour, getTzOffsetHours };
