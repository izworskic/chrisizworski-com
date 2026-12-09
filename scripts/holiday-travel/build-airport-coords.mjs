import fs from 'node:fs';

// Every Holiday Travel airport with coordinates, for the NOAA winter storm odds view.
// conus marks the lower 48 states, the only area NOAA's probabilistic Winter Storm
// Severity Index covers. Alaska, Hawaii and the territories stay listed so the page
// can say why no storm odds exist there instead of implying a low chance.
const source = JSON.parse(fs.readFileSync('public/holiday-travel/data/national.json', 'utf8'));
const coords = {};
for (const a of [...source.airports].sort((x, y) => x.code.localeCompare(y.code))) {
  if (!/^[A-Z]{3}$/.test(a.code) || !Number.isFinite(a.lat) || !Number.isFinite(a.lon)) continue;
  const conus = a.lat >= 24.4 && a.lat <= 49.5 && a.lon >= -125 && a.lon <= -66.9;
  coords[a.code] = [a.lat, a.lon, conus ? 1 : 0];
}
const count = Object.keys(coords).length;
if (count < 200) throw new Error('Expected the full BTS airport list with coordinates');
const result = '// Generated from public/holiday-travel/data/national.json by scripts/holiday-travel/build-airport-coords.mjs.\n' +
  '// [latitude, longitude, 1 when inside the lower 48 states that NOAA storm odds cover]\n' +
  'export const AIRPORT_COORDS = ' + JSON.stringify(coords) + ';\n';
const path = 'lib/holiday-travel/airport-coords.mjs';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(path, 'utf8') !== result) {
    console.error('Committed airport coordinates are out of sync with national.json');
    process.exitCode = 1;
  }
} else {
  fs.writeFileSync(path, result);
  console.log('Wrote ' + count + ' airport coordinates');
}
