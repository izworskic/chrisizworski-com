'use strict';

const { audience, rankedEdition } = require('./home-edition');
const { clock, choices, slugs } = require('../../public/assets/home-edition');
const { tools } = require('../../data/hub-search/corpus.json');
const site = 'https://chrisizworski.com/';
const known = new Map(Object.entries(slugs).map(([id, slug]) => [site + slug + '/', id]));

// Only the checked-in directory supplies IDs and destinations. Match the exact
// page rather than crediting a whole domain or distributing unattributed totals.
const catalog = tools.map(({ id, href, months, tags }) => {
  const url = new URL(href, site).href;
  const topic = known.get(url);
  const group = /\b(freighters|ships)\b/.test(tags) ? 'ships'
    : /\b(toll|tolls|ezpass)\b/.test(tags) ? 'roads'
    : /\b(snow|ski)\b/.test(tags) ? 'snow'
    : /\b(garden|gardening)\b/.test(tags) ? 'garden'
    : /\b(birding|bird)\b/.test(tags) ? 'birds' : id;
  return { id, url, topic, group, months: months.split(',').map(Number) };
});

function forTools(snapshot, now) {
  const evidence = audience(snapshot, now);
  const home = rankedEdition(now, evidence);
  const more = [];
  // Keep the four homepage positions intact. Extra links need actual evidence.
  if (!evidence) return { ...home, more };
  const at = clock(now);
  const eligible = new Map(choices(at).map(c => [c.id, c]));
  const month = Math.floor(at.md / 100);
  const ranked = [];
  for (const tool of catalog) {
    if (!tool.months.includes(month)) continue;
    // Respect narrower windows such as lock season and the full moon.
    if (tool.topic && (!eligible.has(tool.topic) || home.picks.includes(tool.topic))) continue;
    if (tool.id === 'white-christmas-michigan' && at.md > 1225) continue;
    const signal = evidence.score(tool.url);
    if (!(signal > 0)) continue;
    const seasonal = eligible.get(tool.topic)?.points ?? (tool.months.length < 12 ? 14 : 8);
    ranked.push({ id: tool.id, group: tool.group, score: seasonal + signal });
  }
  const groups = new Set();
  for (const tool of ranked.sort((a, b) => b.score - a.score)) {
    if (groups.has(tool.group)) continue;
    groups.add(tool.group);
    more.push(tool.id);
    if (more.length === 6) break; // Room for client-side live promotions and deduplication.
  }
  return { ...home, more };
}

module.exports = { forTools };
