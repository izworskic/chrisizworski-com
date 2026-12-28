// The visible county tables are the data source. Incomplete rows must never plot as zero.
(() => {
  const plot = document.querySelector('#monthly-plot');
  const source = document.querySelector('#call-months');
  if (!plot || !source) return;

  const years = [2021, 2022];
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  const count = cell => {
    const value = cell.textContent.trim();
    return /^\d{1,3}(,\d{3})*$/.test(value) ? Number(value.replaceAll(',', '')) : NaN;
  };
  const totals = Array.from(document.querySelectorAll('.calls td'), count);
  const series = years.map((year, y) => {
    const body = source.tBodies[y];
    if (!body || Number(body.dataset.year) !== year || body.rows.length !== 12) return null;
    const rows = Array.from(body.rows, (row, i) => {
      const [label, ...values] = row.cells;
      const [emergency, admin, total] = values.map(count);
      if (label?.textContent !== months[i].slice(0, 3) + ' ' + year ||
        values.length !== 3 || emergency + admin !== total || !(total > 0)) return null;
      return [new Date(Date.UTC(year, i + 1, 0)).getUTCDate(), emergency, admin, total];
    });
    if (rows.includes(null)) return null;
    for (let c = 1; c <= 3; c++) {
      if (rows.reduce((sum, row) => sum + row[c], 0) !== totals[2 * (c - 1) + y]) return null;
    }
    return rows;
  });
  if (series.includes(null)) return;

  const get = id => plot.querySelector('#' + id);
  const line = get('call-line');
  const unit = get('call-unit');
  const peaks = years.map(year => get('peak-' + year));
  const bars = months.map((month, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = '<span aria-hidden="true"><i></i><i></i></span>' + month.slice(0, 3);
    button.addEventListener('click', () => render(i));
    get('month-bars').append(button);
    return button;
  });

  function render(selected) {
    const daily = unit.value === 'day';
    const digits = daily ? 1 : 0;
    const format = new Intl.NumberFormat('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits});
    const values = series.map(rows => rows.map(row => row[line.value] / (daily ? row[0] : 1)));
    const max = Math.max(...values.flat());
    const high = values.map(row => row.indexOf(Math.max(...row)));
    // Start each new comparison on the 2022 peak. Compare the same month in both years.
    const month = selected ?? high[1];
    const units = daily ? 'calls per day' : 'calls';
    const name = ['','911 ', 'administrative ', ''][line.value] + units;
    get('call-period').textContent = months[month] + ' · ' + name;
    years.forEach((year, y) => {
      get('call-' + year).textContent = format.format(values[y][month]);
      peaks[y].textContent = year + ' (' + months[high[y]] + ')';
      peaks[y].onclick = () => render(high[y]);
    });
    const change = values[1][month] - values[0][month];
    get('call-change').textContent = change === 0 ? 'No change from 2021' :
      format.format(Math.abs(change)) + (change > 0 ? ' more ' : ' fewer ') + units + ' in 2022';
    bars.forEach((button, i) => {
      const label = years.map((year, y) => year + ' ' + format.format(values[y][i]));
      button.setAttribute('aria-label', months[i] + ', ' + name + ', ' + label.join(', '));
      button.setAttribute('aria-pressed', String(i === month));
      button.querySelectorAll('i').forEach((bar, y) => {
        bar.style.height = (100 * values[y][i] / max) + '%';
      });
    });
  }

  line.addEventListener('change', () => render());
  unit.addEventListener('change', () => render());
  render();
  plot.hidden = false;
})();
