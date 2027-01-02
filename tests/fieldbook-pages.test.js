'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pages,render,route}=require('../scripts/fieldbook-pages.cjs');
const {fields,solve}=require('../public/assets/project-fieldbook.js');
const read=p=>fs.readFileSync(path.join(__dirname,'../public',p),'utf8');
const home='https://chrisizworski.com';
const works=read('chris-izworski-works/index.html');
const sitemap=read('sitemap.xml');

test('Standalone guides have one discoverable address each with their own byline, examples and links',async()=>{
  const {addSiteNavigation}=await import('../lib/site-navigation.mjs');
  assert.equal(pages.length,50);
  assert.equal((sitemap.match(/\/planner\/<\/loc>/g)||[]).length,pages.length);
  for(const field of ['slug','url','title','question','example','advice','story','key']){
    assert.equal(new Set(pages.map(p=>p[field])).size,50,field);
  }
  const inbound=new Set(pages.flatMap(p=>p.related));
  for(const p of pages){
    const url=home+route(p);
    const doc=read(route(p)+'index.html');
    assert.equal(doc,render(p),`Regenerate ${p.slug} with node scripts/fieldbook-pages.cjs`);
    assert.ok(inbound.has(p.slug),p.slug);
    assert.ok(!p.related.includes(p.slug)&&new Set(p.related).size>=2);
    assert.match(p.slug,/^[a-z0-9-]+$/);
    assert.ok(doc.includes(`<title>${p.title} | Chris Izworski</title>`));
    assert.ok(doc.includes(`rel="canonical" href="${url}"`));
    assert.ok(doc.includes(`href="${p.url}"`));
    assert.ok(doc.includes(`href="/chris-izworski/"`)&&p.story.includes('Chris Izworski'));
    assert.match(doc,/name="robots" content="index,follow/);
    assert.doesNotMatch(doc,/<iframe|<form|noindex/i);
    assert.ok(addSiteNavigation(doc,route(p)).includes('id="ci-nav"'),p.slug);
    const graph=JSON.parse(doc.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
    assert.equal(graph[0].url,url);
    // The visible teaching figure now owns WebPage.image. OG and X keep their original artwork below.
    const displayed = doc.split('<figure data-fieldbook-figure>')[1].split('</figure>')[0].match(/<img src="([^"]+)"/)[1];
    assert.equal(graph[0].image,displayed,p.slug);
    assert.equal(graph[0].image,graph.find(node=>node['@id']===graph[0].primaryImageOfPage['@id']).contentUrl,p.slug);
    assert.match(p.image[0],/^https:\/\//);
    assert.ok(p.image[1].trim().length,p.slug);
    for(const tag of ['property="og:image"', 'name="twitter:image"']) {
      assert.equal(doc.split(tag).length,2,p.slug);
      assert.ok(doc.includes(tag+' content="'+p.image[0].replaceAll('&','&amp;')+'"'),p.slug);
    }
    assert.equal(graph[0].author['@id'],home+'/#person');
    assert.equal(graph[1]['@id'],graph[0].author['@id']);
    assert.equal(graph[0].dateModified,p.updated);
    const detail=works.split(`id="fieldbook-${p.key}"`)[1].split('</details>')[0];
    assert.ok(detail.includes(`href="${route(p)}"`),p.key);
    assert.equal(sitemap.split(`<loc>${url}</loc>`).length,2,p.slug);
    assert.ok(sitemap.split(`<loc>${url}</loc>`)[1].split('</url>')[0].includes(`<lastmod>${p.updated}</lastmod>`),p.slug);
  }
});

test('Both scenarios work before scripting and handle missing measurements independently',()=>{
  assert.deepEqual(new Set(pages.map(p=>p.mode)),new Set(Object.keys(fields)));
  for(const p of pages){
    assert.equal(p.examples.length,2);
    const outputs=[...render(p).matchAll(/<output [^>]+>([\s\S]*?)<\/output>/g)].map(m=>m[1]);
    assert.equal(outputs.length,2);
    assert.equal(p.checks.length,3);
    for(const [i,[caption,values]] of p.examples.entries()){
      const answer=solve(p.mode,values);
      assert.ok(caption);
      assert.equal(values.length,fields[p.mode].inputs.length);
      if(p.labels)assert.equal(p.labels.length,values.length);
      assert.doesNotMatch(answer,/^Check |^Enter |NaN|undefined|Invalid/);
      assert.equal(outputs[i],answer);
      for(const n of values.keys()){
        assert.match(solve(p.mode,values.map((v,j)=>j===n?'':v)),/^Enter /);
      }
    }
    assert.notDeepEqual(p.examples[0][1],p.examples[1][1],p.slug);
  }
  const examples=slug=>pages.find(p=>p.slug===slug).examples.map(([,a])=>a);
  assert.match(solve('watch',examples('soo-locks')[1]),/1:15 PM/);
  assert.match(solve('carry',examples('isle-royale-canoe-routes')[1]),/^1.5 miles/);
  assert.match(solve('pace',examples('michigan-cross-country-skiing')[1]),/^2 hr 50 min/);
});
