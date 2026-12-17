/* The homepage chooses the stories. The directory adds the steps someone
   can take next, using only links from the site and the local catalog. */
(function () {
  'use strict';
  const editor = window.homeEdition, source = window.directorySource;
  const panel = document.querySelector('[data-directory-edition]');
  if (!panel || !source || !editor || typeof fetch !== 'function') return;
  const desk = panel.closest('[data-seasonal-discovery]');
  const today = panel.querySelector('[data-edition-today]');
  const calendar = panel.querySelector('[data-edition-calendar]');
  const credits = panel.querySelector('[data-edition-credits]').content;
  const cards = new Map([...document.querySelectorAll('.tool-card[data-tool-id]')]
    .map(card => [card.dataset.toolId, card]));
  const destinations = new Map([...cards].map(([id, card]) => [card.querySelector('.tool-title a').href, id]));
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'America/Detroit' });

  // Covers with artwork supplied by the homepage's HTML shelves instead of JS.
  const snow = ['/assets/visual-discovery/michigan-snow-totals-discover.jpg', 'D. Jablonski / NWS Marquette'];
  const photos = {
    ships: ['/assets/visual-discovery/duluth-canal-park-discover.jpg', 'Duluth · USACE'],
    soo: ['/assets/visual-discovery/soo-locks-discover.jpg', 'Soo Locks, 2012 · Michelle Hill / USACE Detroit'],
    sky: ['/assets/visual-discovery/northern-lights-michigan-discover.jpg', 'Rich & Rose Primmer / USFWS'],
    snow, holiday: snow,
    ice: ['/assets/visual-discovery/michigan-ice-discover.jpg', 'Tawas Bay · G. Farina / NOAA'],
    tomatoes: ['/assets/visual-discovery/heirloom-tomatoes-michigan-discover.jpg', 'Freighter View Farms · Chris Izworski'],
    seeds: ['/assets/garden-notebook/seedlings.webp', 'Freighter View Farms · Chris Izworski'],
    beds: ['/assets/garden-notebook/garden-beds.webp', 'Freighter View Farms · Chris Izworski'],
    harvest: source.artwork.packets, river: source.artwork.trout,
    beach: ['/assets/beach-report/grand-haven-beach.jpg', 'Grand Haven · Angela Skeie'],
    fall: ['/assets/michigan-rivers/pere-marquette-gleasons-walhalla.jpg', 'Michigan Paddling Archive', 'fall'],
    ...source.artwork
  };

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function photo(id) {
    const [src, caption, license] = photos[id];
    const figure = el('figure');
    const image = new Image(1200, 675);
    image.alt = '';
    image.fetchPriority = 'high';
    image.decoding = 'async';
    image.hidden = true;
    const credit = el('figcaption');
    credit.hidden = true;
    if (license) {
      credit.append('Archive · ', credits.querySelector('[data-cover-credit="' + license + '"]').cloneNode(true));
    } else credit.textContent = /archive/i.test(caption) ? caption : 'Archive · ' + caption;
    image.onload = () => { image.hidden = credit.hidden = false; };
    image.onerror = () => { figure.hidden = true; };
    figure.append(image, credit);
    image.src = src;
    return figure;
  }

  const companions = {
    ships: 'ships', soo: 'ships', bay: 'ships', layup: 'ships',
    snow: 'winter', bands: 'winter', ski: 'trails', tracks: 'trails', sled: 'trails',
    sky: 'sky', moon: 'sky', dark: 'sky', river: 'paddling', beach: 'boating', water: 'boating',
    tomatoes: 'garden', seeds: 'garden', packets: 'garden', beds: 'garden'
  };
  function link(href, slug, text) {
    const a = el('a', '', text);
    a.href = href;
    a.dataset.trackTool = slug;
    a.dataset.placement = 'tools-start';
    return a;
  }
  function actions(id, used) {
    const routes = el('div', 'tool-routes');
    const slug = editor.slugs[id];
    const href = '/' + slug + '/';
    const tool = destinations.get(new URL(href, location.href).href) || slug;
    const main = link(href, tool, id === 'soo' ? 'See Soo traffic' : source.covers[id][4]);
    routes.append(main);
    const group = calendar.querySelector('[data-quick-for="' + companions[id] + '"]');
    const extras = group ? [...group.querySelectorAll('a')] : [];
    if (id === 'holiday') extras.push(link('/white-christmas-michigan/', 'white-christmas-michigan', 'Odds by city'));
    for (const item of extras) {
      if (used.has(item.href) || routes.childElementCount >= 3) continue;
      used.add(item.href);
      routes.append(item.cloneNode(true));
    }
    return routes;
  }

  function also(ids, used, month) {
    const nav = el('nav', 'edition-more');
    nav.setAttribute('aria-label', 'More tools in season');
    const links = el('div');
    for (const id of ids) {
      const card = cards.get(id);
      if (!card || !card.dataset.months.split(',').includes(month)) continue;
      const title = card.querySelector('.tool-title a');
      if (!title || used.has(title.href)) continue;
      used.add(title.href);
      const label = title.textContent.trim().split(/ — |, | \| /)[0];
      const a = link(title.getAttribute('href'), id, label);
      links.append(a);
      if (links.childElementCount === 3) break;
    }
    if (links.childElementCount) nav.append(el('p', 'edition-note', 'More tools in season'), links);
    else nav.hidden = true;
    return nav;
  }

  let ids = [], signature = '', pointing = false;
  function render(now, at, selection, events, extra) {
    const busy = !!ids.length && (pointing || today.contains(document.activeElement));
    const next = busy ? ids : selection.ids;
    const period = { morning: ' morning', day: '', evening: ' evening', late: ' before dawn' }[at.period];
    const label = weekday.format(now) + period;
    // Keep focused links intact while still retiring any expired observation.
    const stories = next.map((id, i) => {
      const event = events.find(e => e.id === id);
      const [name, section, question, deck] = source.covers[id];
      const moon = id === 'moon' && at.moon;
      return {
        id,
        note: event?.kicker || (i ? '' : label + ' · ' + section),
        title: event?.title || (moon ? 'Full moon on ' + moon.label : i ? name : question),
        detail: event?.deck || deck
      };
    });
    const key = JSON.stringify([stories, extra, photosReady]);
    if (key === signature) return;
    if (busy) signature = '';
    else {
      const spread = el('div', 'directory-spread');
      const side = el('div', 'outing-options');
      const used = new Set(next.map(id => new URL('/' + editor.slugs[id] + '/', location.href).href));
      for (const a of desk.querySelectorAll('[data-season-picks] a')) used.add(a.href);
      stories.forEach(({ id }, i) => {
        const item = el('div', i ? 'outing' : 'ship-feature');
        item.dataset.editionTopic = id;
        if (!i) {
          const existing = today.querySelector('figure');
          // Show usable links while the first set of reports is still arriving.
          // Wait for that set before painting a photograph.
          if (!photosReady) item.append(el('figure'));
          else item.append(ids[0] === id && existing?.querySelector('img') ? existing : photo(id));
        }
        item.append(el('p', 'edition-note'), el('h2'), el('p', 'edition-copy'), actions(id, used));
        (i ? side : spread).append(item);
      });
      spread.append(side);
      today.replaceChildren(spread, also(extra, used, String(Math.floor(at.md / 100))));
      ids = next;
      signature = key;
    }
    [...today.querySelectorAll('[data-edition-topic]')].forEach((item, i) => {
      const { note, title, detail } = stories[i];
      const line = item.querySelector('.edition-note');
      line.textContent = note;
      line.hidden = !note;
      item.querySelector('h2').textContent = title;
      item.querySelector('.edition-copy').textContent = detail;
    });
  }

  const reports = {};
  let remote, timer, pending = false, ready = false, photosReady = false, requestedSlot, last = 0;
  let month = Math.floor(editor.clock(Date.now()).md / 100);
  function currentMenu(at) {
    const ids = remote?.picks;
    if (remote?.slot !== at.slot || !Array.isArray(ids) || ids.length !== 4 || new Set(ids).size !== 4) return null;
    const eligible = editor.choices(at);
    return ids.every(id => eligible.some(c => c.id === id)) ? remote : null;
  }
  const active = at => !desk.hidden && (!desk.dataset.selectedMonth ||
    Number(desk.dataset.selectedMonth) === Math.floor(at.md / 100));
  function draw() {
    clearTimeout(timer);
    const now = Date.now(), at = editor.clock(now);
    const current = active(at);
    if (!current || !ready) {
      if (!current) {
        pointing = false;
        panel.removeAttribute('data-choosing');
      }
      calendar.hidden = false;
      today.hidden = true;
      return;
    }
    const events = source.currentReports(reports, now, at);
    const menu = currentMenu(at);
    const selection = editor.select(now, menu, events);
    const extra = Array.isArray(menu?.more) ? menu.more.slice(0, 6) : [];
    render(now, at, selection, events, extra);
    calendar.hidden = true;
    today.hidden = false;
    panel.removeAttribute('data-choosing');
    timer = setTimeout(refresh, Math.min(60000, ...events.map(e => e.until - now + 10)));
  }

  async function refresh() {
    const now = Date.now(), at = editor.clock(now);
    if (month !== Math.floor(at.md / 100)) {
      month = Math.floor(at.md / 100);
      desk.dispatchEvent(new Event('season-clock'));
    }
    if (!active(at) || document.hidden || pending || (at.slot === requestedSlot && now - last < 240000)) {
      draw();
      return;
    }
    pending = true;
    last = now;
    requestedSlot = at.slot;
    draw();
    const requests = source.FEEDS.map(async feed => {
      reports[feed.key] = await source.getJson(feed.url);
      if (ready) draw();
    });
    requests.push(source.getJson('/api/tools-edition').then(async result => {
      remote = result || await source.getJson('/api/home-edition');
      if (ready) draw();
    }));
    await Promise.allSettled(requests);
    pending = false;
    photosReady = ready = true;
    draw();
  }
  today.addEventListener('pointerover', e => {
    if (e.pointerType === 'mouse') pointing = !!e.target.closest('a');
  });
  today.addEventListener('pointerout', e => {
    if (pointing && e.pointerType === 'mouse' && !e.relatedTarget?.closest?.('a')) {
      pointing = false;
      draw();
    }
  });
  today.addEventListener('pointerdown', () => { pointing = true; });
  today.addEventListener('pointerleave', () => { pointing = false; draw(); });
  today.addEventListener('focusout', () => setTimeout(draw, 0));
  new MutationObserver(refresh).observe(desk, { attributes: true, attributeFilter: ['hidden', 'data-selected-month'] });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  setTimeout(() => { ready = true; draw(); }, 850);
  refresh();
})();
