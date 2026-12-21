// Plain fragment links reach all three examples even without this enhancement.
(() => {
  const examples = document.querySelector('#examples');
  const trips = [...examples.querySelectorAll('article')];
  const links = [...document.querySelectorAll('.choices a')];
  function show(trip) {
    for (const article of trips) article.hidden = article !== trip;
    for (const link of links) {
      if (link.hash === '#' + trip.id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  const requestedTrip = () => trips.find(trip => '#' + trip.id === location.hash);
  show(requestedTrip() || trips[0]);
  examples.setAttribute('aria-live', 'polite');
  examples.setAttribute('aria-atomic', 'true');

  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const trip = document.getElementById(link.hash.slice(1));
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      event.preventDefault();
      show(trip);
    });
  }
  window.addEventListener('hashchange', () => {
    const target = requestedTrip();
    if (target || !location.hash) show(target || trips[0]);
  });

  const rows = [...document.querySelectorAll('.directory li')];
  const search = document.getElementById('search');
  const count = document.getElementById('count');
  const normalize = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const names = rows.map(row => ({
    title: normalize(row.querySelector('h3').textContent),
    note: normalize(row.querySelector('p').textContent),
    alias: normalize(row.dataset.alias || ''),
  }));
  function filter() {
    const query = normalize(search.value.replace(/\brivers?\b/gi, ''));
    let matches = 0;
    rows.forEach((row, i) => {
      const { title, note, alias } = names[i];
      row.hidden = query === 'up' || query === 'upperpeninsula'
        ? !title.endsWith('up')
        : !title.includes(query) && !note.includes(query) && !alias.includes(query);
      if (!row.hidden) matches++;
    });
    count.textContent = matches
      ? matches + (matches === 1 ? ' river' : ' rivers')
      : 'No matches here. Try a river name or clear the search to see all rivers.';
  }
  search.addEventListener('input', filter);
  document.getElementById('clear').addEventListener('click', () => {
    search.value = '';
    filter();
    search.focus();
  });
  window.addEventListener('pageshow', filter);
  filter();
  document.getElementById('filters').hidden = false;
})();
