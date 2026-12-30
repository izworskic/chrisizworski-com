'use strict';
// Run node scripts/fieldbook-pages.cjs after editing the data or the worksheet math.
const fs = require('node:fs');
const path = require('node:path');
const pages = require('../config/fieldbook-planners.json');
const planner = require('../public/assets/project-fieldbook.js');
const site = 'https://chrisizworski.com';
const index = '/chris-izworski-works/';
const text = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const route = p => `/${p.slug}/planner/`;

function fieldset(p,[label,values],n) {
  const fields = planner.fields[p.mode].inputs;
  const controls = fields.map((f,i)=>{
    const id = `input-${n}-${i}`;
    const name = text(p.labels?.[i] || f.label);
    const limits = f.type==='number' ? ` min="${f.min}" max="${f.max}" step="${f.step}" inputmode="${f.step===1?'numeric':'decimal'}"` : '';
    return `<div class="entry"><label for="${id}">${name}</label>
        <input readonly autocomplete="off" id="${id}" data-label="${name}" type="${f.type}"${limits} value="${text(values[i])}"></div>`;
  });
  const ids = fields.map((_,i)=>`input-${n}-${i}`).join(' ');
  return `<fieldset data-scenario="${n}" data-caption="${text(label)}">
      <legend><span class="ordinal" aria-hidden="true">0${n}</span> <span data-scenario-title>${text(label)}</span></legend>
      <div class="answer"><span class="cap" data-output-label>Example result</span>
        <output for="${ids}" aria-live="polite" aria-atomic="true">${text(planner.solve(p.mode,values))}</output></div>
      ${controls.join('\n      ')}
    </fieldset>`;
}

function render(p) {
  const url = site+route(p);
  const title = text(p.title)+' | Chris Izworski';
  const description = p.question+' Compare two examples and try your own numbers with Chris Izworski.';
  const person = {'@id':site+'/#person'};
  const graph = {'@context':'https://schema.org','@graph':[
    {'@type':'WebPage','@id':url+'#page',url,name:p.title,description,inLanguage:'en-US',author:person,publisher:person,
      datePublished:p.updated,dateModified:p.updated,isBasedOn:p.url,...(p.image?{image:p.image[0]}:{})},
    {'@type':'Person',...person,name:'Chris Izworski',url:site+'/'}
  ]};
  const artwork = p.image?`
<meta property="og:image" content="${text(p.image[0])}">
<meta property="og:image:alt" content="${text(p.image[1])}">
<meta name="twitter:image" content="${text(p.image[0])}">
<meta name="twitter:image:alt" content="${text(p.image[1])}">`:'';
  const steps = p.steps.map(([name,id,detail])=>`<li><a href="${text(p.url+(id?'#'+id:''))}">${text(name)}</a><p>${text(detail)}</p></li>`).join('\n      ');
  const nearby = p.related.map(slug=>{
    const other = pages.find(o=>o.slug===slug);
    return `<a href="${route(other)}">${text(other.title)} <span aria-hidden="true">→</span></a>`;
  }).join('\n    ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${text(description)}">
<meta name="author" content="Chris Izworski">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="Tools and field guides by Chris Izworski" href="https://chrisizworski.com/tools/feed.xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Chris Izworski">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${text(description)}">
<meta name="twitter:card" content="${p.image?'summary_large_image':'summary'}">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${text(description)}">${artwork}
<script type="application/ld+json">${JSON.stringify(graph).replaceAll('<','\\u003c')}</script>
<link rel="stylesheet" href="/assets/fieldbook-planners.css?v=1">
<script defer src="/assets/project-fieldbook.js?v=2"></script>
</head>
<body>
<a class="skip" href="#plans">Skip to comparison</a>
<header data-site-navigation><a href="/">Chris Izworski</a><a href="${index}#fieldbook">Fieldbook</a><a href="${text(p.url)}">Original tool</a></header>
<main data-comparison data-mode="${p.mode}" data-topic="${p.category}">
  <div class="intro">
    <div class="cap"><span class="north" aria-hidden="true">◈</span> Fieldbook &nbsp; / &nbsp; ${p.category}</div>
    <h1>${text(p.title)}</h1>
    <p class="question">${text(p.question)}</p>
    <div class="credit">By <a rel="author" href="/chris-izworski/">Chris Izworski</a> <a href="#story">Behind the tool</a></div>
  </div>
  <section id="plans" aria-labelledby="comparison-title" data-no-ads>
    <div class="toolbar">
      <h2 id="comparison-title" data-state>Worked example</h2>
      <div class="actions" data-actions hidden>
        <button type="button" data-restart>Use my numbers</button>
        <button type="button" data-restore hidden>Restore example</button>
        <button type="button" data-print>Print</button>
      </div>
    </div>
    <div class="confirm" data-confirm hidden><span></span> <button type="button" data-yes>Replace</button> <button type="button" data-no>Keep editing</button></div>
    <p class="hint" data-example-hint>Illustrative numbers only. <a href="${text(p.url)}">Open ${text(p.name)} <span aria-hidden="true">↗</span></a></p>
    <p class="hint" data-mixed hidden>Some fields still use example values. Check both plans before using the results.</p>
    <noscript><p>Turn on JavaScript to change the examples. You can still read the calculations and use the checklist.</p></noscript>
    <div class="scenarios">
    ${p.examples.map((a,i)=>fieldset(p,a,i+1)).join('\n    ')}
    </div>
    <p class="example" data-example>${text(p.example)}</p>
    <p class="method">${text(planner.fields[p.mode].help)}</p>
  </section>
  <div class="guide">
    <section aria-labelledby="guide-title">
      <h2 id="guide-title">What to check</h2>
      <p>${text(p.advice)}</p>
      <ol>${steps}</ol>
      ${p.reference?`<p class="reference">Reference · <a href="${text(p.reference[1])}">${text(p.reference[0])}</a></p>`:''}
      <a class="source" href="${text(p.url)}">Open ${text(p.name)} <span aria-hidden="true">↗</span></a>
    </section>
    <section class="tasks" aria-labelledby="todo-title" data-no-ads>
      <h2 id="todo-title">My checklist</h2>
      ${p.checks.map(item=>`<label><input type="checkbox" data-check autocomplete="off"> ${text(item)}</label>`).join('\n      ')}
      <small><span role="status" data-progress></span> · For this visit only</small>
    </section>
  </div>
  <section id="story" aria-labelledby="story-title">
    ${p.photo?`<figure><img src="${text(p.image[0])}" alt="${text(p.image[1])}" loading="lazy" decoding="async"><figcaption>Photograph by Chris Izworski</figcaption></figure>`:''}
    <div><p class="cap">Behind the tool</p>
      <h2 id="story-title">${text(p.name)} and Chris Izworski</h2>
      <p>${text(p.story)}</p>
      <a href="${index}#${p.chapter}">See the related work</a>
    </div>
  </section>
  <nav class="related" aria-label="Related planners">
    <h2>More from the Fieldbook</h2>
    ${nearby}
    <a href="${index}#fieldbook">Browse all 50 guides <span aria-hidden="true">→</span></a>
  </nav>
</main>
<footer>© 2026 <a href="/">Chris Izworski</a></footer>
</body>
</html>
`;
}
if(require.main===module){
  for (const p of pages){
    const file = path.join(__dirname,'..','public',p.slug,'planner','index.html');
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,render(p));
  }
}
module.exports={render,pages,route};
