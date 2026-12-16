/* Measure a story once per position type and page load. No local storage.
 * A real report gets its own event group, outside quiet-choice comparisons. */
(function () {
  'use strict';
  const cover = document.querySelector('.hf-cover');
  if (!cover || !window.IntersectionObserver || !window.homeEdition) return;
  const states = new Map(), views = new Set(), opens = new Set();
  function track(action, key) {
    if (document.hidden || typeof window.gtag !== 'function') return false;
    try {
      window.gtag('event', 'home_story_' + action, { content_id: key, transport_type: 'beacon' });
      return true;
    } catch (_) { return false; }
  }
  function view(key) {
    if (!views.has(key) && track('view', key)) views.add(key);
    return views.has(key);
  }
  function visible(link) {
    const r = link.getBoundingClientRect();
    const height = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
    const width = Math.min(innerWidth, r.right) - Math.max(0, r.left);
    return r.width > 0 && r.height > 0 && height > 0 && width > 0 && height * width >= r.width * r.height / 2;
  }
  function sync(link) {
    const state = states.get(link);
    clearTimeout(state.timer);
    state.key = null;
    // Skip the unranked initial fallback and expired reports held by focus.
    if (!['true', 'false'].includes(link.dataset.report)) return;
    const id = link.dataset.story;
    if (!Object.hasOwn(window.homeEdition.slugs, id) || link.dataset.trackTool !== window.homeEdition.slugs[id]) return;
    const placement = link.classList.contains('hf-feature') ? 'cover' : 'pick';
    const key = (link.dataset.report === 'true' ? 'report-' : '') + placement + '.' + id;
    state.key = key;
    if (document.hidden || views.has(key) || !visible(link)) return;
    state.timer = setTimeout(() => {
      if (state.key === key && visible(link)) view(key);
    }, 1000);
  }
  const observer = new IntersectionObserver(changes => {
    for (const change of changes) sync(change.target);
  }, { threshold: [0, 0.5] });
  function opened(e) {
    if (!e.isTrusted || (e.type === 'auxclick' && e.button !== 1)) return;
    const link = e.target.closest('a');
    const key = states.get(link)?.key;
    if (!key || opens.has(key) || document.hidden) return;
    // A deliberate open also establishes exposure for a fast reader.
    if (view(key) && track('open', key)) opens.add(key);
  }
  for (const link of cover.querySelectorAll('a')) {
    states.set(link, {});
    observer.observe(link);
  }
  function refresh() { for (const link of states.keys()) sync(link); }
  cover.querySelector('.hf-feature').addEventListener('edition', refresh);
  document.addEventListener('visibilitychange', refresh);
  cover.addEventListener('click', opened);
  cover.addEventListener('auxclick', opened);
  refresh();
})();
