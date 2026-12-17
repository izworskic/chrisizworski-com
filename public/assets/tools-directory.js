/* The directory owns activity filters and disclosure state. HubSearch owns
   text ranking, keyboard navigation and the existing shareable q parameter. */
window.ToolsDirectory = {
  start(hub) {
    'use strict';
    const $ = selector => document.querySelector(selector);
    const all = selector => [...document.querySelectorAll(selector)];
    const finder = $('#finder');
    const field = $('#tool-search');
    const topic = $('#tool-topic');
    const count = $('#finder-count');
    const reset = $('#clear-filters');
    const unfilter = $('#finder [data-filter="all"]');
    const expand = $('#expand-groups');
    const groups = all('.tool-group').map(section => ({
      section, details: section.querySelector('details'), heading: section.querySelector('h2'),
      nav: $('.cluster-nav a[href="#' + section.getAttribute('aria-labelledby') + '"]'),
      cards: [...section.querySelectorAll('.tool-card[data-tags]')]
    }));
    const cards = groups.flatMap(g => g.cards);
    if (!cards.length) return;
    const month = new Intl.DateTimeFormat('en-US',{month:'numeric',timeZone:'America/Detroit'}).format(new Date());
    const thisMonth = value => (value || '').split(',').includes(month);
    const entries = new Map(cards.map(card => {
      const tags = new Set(card.dataset.tags.split(/\s+/));
      const id = card.dataset.toolId;
      const group = card.closest('.tool-group').id;
      const inSeason = thisMonth(card.dataset.months);
      card.dataset.inseason = inSeason ? '1' : '0';
      const badge = card.querySelector('.tk-season');
      if (badge) badge.hidden = !inSeason;
      if (inSeason) tags.add('season');
      if (group === 'road-tolls-group') {
        tags.add('roads');
        tags.delete('garden'); // Garden State Parkway belongs in text search, not gardening.
      }
      if (group === 'home-lawn-group') tags.add('home');
      if (tags.has('gardening')) tags.add('garden');
      if (tags.has('ships') || tags.has('freighters') ||
          ['duluth-canal-park','edmund-fitzgerald','gazette'].includes(id)) tags.add('ships');
      tags.delete('trails');
      if (['xc-planning','michigan-ski-hills','snowmobile'].includes(id)) tags.add('trails');
      // Winter is also a season tag on unrelated trips. Scope the two activity filters.
      tags.delete('winter');
      if (tags.has('snow') || tags.has('ice')) tags.add('winter');
      if (tags.has('paddling') || tags.has('swimming') || tags.has('water')) tags.add('boating');
      const text = (card.textContent + ' ' + card.dataset.tags).toLowerCase();
      return [card, {tags, text}];
    }));
    for (const guide of all('[data-fg-card][data-fg-months]')) {
      const badge = guide.querySelector('[data-fg-badge]');
      if (badge) badge.hidden = !thisMonth(guide.dataset.fgMonths);
    }
    $('[data-directory-count]').textContent = cards.length;

    // Calendar choices and report links are separate from live observations.
    const desk = $('[data-seasonal-discovery]');
    function showSeason() {
      const selected = desk.dataset.selectedMonth || month;
      for (const row of all('[data-for-months]')) row.hidden = !row.dataset.forMonths.split(' ').includes(selected);
    }
    showSeason();
    new MutationObserver(showSeason).observe(desk, {attributes:true, attributeFilter:['data-selected-month']});

    const stars = $('[data-tool-stars]');
    const list = $('[data-stars-list]');
    const saved = $('#saved-toggle');
    const unsaved = () => saved.getAttribute('aria-pressed') !== 'true';
    function showSaved(show) {
      saved.setAttribute('aria-pressed', String(show));
      stars.hidden = !show;
    }
    // The shared stars script probes storage and installs buttons before DOMContentLoaded.
    document.addEventListener('DOMContentLoaded', () => {
      if (stars.hidden) return;
      $('.directory-summary').before(stars);
      saved.hidden = false;
      saved.setAttribute('aria-controls', stars.id = 'directory-saved');
      const update = () => {
        stars.hidden = unsaved();
        $('#saved-count').textContent = list.childElementCount || '';
      };
      new MutationObserver(update).observe(list,{childList:true});
      update();
      showSaved(list.childElementCount > 0 && !field.value && topic.value === 'all');
      saved.addEventListener('click', () => showSaved(unsaved()));
    }, {once:true});

    const toSearch = $('.to-search');
    toSearch.hidden = false;
    toSearch.addEventListener('click', () => field.focus({preventScroll:true}));
    const linked = () => groups.find(g => location.hash === '#' + g.heading.id || location.hash === '#' + g.section.id);
    function updateExpand() {
      const visible = groups.filter(g => !g.section.hidden);
      expand.hidden = visible.length < 2;
      expand.textContent = visible.every(g => g.details.open) ? 'Collapse all' : 'Expand all';
    }
    function reveal(group) {
      if (!group) return;
      group.details.open = true;
      group.details.querySelector('summary').focus({preventScroll:true});
    }
    for (const g of groups) {
      g.nav.addEventListener('click', () => reveal(g));
      g.details.addEventListener('toggle', updateExpand);
    }
    expand.addEventListener('click', () => {
      const open = groups.some(g => !g.section.hidden && !g.details.open);
      for (const g of groups) if (!g.section.hidden) g.details.open = open;
      updateExpand();
    });
    window.addEventListener('hashchange', () => reveal(linked()));
    const context = [desk, $('#first-party-migrated-tools'), $('#this-week'), $('[data-finder-context]')];
    // Reuse the same links for the activity picker, including out-of-season planning.
    const routes = $('#activity-routes');
    const shortcuts = new Map(all('[data-quick-for]').map(row => [row.dataset.quickFor, row]));
    function showShortcuts(key) {
      const row = shortcuts.get(key);
      routes.hidden = !row;
      if (row) routes.replaceChildren(...[...row.children].map(link => link.cloneNode(true)));
    }
    let filtering = false;
    function apply(event) {
      const value = event?.detail?.mode === 'all' ? '' : field.value.trim().toLowerCase();
      const words = value.split(/\s+/);
      const active = topic.value;
      const filtered = active !== 'all' || !!value;
      showShortcuts(value ? '' : active);
      for (const block of context) block.hidden = filtered;
      if (filtered && !saved.hidden) showSaved(false);
      let shown = 0;
      for (const g of groups) {
        let n = 0;
        for (const card of g.cards) {
          const {tags,text} = entries.get(card);
          const match = hub ? card.dataset.hubMatch !== '0' : words.every(w => text.includes(w));
          card.hidden = !(match && (active === 'all' || tags.has(active)));
          if (!card.hidden) n++;
        }
        shown += n;
        g.section.hidden = g.nav.hidden = !n;
        g.details.querySelector('summary').dataset.count = n;
        if (filtered || filtering) g.details.open = filtered && n > 0;
      }
      filtering = filtered;
      const single = filtered && groups.filter(g => !g.section.hidden).length === 1;
      $('.directory-index').hidden = $('.cluster-nav').hidden = !shown || single;
      $('.directory-index h2').textContent = filtered ? 'Matching tools' : 'All tools';
      if (filtered) $('.browse-index').setAttribute('aria-hidden', 'true');
      else $('.browse-index').removeAttribute('aria-hidden');
      reset.hidden = !filtered;
      count.textContent = filtered && !(hub && value) ? shown + ' of ' + cards.length + ' tools' : '';
      $('#no-results').hidden = shown > 0 || !!(hub && value);
      updateExpand();
    }

    function setTopic(next) {
      topic.value = next;
      try {
        const url = new URL(location.href);
        if (!hub && !field.value) url.searchParams.delete('q');
        if (next === 'all') url.searchParams.delete('topic');
        else url.searchParams.set('topic', next);
        if (linked()) url.hash = '';
        history.replaceState(history.state, '', url);
      } catch { /* File previews and private browsing can disallow URL updates. */ }
      if (typeof window.gtag === 'function') window.gtag('event','tool_filter',{filter:next, placement:'tools-directory'});
      if (hub) hub.run();
      else apply();
    }
    topic.addEventListener('change', () => setTopic(topic.value));
    unfilter.addEventListener('click', () => { setTopic('all'); field.focus(); });
    reset.addEventListener('click', () => { field.value = ''; setTopic('all'); field.focus(); });
    field.addEventListener(hub ? 'hubsearch:change' : 'input', apply);
    const params = new URLSearchParams(location.search);
    const requested = params.get('topic');
    if ([...topic.options].some(o => o.value === requested)) topic.value = requested;
    if (!hub) field.value = (params.get('q') || '').slice(0,120);
    finder.hidden = false;
    if (hub && field.value) hub.run();
    else apply();
    if (!filtering && linked()) reveal(linked());
  }
};
