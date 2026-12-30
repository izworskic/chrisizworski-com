#!/usr/bin/env node
// Renders the seed catalog rows, answer line and ItemList into public/seed-catalogs/index.html
// from data/seed-catalogs/roster.json. Edit the roster, then run:
//
//   node scripts/seed-catalogs/render-page.mjs          (write)
//   node scripts/seed-catalogs/render-page.mjs --check  (fail if the page is out of date)
//
// Everything a visitor needs is in the static HTML, so the page works with JavaScript off.
// public/assets/seed-catalogs.js only adds filters and the weekly check status.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..', '..');
export const ROSTER_PATH = path.join(root, 'data/seed-catalogs/roster.json');
export const PAGE_PATH = path.join(root, 'public/seed-catalogs/index.html');

const PRINT_LABEL = {
  free: 'Free print catalog',
  paid: 'Paid print catalog',
  limited: 'Limited print run',
  request: 'Print copy on request',
  unconfirmed: 'Print catalog not confirmed',
};

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function filterTags(company) {
  const tags = [];
  if (company.print === 'free') tags.push('free');
  if (company.digitalUrl) tags.push('digital');
  const focus = company.focus.join(' ').toLowerCase();
  if (/heirloom|open-pollinated/.test(focus)) tags.push('heirloom');
  if (/organic/.test(focus)) tags.push('organic');
  if (company.michigan) tags.push('michigan');
  if (company.group === 'flowers-herbs-natives') tags.push('flowers');
  return tags;
}

export function renderRow(c) {
  const actions = [`<a class="req" href="${esc(c.requestUrl)}" rel="noopener" target="_blank">${c.requestUrl === c.site ? 'Visit site' : 'Request catalog'}<span class="sr-only"> from ${esc(c.name)}</span></a>`];
  if (c.digitalUrl && c.digitalUrl !== c.requestUrl) {
    actions.push(`<a class="pdf" href="${esc(c.digitalUrl)}" rel="noopener" target="_blank">Digital catalog<span class="sr-only"> from ${esc(c.name)}</span></a>`);
  }
  return [
    `    <li class="catalog" id="${esc(c.id)}" data-id="${esc(c.id)}"${c.requestUrl === c.site ? ' data-page="site"' : ''} data-tags="${filterTags(c).join(' ')}">`,
    `      <div>`,
    `        <h3>${esc(c.name)}<span class="where">${esc(c.state)}</span></h3>`,
    `        <span class="print print-${esc(c.print)}">${PRINT_LABEL[c.print]}</span>`,
    `        <p class="note">${esc(c.printNote)}</p>`,
    `        <p class="focus">Known for: ${esc(c.focus.join(', '))}</p>`,
    `        <p class="status" data-status>Weekly check: open the link to see this season's offer.</p>`,
    `      </div>`,
    `      <div class="actions">${actions.join('')}</div>`,
    `    </li>`,
  ].join('\n');
}

export function renderAnswer(companies) {
  const free = companies.filter((c) => c.print === 'free').length;
  const otherPrint = companies.filter((c) => ['paid', 'limited', 'request'].includes(c.print)).length;
  const digital = companies.filter((c) => c.digitalUrl).length;
  return `  <p class="answer"><strong>${free} of ${companies.length}</strong> seed companies here mail a free print catalog when you ask. ${otherPrint} more offer print copies that are paid, limited or sent on request, and ${digital} link a catalog you can read online today.</p>`;
}

// dateModified belongs to scripts/stamp-freshness.mjs, which sets it from git history, so the
// renderer keeps whatever date the page already carries.
export function renderJsonLd(companies, dateModified) {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': 'https://chrisizworski.com/#person',
        name: 'Chris Izworski',
        url: 'https://chrisizworski.com/',
        sameAs: [
          'https://www.linkedin.com/in/chris-izworski-15294510',
          'https://www.wikidata.org/wiki/Q138283432',
          'https://www.youtube.com/@izworskic',
        ],
      },
      {
        '@type': 'CollectionPage',
        '@id': 'https://chrisizworski.com/seed-catalogs/#page',
        url: 'https://chrisizworski.com/seed-catalogs/',
        name: 'Free Seed Catalogs to Request Now',
        description: "How to get each seed company's catalog: free print, paid print or a downloadable copy, with request pages checked every week.",
        datePublished: '2026-12-01',
        hasPart: { '@id': 'https://chrisizworski.com/seed-catalogs/#field-photographs' },
        dateModified,
        author: { '@id': 'https://chrisizworski.com/#person' },
        publisher: { '@id': 'https://chrisizworski.com/#person' },
        mainEntity: { '@id': 'https://chrisizworski.com/seed-catalogs/#list' },
      },
      {
        '@type': 'ItemList',
        '@id': 'https://chrisizworski.com/seed-catalogs/#list',
        name: 'Seed company catalogs',
        numberOfItems: companies.length,
        itemListElement: companies.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: c.site })),
      },
    ],
  };
  return `<script type="application/ld+json">\n${JSON.stringify(graph, null, 2)}\n</script>`;
}

function replaceBlock(html, name, body) {
  const start = `<!-- seed-catalogs:${name}:start -->`;
  const end = `<!-- seed-catalogs:${name}:end -->`;
  const a = html.indexOf(start);
  const b = html.indexOf(end);
  if (a < 0 || b < a) throw new Error(`Missing ${name} markers in ${PAGE_PATH}`);
  return `${html.slice(0, a + start.length)}\n${body}\n${html.slice(b)}`;
}

export function renderPage(html, roster) {
  const companies = roster.companies;
  let out = replaceBlock(html, 'rows', companies.map(renderRow).join('\n'));
  out = replaceBlock(out, 'answer', renderAnswer(companies));
  const stamped = html.match(/"dateModified": "(\d{4}-\d{2}-\d{2})"/);
  out = replaceBlock(out, 'jsonld', renderJsonLd(companies, stamped ? stamped[1] : roster.reviewedOn));
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const roster = JSON.parse(fs.readFileSync(ROSTER_PATH, 'utf8'));
  const current = fs.readFileSync(PAGE_PATH, 'utf8');
  const next = renderPage(current, roster);
  if (process.argv.includes('--check')) {
    if (next !== current) {
      console.error('public/seed-catalogs/index.html is out of date. Run: node scripts/seed-catalogs/render-page.mjs');
      process.exit(1);
    }
    console.log('seed catalogs page is in sync with the roster');
  } else {
    fs.writeFileSync(PAGE_PATH, next);
    console.log(`Rendered ${roster.companies.length} catalogs into public/seed-catalogs/index.html`);
  }
}
