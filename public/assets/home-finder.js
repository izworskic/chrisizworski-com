/* Homepage lookup. The directory is generated at build time. Only the static
 * catalog is requested. The visitor's words stay in the input on this page. */
(function () {
  'use strict';
  // Local names aren't always in the directory titles. Keep these common
  // destinations available even before the directory arrives or if it fails.
  const shortcuts = [
    ['/saginaw-river-ship-watch/', 'Bay City ships on the Saginaw River', 'freighter bridges ship watch'],
    ['/great-lakes-freighter-tracking/', 'Great Lakes ship tracker', 'freighter ais boats vessel map'],
    ['/soo-locks/', 'Soo Locks ship map', 'sault ste marie freighter cams'],
    ['/michigan-snow-totals/', 'Michigan snow totals', 'snowfall reports'],
    ['/mackinac-bridge-live/', 'Mackinac Bridge conditions', 'mackinaw crossing camera wind traffic closures'],
    ['/northern-lights-michigan/', 'Northern lights in Michigan', 'aurora borealis forecast sky'],
    ['/michigan-gardening/', 'Michigan gardening and planting dates', 'freighter view farms vegetables frost seeds'],
    ['/heirloom-tomatoes-michigan/', 'Heirloom tomatoes for Michigan', 'tomato variety plants garden'],
    ['/seed-starting-guide/', 'Seed starting dates', 'garden planting seedlings trays'],
    ['/michigan-ski-hills/', 'Michigan ski hills', 'skiing resort downhill lifts snow nubs nob the highlands harbor springs boyne crystal mountain'],
    ['/michigan-cross-country-skiing/', 'Cross-country ski trails', 'nordic xc skiing snow grooming'],
    ['/st-clair-river-ships/', 'St. Clair River ships', 'marine city algonac freighter port huron camera'],
    ['/michigan-ice/', 'Michigan ice report', 'great lakes ice cover'],
    ['/michigan-white-christmas-escapes/', 'White Christmas odds by town', 'christmas snow'],
    ['/michigan-ice/regions/saginaw-bay.html#bay-report', 'Saginaw Bay ice report', 'bay city fishing'],
    ['/michigan-ice/?ice-region=tawas-bay#bay-report', 'Tawas Bay ice report', 'fishing'],
    ['/michigan-ice/?ice-region=thunder-bay#bay-report', 'Alpena’s Thunder Bay ice report', 'fishing'],
    ['/michigan-paddling-map/', 'Michigan river launches and takeouts', 'kayaking canoe canoeing paddling paddle'],
    ['/great-lakes-buoys/', 'Great Lakes buoy readings', 'wave water temperature wind'],
    ['/chris-izworski/', 'About Chris Izworski', 'bio biography public safety 911'],
    ['/start-here/', 'Start Here', 'Chris Izworski'],
    ['/tools/', 'Michigan and Great Lakes tools', 'Chris Izworski all tools directory'],
    ['/guides/', 'Michigan and Great Lakes guides', 'Chris Izworski field guides'],
    ['/chris-izworski-photos/', 'Garden photos by Chris Izworski', 'photography photographs gallery Freighter View Farms'],
    ['/outdoor-photo-journal/', 'Outdoor photos from the Chris Izworski collection', 'photography photographs canoe fishing trout camping'],
    ['/timeline/', 'Chris Izworski’s 911 career timeline', 'public safety dispatch'],
    ['/ai/', 'AI in 911', 'chris izworski dispatch public safety'],
    ['/chris-izworski-works/', 'Chris Izworski’s publications', 'projects writing'],
    ['/national-tools/', 'U.S. tools', 'national'],
  ];

  function words(value) {
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
      .replace(/\b(ships|freighters|boats|lakes|trails|cameras|locks)\b/g, s => s.slice(0, -1));
  }

  function catalog(entries) {
    const items = new Map();
    for (const { href, title, tags = '' } of entries) {
      if (typeof title !== 'string' || !title.trim() || typeof href !== 'string' ||
          !/^(?:\/(?![\/\\])|https:\/\/)/.test(href) || /[\s\\]/.test(href)) continue;
      const item = items.get(href) || { href, title, label: words(title), keywords: '' };
      item.keywords += ' ' + words(title + ' ' + tags + ' ' + href.split(/[?#]/)[0]);
      items.set(href, item);
    }
    return [...items.values()];
  }

  // A broad search should start with the statewide report or lake-wide
  // map. A place name or a more specific topic uses the normal ranking.
  const broad = new Map([
    ['tools', '/tools/'], ['guides', '/guides/'],
    ['chris', '/chris-izworski/'], ['izworski', '/chris-izworski/'],
    ['chris izworski', '/chris-izworski/'], ['snow', '/michigan-snow-totals/'], ['snowfall', '/michigan-snow-totals/'],
    ['ship', '/great-lakes-freighter-tracking/'], ['boat', '/great-lakes-freighter-tracking/'],
    ['freighter', '/great-lakes-freighter-tracking/'], ['ice', '/michigan-ice/'],
    ['bridge', '/mackinac-bridge-live/'], ['ski', '/michigan-ski-hills/'],
    ['skiing', '/michigan-ski-hills/'], ['garden', '/michigan-gardening/'],
    ['paddling', '/michigan-paddling-map/'], ['aurora', '/northern-lights-michigan/']
  ]);

  function find(items, query) {
    const term = words(query);
    if (!term) return [];
    const parts = term.split(' ');
    const matches = items.filter(item => parts.every(p => item.keywords.includes(' ' + p)));
    function score({ label, href }) {
      if (href === broad.get(term)) return 5;
      if (label === term) return 4;
      if (label.startsWith(term)) return 3;
      if (label.includes(' ' + term)) return 2;
      return parts.every(p => (' ' + label).includes(' ' + p)) ? 1 : 0;
    }
    return matches.sort((a, b) => score(b) - score(a));
  }

  const local = shortcuts.map(([href, title, tags]) => ({href, title, tags}));
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { catalog, find, local };
    return;
  }

  const form = document.querySelector('.hf-finder');
  if (!form) return;
  const field = form.querySelector('input');
  const results = form.querySelector('#home-matches');
  const status = results.querySelector('[role="status"]');
  const list = results.querySelector('ul');
  const more = form.querySelector('[data-more]');
  const clear = form.querySelector('[data-clear]');
  // Include home-only field guides and seasonal links even out of season.
  for (const a of document.querySelectorAll('a[data-season], .hm-guide-card h3 a, [data-window]')) {
    const title = a.querySelector('strong') || a;
    local.push({ href: a.getAttribute('href'), title: title.textContent.trim() });
  }
  for (const a of document.querySelectorAll('.hf-shelf .hf-card > a')) {
    const title = a.parentElement.querySelector('strong');
    if (title) local.push({ href: a.getAttribute('href'), title: title.textContent.trim() });
  }
  let items = catalog(local);
  let state = 'idle';

  function render(expand = false) {
    const query = field.value.trim();
    clear.hidden = !field.value;
    results.hidden = !query;
    if (!expand) list.replaceChildren();
    if (!query) return;
    const matches = find(items, query);
    const count = matches.length;
    const limit = expand ? list.childElementCount + 6 : 6;
    const notice = state === 'failed' ? 'Only homepage links are available. ' :
      state === 'loading' ? 'Checking the directory. ' : '';
    status.textContent = !count && state === 'loading' ? notice : notice + (count ? (count === 1 ? '1 match' : count + ' matches') :
      'No match. Try “Bay City”, “snow” or “aurora”.');
    const firstNew = list.childElementCount;
    for (const { href, title } of matches.slice(firstNew, limit)) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = href;
      link.textContent = title;
      li.append(link);
      list.append(li);
    }
    more.hidden = count <= limit;
    if (expand) list.children[firstNew]?.firstChild.focus();
  }

  async function load() {
    if (state === 'ready' || state === 'loading') return;
    state = 'loading';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch('/assets/home-tools.json', { signal: controller.signal });
      if (!response.ok) throw Error();
      const entries = await response.json();
      if (!Array.isArray(entries) || !entries.length) throw Error();
      items = catalog(local.concat(entries));
      state = 'ready';
    } catch {
      state = 'failed';
    } finally {
      clearTimeout(timeout);
    }
    // Leave a result alone while someone is following it.
    if (!results.contains(document.activeElement)) render();
    else form.addEventListener('focusout', function resume(e) {
      if (results.contains(e.relatedTarget)) return;
      form.removeEventListener('focusout', resume);
      render();
    });
  }

  function reset() {
    field.value = '';
    render();
    field.focus();
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    const first = list.querySelector('a');
    if (!field.value.trim()) return;
    if (first && list.childElementCount === 1 && state === 'ready') first.click();
    else if (first) first.focus();
    else if (state === 'failed') load();
  });
  form.addEventListener('keydown', e => {
    if (e.key === 'Escape' && field.value) { e.preventDefault(); reset(); }
    if (results.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const links = [field, ...list.querySelectorAll('a')];
    const index = links.indexOf(e.target);
    const next = links[index + (e.key === 'ArrowDown' ? 1 : -1)];
    if (index >= 0 && next) { e.preventDefault(); next.focus(); }
  });
  field.addEventListener('input', () => { load(); render(); });
  field.addEventListener('focus', () => { load(); render(); });
  more.addEventListener('click', () => render(true));
  clear.addEventListener('click', reset);
  window.addEventListener('pageshow', () => { if (field.value) { load(); render(); } });
  form.hidden = false;
  document.querySelector('[data-finder-fallback]').hidden = true;
})();
