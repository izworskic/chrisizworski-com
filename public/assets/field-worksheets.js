'use strict';
// Calculations depend only on values entered in a worksheet. They never infer live status.
(function () {
  function result(kind, raw) {
    const count = { harvest: 2, watch: 4, routes: 2, photo: 2, border: 4, count: 4, taps: 2, seeds: 2, loop: 3, peppers: 2 };
    if (!Object.hasOwn(count, kind) || raw.length !== count[kind] ||
        raw.some(v => typeof v !== 'string' || !v.trim())) return '';
    const fmt = n => String(Math.round(n * 100) / 100);
    const minutes = n => n < 60 ? n + ' min' : Math.floor(n / 60) + ' hr' + (n % 60 ? ' ' + n % 60 + ' min' : '');
    const clock = t => {
      const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
      return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
    };
    const invalid = 'Check the dates or numbers before comparing.';
    const nums = raw.map(v => /^\d+(?:\.\d+)?$/.test(v) ? Number(v) : NaN);
    const [a, b, c, d] = nums;
    if (kind === 'watch') {
      const when = clock(raw[0]);
      if (!Number.isFinite(when) || !nums.slice(1).every(v => Number.isInteger(v) && v <= 720)) return invalid;
      const depart = when - b - c - d;
      if (depart <= -1440 || b + c + d >= 1440) return 'Use a trip shorter than one day.';
      const t = (depart + 1440) % 1440;
      const label = (Math.floor(t / 60) % 12 || 12) + ':' + String(t % 60).padStart(2,'0') + (t < 720 ? ' AM' : ' PM');
      return 'Leave by ' + label + (depart < 0 ? ' the previous day' : '') + ' for this estimate. Allow ' + minutes(b + c + d) + ' in all.';
    }
    if (kind === 'photo') {
      const times = raw.map(clock);
      if (!times.every(Number.isFinite)) return invalid;
      const diff = times[0] - times[1];
      return diff === 0 ? 'Same minute. Check the bearing and other vessels too.' :
        'The position report was ' + minutes(Math.abs(diff)) + (diff > 0 ? ' before' : ' after') + ' the photograph. A time match alone cannot identify the ship.';
    }
    if (kind === 'harvest' || kind === 'peppers') {
      const day = 86400000;
      const parse = v => {
        const t = Date.parse(v + 'T00:00:00Z');
        return /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(t) && new Date(t).toISOString().startsWith(v+'T') ? t : NaN;
      };
      const start = parse(raw[0]);
      if (!Number.isFinite(start)) return invalid;
      if (kind === 'peppers') {
        if (!Number.isInteger(b) || b < 1 || b > 365) return invalid;
        return 'Packet estimate for that stage: ' + new Date(start + b * day).toLocaleDateString('en-US', {month:'long', day:'numeric', year:'numeric', timeZone:'UTC'}) + '. Weather can shift it.';
      }
      const days = (parse(raw[1]) - start) / day;
      if (!Number.isFinite(days) || days < 0 || days > 365) return 'Choose a harvest goal on or after transplanting, within one year.';
      return days + ' days available. ' + (days < 52 ? 'Even the early end of the Stupice range falls after your goal.' :
        days < 60 ? 'Only the early end of the Stupice range fits.' :
        days < 80 ? 'Stupice fits its usual range. Cherokee Purple needs about ' + (80 - days) + ' more days.' :
        'Both Stupice and Cherokee Purple fit on paper. That leaves about ' + (days - 80) + ' extra days for Cherokee Purple.');
    }
    if (!nums.every(v => Number.isFinite(v) && v >= 0 && v <= 100000)) return invalid;
    if (kind === 'routes' || kind === 'border') {
      if (!nums.every(v => Number.isInteger(v) && v <= 1440)) return invalid;
      const x = kind === 'routes' ? a : a + b, y = kind === 'routes' ? b : c + d;
      return 'A takes ' + minutes(x) + '. B takes ' + minutes(y) + '. ' + (x === y ? 'The times match.' : (x < y ? 'A' : 'B') + ' is shorter by ' + minutes(Math.abs(x - y)) + '.');
    }
    if (kind === 'count') {
      if (!nums.every(Number.isInteger) || !b || !d) return invalid;
      return 'Per hour observed, the first count is ' + fmt(a * 60 / b) + ' and the second is ' + fmt(c * 60 / d) + '. Compare similar habitats and methods.';
    }
    if (kind === 'taps') return Number.isInteger(b) && b > 0 ? fmt(a / b) + ' gallons per tap for this collection.' : invalid;
    if (kind === 'seeds') return Number.isInteger(a) && Number.isInteger(b) && a > 0 && a >= b ?
      fmt(100 * b / a) + '% germination in this sample. ' + (a-b) + ' of ' + a + ' did not sprout.' : 'Use a positive sample size and no more sprouts than seeds.';
    if (kind === 'loop') return a > 0 && b >= 0.1 && Number.isInteger(c) ?
      minutes(Math.ceil(a * 60 / b) + c) + ' including ' + minutes(c) + ' for breaks. Allow extra time for changing conditions.' : invalid;
    return '';
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = result;
  if (typeof document === 'undefined') return;
  for (const node of document.querySelectorAll('details[data-ci-worksheet]')) {
    const fields = Array.from(node.querySelectorAll('input'));
    const out = node.querySelector('output');
    const controls = node.querySelector('.ciw-panel');
    if (!out || !fields.length || !controls) continue;
    const update = () => {
      const message = fields.some(f => f.value && !f.validity.valid) ?
        'Check the permitted range and units for each entry.' :
        result(node.dataset.ciWorksheet,fields.map(f => f.value));
      out.textContent = message || 'Fill in each field to see the result.';
    };
    node.addEventListener('input',update);
    node.addEventListener('change',update);
    node.querySelector('button').addEventListener('click',() => {
      for (const f of fields) f.value = '';
      update();
      fields[0].focus();
    });
    update();
    controls.hidden = false;
  }
  // A direct link to the worksheet should also reveal its fields and creator note.
  function showWorksheet() {
    if (location.hash !== '#field-worksheet') return;
    const sheet = document.querySelector('details[data-ci-worksheet]#field-worksheet');
    if (sheet) sheet.open = true;
  }
  window.addEventListener('hashchange', showWorksheet);
  showWorksheet();
})();
