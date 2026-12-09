// Typical lake freeze dates on /michigan-ice/ (USGS modeled data, doi:10.5066/F7DV1H10).
// Guards the curated data file, the static table and the inline "today vs usual" logic.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const data = JSON.parse(fs.readFileSync('scripts/ice/data/lake-freeze-typical.json', 'utf8'));
const page = fs.readFileSync('public/michigan-ice/index.html', 'utf8');

test('lake freeze data names its public-domain USGS source and stays in Michigan', () => {
  assert.equal(data.source.doi, '10.5066/F7DV1H10');
  assert.match(data.source.license, /public domain/i);
  assert.ok(data.lakes.length >= 20 && data.lakes.length <= 40, 'curated list, not the whole release');
  const ids = new Set();
  for (const l of data.lakes) {
    assert.match(l.siteId, /^nhd_\d+$/);
    assert.ok(!ids.has(l.siteId), 'duplicate lake ' + l.siteId);
    ids.add(l.siteId);
    // Inside Michigan's mainland box and east of Wisconsin's Lake Michigan shore or in the UP.
    assert.ok(l.lat > 41.69 && l.lat < 47.5, l.name + ' latitude');
    assert.ok(l.lon > -90.42 && l.lon < -82.4, l.name + ' longitude');
    if (l.lat < 45.8) assert.ok(l.lon > -86.6, l.name + ' must be in the Lower Peninsula');
    const f = l.freezeDay, o = l.iceOutDay;
    assert.ok(f.early <= f.typical && f.typical <= f.late, l.name + ' freeze order');
    assert.ok(o.early <= o.typical && o.typical <= o.late, l.name + ' ice-out order');
    assert.ok(f.early >= 290 && f.late <= 400, l.name + ' freeze in late fall or early winter');
    assert.ok(o.early >= 60 && o.late <= 140, l.name + ' ice-out in spring');
    assert.ok(l.winters >= 30, l.name + ' has enough modeled winters');
  }
  // The page's own inland waters that the release does not cover must not be invented.
  for (const missing of ['Burt Lake', 'Mullett Lake', 'Torch Lake', 'Lake Charlevoix'])
    assert.ok(!data.lakes.some(l => l.name === missing), missing + ' is not in the USGS release');
});

test('the index renders every lake server-side with source, limits and no safety claim', () => {
  assert.match(page, /id="typical-freeze"/);
  for (const l of data.lakes) assert.ok(page.includes('>' + l.name + '<div'), l.name + ' row missing');
  assert.ok(page.includes('https://doi.org/10.5066/F7DV1H10'));
  assert.match(page, /not observed/);
  assert.match(page, /never means the ice is safe/);
  assert.match(page, /Burt, Mullett, Torch, Charlevoix/);
  assert.match(page, /When does Houghton Lake usually freeze\?/);
  // Evergreen copy: no hard-coded current winter.
  const section = page.slice(page.indexOf('id="typical-freeze"'), page.indexOf('id="water-behavior"'));
  assert.doesNotMatch(section.replace('May 8, 2026', ''), /\b20(2[6-9]|3\d)\b|this year/i);
  assert.match(section, /Not current ice conditions, a forecast, or a safety assessment/);
  assert.match(section, /root mean square error \(RMSE\) of 12\.3 days and a mean absolute error of 8\.0 days/);
  assert.match(section, /ice breakup had an RMSE of 7\.85 days and a mean absolute error of 5\.7 days/);
  assert.match(section, /Sanford Lake:[\s\S]*predate the 2020 dam failures and reconstruction[\s\S]*May 8, 2026/);
  assert.match(section, /Midland County; pre-2020 model/);
  assert.match(section, /four-lakes-taskforce-mi\.com\/sanford-dam\.html/);
  assert.doesNotMatch(section, /Usually frozen by now|Usually open water now|days on average/);
  // The creator-attribution scanner tokenizes '<x' as a tag, even inside scripts.
  assert.ok(!section.match(/<script>([\s\S]*?)<\/script>/)[1].includes('<'), 'no < in the inline script');
});

function runInline(isoDate) {
  const section = page.slice(page.indexOf('id="typical-freeze"'), page.indexOf('id="water-behavior"'));
  const code = section.match(/<script>([\s\S]*?)<\/script>/)[1];
  const rows = data.lakes.map(l => {
    const cell = { innerHTML: '', child: null, appendChild(n) { this.child = n; } };
    return {
      cell,
      dataset: { freezeEarly: String(l.freezeDay.early), freezeLate: String(l.freezeDay.late),
        outEarly: String(l.iceOutDay.early), outLate: String(l.iceOutDay.late) },
      querySelector() { return cell; },
    };
  });
  const table = { querySelectorAll() { return rows; } };
  const note = { text: '', insertAdjacentText(_, t) { this.text = t; } };
  const RealDate = Date;
  class FixedDate extends RealDate { constructor(...a) { super(...(a.length ? a : [isoDate])); } }
  FixedDate.UTC = RealDate.UTC;
  vm.runInNewContext(code, {
    document: {
      getElementById: id => (id === 'typical-freeze-table' ? table : id === 'typical-freeze-note' ? note : null),
      createElement: () => ({ className: '', textContent: '' }),
    },
    Intl, Date: FixedDate, Math, Number,
  });
  return { rows: rows.map(r => r.cell.child), note: note.text };
}

test('today vs usual compares the calendar date with each lake window (America/Detroit)', () => {
  const byName = Object.fromEntries(data.lakes.map((l, i) => [l.name, i]));
  const h = data.lakes[byName['Houghton Lake']];
  // Houghton Lake typical window is late November to early December.
  let out = runInline('2030-09-15T16:00:00Z');
  assert.match(out.rows[byName['Houghton Lake']].textContent, /Historical freeze window is \d+ days off/);
  out = runInline('2030-11-20T16:00:00Z');
  assert.match(out.rows[byName['Houghton Lake']].textContent, /Historical window opens in \d+ days?/);
  out = runInline('2030-12-04T16:00:00Z');
  assert.equal(out.rows[byName['Houghton Lake']].textContent, 'Within historical freeze window');
  assert.equal(out.rows[byName['Houghton Lake']].className, 'badge');
  out = runInline('2031-01-20T16:00:00Z');
  assert.equal(out.rows[byName['Houghton Lake']].textContent, 'Between historical freeze and ice-out windows');
  out = runInline('2031-04-01T16:00:00Z');
  assert.equal(out.rows[byName['Houghton Lake']].textContent, 'Within historical ice-out window');
  out = runInline('2031-06-10T16:00:00Z');
  assert.equal(out.rows[byName['Houghton Lake']].textContent, 'After historical ice-out window');
  assert.match(out.note, /Calendar comparison only/);
  // Late evening UTC on Nov 30 is still Nov 30 in Michigan; day counting must follow Detroit.
  out = runInline('2030-12-01T03:00:00Z');
  const opens = h.freezeDay.early - 334;
  if (opens > 0) assert.equal(out.rows[byName['Houghton Lake']].textContent, 'Historical window opens in ' + opens + (opens === 1 ? ' day' : ' days'));
  else assert.equal(out.rows[byName['Houghton Lake']].textContent, 'Within historical freeze window');
  // Leap day maps onto Feb 28 rather than breaking.
  out = runInline('2032-02-29T16:00:00Z');
  assert.ok(out.rows.every(r => r && r.textContent));
});
