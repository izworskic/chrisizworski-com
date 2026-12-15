#!/usr/bin/env node
// Writes public/full-moon/full-moons.ics: every full moon (with its traditional name,
// supermoon and blue moon flags) and every lunar eclipse from December 2026 through 2029.
// Names and blue moons use U.S. Eastern dates. Run by hand when extending the range:
//   node scripts/build-moon-calendar.mjs [--to 2029]
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const require = createRequire(import.meta.url);
const M = require('../public/assets/moon-core.js');

const FROM = Date.UTC(2026, 11, 1);
const PAGE = 'https://chrisizworski.com/full-moon/';

function stamp(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
function escapeText(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
function fold(line) {
  const out = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) { out.push(rest.slice(0, 73)); rest = ' ' + rest.slice(73); }
  out.push(rest);
  return out.join('\r\n');
}

export function buildCalendar(toYear) {
  const stop = Date.UTC(toYear + 1, 0, 1);
  const moons = M.fullMoons(FROM, 60, 'America/New_York').filter((f) => f.ms >= FROM && f.ms < stop);
  const eclipses = M.lunarEclipses(FROM, 12, 40, -90).filter((e) => e.peak < stop);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chris Izworski//Full Moon//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Full moons and lunar eclipses', 'X-WR-CALDESC:Full moons with their traditional names and lunar eclipses. Will you see it? ' + PAGE];
  const dtstamp = stamp(Date.UTC(2026, 11, 14));
  for (const f of moons) {
    const tags = [f.supermoon ? 'supermoon' : '', f.blue ? 'blue moon' : ''].filter(Boolean);
    const title = 'Full moon: ' + f.name + (tags.length ? ' (' + tags.join(', ') + ')' : '');
    lines.push('BEGIN:VEVENT', 'UID:full-moon-' + stamp(f.ms) + '@chrisizworski.com', 'DTSTAMP:' + dtstamp,
      'DTSTART:' + stamp(f.ms), 'DTEND:' + stamp(f.ms + 3600000), fold('SUMMARY:' + escapeText(title)),
      fold('DESCRIPTION:' + escapeText('The moon is exactly full at this moment and looks full the evening before and after. Cloud forecast and clear-sky odds for your town: ' + PAGE)),
      'URL:' + PAGE, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  for (const e of eclipses) {
    const kind = e.kind === 'total' ? 'Total lunar eclipse' : e.kind === 'partial' ? 'Partial lunar eclipse' : 'Penumbral lunar eclipse';
    const len = Math.max(e.partialMin, 60) * 60000;
    lines.push('BEGIN:VEVENT', 'UID:lunar-eclipse-' + stamp(e.peak) + '@chrisizworski.com', 'DTSTAMP:' + dtstamp,
      'DTSTART:' + stamp(e.peak - len / 2), 'DTEND:' + stamp(e.peak + len / 2), fold('SUMMARY:' + escapeText(kind + ' (peak ' + new Date(e.peak).toISOString().slice(11, 16) + ' UTC)')),
      fold('DESCRIPTION:' + escapeText('Visible wherever the moon is above the horizon at the peak. Check your town: ' + PAGE)),
      'URL:' + PAGE, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map((l) => (l.startsWith(' ') || l.includes('\r\n') ? l : fold(l))).join('\r\n') + '\r\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const k = process.argv.indexOf('--to');
  const to = k >= 0 ? +process.argv[k + 1] : 2029;
  const ics = buildCalendar(to);
  writeFileSync('public/full-moon/full-moons.ics', ics);
  process.stderr.write(`wrote ${(ics.match(/BEGIN:VEVENT/g) || []).length} events\n`);
}
