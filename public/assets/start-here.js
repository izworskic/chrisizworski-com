// Keep every destination in the HTML, including on browsers without scripting.
(() => {
  const controls = document.querySelector('#find-controls');
  const input = document.querySelector('#find-words');
  const counter = document.querySelector('#matches');
  const topics = [...document.querySelectorAll('#topics button')];
  const groups = [...document.querySelectorAll('#guide-results section')];
  const normalize = text => text.toLowerCase().replace(/9[ -]1[ -]1/g, '911')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const items = groups.map(group => {
    const id = group.dataset.section;
    const topic = topics.find(button => button.dataset.topic === id);
    const heading = topic.textContent + ' ' + group.querySelector('h3').textContent;
    const links = [...group.querySelectorAll('li')].map(li => {
      const words = [heading, li.querySelector('a').textContent, li.querySelector('span').textContent, li.dataset.terms];
      return { li, index: normalize(words.join(' ')) };
    });
    return { group, id, links };
  });

  function filter(active = topics.find(button => button.getAttribute('aria-pressed') === 'true')) {
    const terms = normalize(input.value).split(' ').filter(Boolean);
    const topic = active.dataset.topic;
    let count = 0;
    for (const button of topics) button.setAttribute('aria-pressed', String(active === button));
    for (const { group, id, links } of items) {
      const before = count;
      for (const { li, index } of links) {
        li.hidden = (topic !== undefined && topic !== id) || !terms.every(word => index.includes(word));
        if (!li.hidden) count++;
      }
      group.hidden = count === before;
    }
    counter.textContent = count
      ? count + (count === 1 ? ' result' : ' results')
      : 'No matches here. Reset the guide or try a shorter search.';
  }

  topics.forEach(button => button.addEventListener('click', () => filter(button)));
  input.addEventListener('input', () => filter());
  document.querySelector('#clear-guide').addEventListener('click', () => {
    input.value = '';
    filter(topics[0]);
    input.focus();
  });
  // Retain the current choice on Back without putting typed terms into links or URLs.
  document.querySelector('#guide-results').addEventListener('click', event => {
    if (!event.target.closest('a')) return;
    const topic = topics.findIndex(button => button.getAttribute('aria-pressed') === 'true');
    history.replaceState({ ...history.state, startGuide: { topic, text: input.value } }, '');
  });
  const saved = history.state?.startGuide;
  if (typeof saved?.text === 'string') input.value = saved.text;
  filter(topics[saved?.topic] || topics[0]);
  window.addEventListener('pageshow', () => filter());
  controls.hidden = false;
})();
