const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = file => readFileSync(join(__dirname, '../public', file));
const page = slug => read(slug + '/index.html').toString();
const base = 'assets/field-notes/chris-izworski-saginaw-bay-';
const csv = stem => read(base + stem + '.csv').toString().trimEnd().split(/\r?\n/).slice(1).map(line => line.split(','));
const study = page('chris-izworski-bay-city');
const blog = page('blog');
function mm(value) {
  assert.match(value, /^\d{3}(?:\.\d{1,3})?$/);
  return Math.round(1000 * Number(value));
}

test('One common set of complete Michigan dates supports the monthly table and both stories', () => {
  const dates = csv('daily');
  assert.equal(dates.length, 1826);
  const months = Array.from({ length: 12 }, () => [0, 0, 0]);
  let short = 0, long = 0, excluded = 0, both = 0, daytime = 0, close = 0;
  for (const [i, row] of dates.entries()) {
    const [date, expected, a, b, ...cells] = row;
    assert.equal(date, new Date(Date.UTC(2021, 0, i + 1)).toISOString().slice(0, 10));
    assert.ok([23, 24, 25].includes(+expected));
    if (+expected === 23) short++;
    if (+expected === 25) long++;
    assert.ok(+a <= +expected && +b <= +expected);
    assert.equal(cells.length, 8);
    if (a !== expected || b !== expected) {
      excluded++;
      assert.ok(cells.every(cell => cell === ''), date);
      continue;
    }
    const [minA, maxA, minB, maxB, am, pm, low, high] = cells.map(mm);
    assert.ok(minA <= low && low <= Math.min(am, pm) && high >= Math.max(am, pm) && high <= maxA && minB <= maxB);
    // Each observation is on a millimeter grid. One foot is 304.8 mm.
    const footA = maxA - minA >= 305;
    const footB = maxB - minB >= 305;
    const counts = months[+date.slice(5, 7) - 1];
    counts[0]++;
    if (footA) counts[1]++;
    if (footB) counts[2]++;
    if (footA && footB) both++;
    if (high - low >= 305) {
      daytime++;
      if (Math.abs(pm - am) <= 25) close++;
    }
  }
  assert.deepEqual([short, long, excluded, both, daytime, close], [5, 5, 37, 10, 100, 3]);
  const totals = [0, 1, 2].map(i => months.reduce((n, m) => n + m[i], 0));
  assert.deepEqual(totals, [1789, 243, 10]);
  const table = study.split('<details class="bay-counts">')[1].split('</details>')[0];
  const published = Array.from(table.matchAll(/<tr><th scope="row">([^<]+)<\/th>(.*?)<\/tr>/g),
    ([, month, cells]) => [month, ...Array.from(cells.matchAll(/<td>([\d,]+)<\/td>/g), m => +m[1].replace(',', ''))]);
  const labels = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec Total'.split(' ');
  assert.deepEqual(published, [...months, totals].map((values, i) => [labels[i], ...values]));
  assert.match(study, /47 of 148 December days, compared with 5 of 151 July days/);
  assert.match(blog, /100 days\. On just three of those days/);
});

test('The December example uses thirteen consecutive observations, with a distinct low and end point', () => {
  const hours = csv('dec-6');
  assert.equal(hours.length, 13);
  const levels = hours.map(([stamp, level], i) => {
    assert.equal(stamp, '2021-12-06 ' + String(i + 7).padStart(2, '0') + ':00');
    return mm(level);
  });
  const [start, low, end] = [levels[0], Math.min(...levels), levels[12]];
  assert.deepEqual([start, low, end, levels.indexOf(low)], [176490, 176157, 176513, 7]);
  const daily = csv('daily').find(r => r[0] === '2021-12-06');
  assert.deepEqual(daily.slice(8).map(mm), [start, end, low, Math.max(...levels)]);
  for (const diff of [end - start, start - low, end - low]) {
    assert.ok(blog.includes((diff / 25.4).toFixed(1) + ' inches'));
  }
});

test('Readers can follow each field note from Media to its author, chart and data', () => {
  const index = page('media').split('id="field-notes"')[1].split('id="coverage"')[0];
  for (const [html, path, stem, files] of [
    [study, '/chris-izworski-bay-city/#one-foot', 'monthly', ['daily.csv', 'hourly.zip']],
    [blog, '/blog/#between-readings', 'dec-6', ['dec-6.csv']]
  ]) {
    assert.ok(index.includes('href="' + path + '"'));
    assert.ok(html.includes('id="' + path.split('#')[1] + '"'));
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])['@graph'];
    const note = graph.find(node => node.hasPart?.url === 'https://chrisizworski.com' + path).hasPart;
    assert.equal(note.author['@id'], 'https://chrisizworski.com/#person');
    const png = read(base + stem + '.png');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1500, 1230]);
    for (const file of [stem + '.png', ...files]) {
      assert.ok(html.includes('href="/' + base + file + '" download'));
      assert.ok(read(base + file).length);
    }
  }
});
