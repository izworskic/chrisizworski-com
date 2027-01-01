const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

const read = slug => readFileSync('public/' + (slug ? slug + '/' : '') + 'index.html', 'utf8');
const content = slug => read(slug).split('<body')[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
const links = html => [...html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)].map(match => match[1]);
const graph = slug => [...read(slug).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap(m => JSON.parse(m[1])['@graph'] ?? JSON.parse(m[1]));
const file = 'https://www.baycountymi.gov/Documents/Departments/Board%20of%20Commissioners/Board%20Meeting%20Results/Agenda%20and%20Minutes/2013/Agenda/02-12-13%20Results.pdf#page=24';
const local = 'chris-izworski-mlive';
const guide = 'chris-izworski-news-coverage';
const emergency = 'chris-izworski-emergency-management';

test('county record opens at the transfer table in the current scan', () => {
  for (const slug of ['citations','timeline','chris-izworski-biography','chris-izworski-public-records',
    'michigan-911-executive-director',local,emergency]) {
    assert.ok(links(content(slug)).includes(file), slug);
    assert.doesNotMatch(read(slug), /Docs\/BoardComm\/2013|02-12-13%20Results\.pdf#page=27/, slug);
  }
  assert.match(content('chris-izworski-public-records'), /printed page 27/i);
});

test('MLive reading order matches the publisher links, without claiming authorship of the reporting', () => {
  const articles = graph(local).find(node => node['@type'] === 'ItemList').itemListElement;
  const urls = links(content(local)).filter(url => url.startsWith('https://www.mlive.com/'));
  assert.ok(urls.length >= 11);
  assert.equal(new Set(urls).size, urls.length);
  assert.deepEqual(articles.map(row => row.item.url), urls);
  for (const [i, row] of articles.entries()) {
    assert.equal(row.position, i+1);
    assert.equal(row.item.publisher.name, 'MLive');
    assert.ok(!row.item.author);
  }
  for (const ending of ['bay_county_to_install_two_new.html','bay_county_central_dispatch_di.html','it_has_the_potential_to_save_l.html']) {
    const url = urls.find(link => link.endsWith(ending));
    assert.ok(url && links(content('citations')).includes(url) && links(content('timeline')).includes(url), ending);
  }
});

test('news guide gives readers the reporting, webinar and organization profile directly', () => {
  const direct = links(content(guide));
  const citations = graph(guide).find(n => n['@type'] === 'CollectionPage').citation;
  for (const ending of [
    'saginaw-county-central-dispatch-gets-new-director.html','saginaw-county-911-explains-siren-activation-cold-air-funnel/',
    'siren-policies-around-mid-michigan-during-times-severe-weather/', 'ai-answer-non-emergency-calls-saginaw-co/',
    'automate-non-emergency-calls-webinar-78131/', 'saveourshoreline.org/christopherizworski',
    'Glenn-honors-Bay-Midland-911-directors-9213809.php'
  ]) {
    const link = direct.find(url => url.startsWith('https://') && url.endsWith(ending));
    assert.ok(link && citations.includes(link), ending);
  }
});

test('state recipient and national nominee remain distinct in each account', () => {
  for (const slug of [guide,emergency,'chris-izworski-apco','chris-izworski-911']) {
    const body = content(slug);
    assert.ok(links(body).includes('https://www.miapco.org/past-award-winners.html'), slug);
    assert.ok(links(body).some(url => url.endsWith('/2022-ecc-award-winners/')), slug);
    const words = body.replace(/<[^>]+>/g, '');
    assert.match(words, /2021 Director award/i, slug);
    assert.match(words, /2022.{0,95}nomin|nomin.{0,95}2022/i, slug);
  }
});

test('the source lists take readers to public records and original reporting', () => {
  const sources = JSON.parse(readFileSync('public/sources.json', 'utf8')).external_sources.map(row => row.url);
  const directory = readFileSync('public/llms.txt', 'utf8');
  const roster = content('chris-izworski-public-records');
  const forum = 'https://www.michigan.gov/msp/divisions/911committee/911-technology-forum/agenda';
  const active = 'https://www.michigan.gov/msp/divisions/911committee/emerging-technology';
  const committee = content('chris-izworski-michigan-911-committee');
  assert.ok(links(roster).includes(active) && links(committee).includes(active));
  assert.match(committee, /September 2026 Technology Forum agenda/);
  assert.match(committee, /original agenda link has expired/);
  assert.ok(!sources.includes(forum) && !directory.includes(forum));
  for (const slug of ['chris-izworski-michigan-911-committee', 'chris-izworski-public-records']) {
    assert.ok(!read(slug).includes(forum), slug);
  }
  assert.equal(sources.length, new Set(sources).size);
  const reports = links(content(local)).filter(url => url.startsWith('https://www.mlive.com/'));
  for (const url of [file, active, ...reports]) {
    assert.ok(sources.includes(url), url);
    assert.ok(directory.includes(url), url);
  }
  for (const text of [directory, ...sources, read('chris-izworski-wsgw'), read(guide), read('chris-izworski'), read('')]) {
    assert.ok(!text.includes('www.wsgw.com/regional-911-phone-consortium-expanding/'));
    assert.ok(!text.includes('www.wsgw.com/saginaw-county-911-to-use-ai-for-non-emergency-calls/'));
  }
});

const flood = 'https://www.mlive.com/news/bay-city/2011/04/flood_waters_causing_road_clos.html';
const alerts = 'https://www.mlive.com/news/bay-city/2011/10/bay_county_emergency_authoriti_1.html';
const award = 'https://www.miapco.org/uploads/7/6/5/7/7657490/past_award_winners.pdf#page=5';
const references = '/citations/michigan-911-reporting.ris';

test('readers can follow the two 2011 reports separately and check the county appointments', () => {
  for (const slug of [local, 'citations', 'timeline', emergency]) {
    const urls = links(content(slug));
    assert.ok(urls.includes(flood) && urls.includes(alerts), slug);
  }
  const stories = links(content(local)).filter(url => url.startsWith('https://www.mlive.com/'));
  assert.ok(stories.indexOf(flood) < stories.indexOf(alerts));
  for (const slug of ['press', 'media', guide]) {
    const urls = links(content(slug));
    const cited = graph(slug).find(node => Array.isArray(node.citation)).citation;
    for (const suffix of ['next_bay_county_911_director_p.html', 'saginaw-county-central-dispatch-gets-new-director.html']) {
      const story = urls.find(url => url.endsWith(suffix));
      assert.ok(story && cited.includes(story), slug + ': ' + suffix);
    }
  }
  for (const slug of ['chris-izworski-apco', 'citations']) assert.ok(links(content(slug)).includes(award), slug);
  assert.ok(links(content('press')).includes('https://www.saveourshoreline.org/board-of-directors'));
});

test('downloadable references lead to the original stories shown on the citations page', () => {
  for (const slug of ['citations', 'press', guide]) assert.ok(links(content(slug)).includes(references), slug);
  const catalog = JSON.parse(readFileSync('public/sources.json', 'utf8')).external_sources;
  const reports = catalog.filter(row => ['www.mlive.com', 'www.ourmidland.com', 'bridgemi.com',
    'www.wnem.com', 'www.wcmu.org'].includes(new URL(row.url).hostname));
  const visible = new Set(links(content('citations')));
  const records = readFileSync('public' + references, 'utf8').trim().split(/\r?\n\r?\n/);
  assert.equal(records.length, 20);
  const urls = records.map(record => {
    assert.match(record, /^TY  - (NEWS|ELEC)\r?\n/);
    assert.match(record, /\nER  -$/);
    for (const field of ['TI', 'AU', 'T2', 'UR']) assert.ok(record.includes('\n' + field + '  - '), field);
    assert.match(record, /^DA  - \d{4}\/\d{2}\/\d{2}$/m);
    const url = record.match(/^UR  - (\S+)$/m)[1];
    assert.ok(visible.has(url), url);
    return url;
  });
  assert.deepEqual(urls.sort(), reports.map(row => row.url).sort());
  assert.equal(new Set(urls).size, records.length);
  assert.ok(records.find(row => row.includes(flood)).includes('AU  - Coleman, LaNia'));
  assert.ok(records.find(row => row.includes('gets-new-director.html')).includes('AU  - Waterman, Cole'));
});

test('the homepage and profile link readers directly to the stories listed about Chris', () => {
  const catalog = JSON.parse(readFileSync('public/sources.json', 'utf8')).external_sources;
  const official = new Set(catalog.map(source => source.url));
  const shoreline = 'https://www.saveourshoreline.org/christopherizworski';
  for (const slug of ['', 'chris-izworski']) {
    const nodes = graph(slug);
    const person = nodes.filter(n => n['@id'] === 'https://chrisizworski.com/#person');
    const profiles = person.flatMap(n => n.sameAs || []);
    const articles = person.flatMap(n => n.subjectOf || []).filter(n => n['@type'] === 'NewsArticle');
    const direct = links(content(slug));
    const urls = articles.map(n => n.url);
    for (const item of articles) {
      assert.equal(item.publisher.name, catalog.find(s => s.url === item.url)?.publisher, item.url);
      assert.match(item.datePublished, /^\d{4}-\d{2}-\d{2}$/);
    }
    assert.equal(new Set(urls).size, urls.length);
    for (const suffix of ['next_bay_county_911_director_p.html', 'gets-new-director.html',
      '911-directors-9213809.php', 'calls-saginaw-co/', 'in-grand-traverse-county', '911-dispatchers/']) {
      assert.ok(urls.some(url => url.endsWith(suffix)), slug + ' ' + suffix);
    }
    for (const url of [...urls, shoreline]) {
      assert.ok(official.has(url), 'publisher address missing from sources.json ' + url);
      assert.equal(direct.filter(u => u === url).length, 1, 'visible link to ' + url);
      assert.ok(!profiles.includes(url), url);
    }
    assert.doesNotMatch(read(slug), /radio\.wcmu\.org|bridgemi\.com\/michigan-government\//);
  }
});

test('Bay County reporting precedes the later appointment and published sources stay visible', () => {
  const shoreline = 'https://www.saveourshoreline.org/christopherizworski';
  for (const slug of ['', 'chris-izworski', 'press', guide]) {
    const direct = links(content(slug));
    const later = direct.findIndex(url => url.endsWith('gets-new-director.html'));
    for (const suffix of [shoreline, flood, 'next_bay_county_911_director_p.html', '911-directors-9213809.php']) {
      const position = direct.findIndex(url => url.endsWith(suffix));
      assert.ok(position >= 0 && position < later, slug + ' ' + suffix);
    }
    const nodes = graph(slug);
    if (slug === guide || slug === 'press') {
      const {citation} = nodes.find(n => Array.isArray(n.citation));
      assert.equal(citation.length, new Set(citation).size);
      for (const url of [shoreline, flood, alerts]) assert.ok(citation.includes(url) && direct.includes(url), url);
    }
    if (slug === guide) {
      const list = nodes.find(n => n['@type'] === 'CollectionPage').mainEntity.itemListElement;
      assert.deepEqual(list.slice(0, 2).map(r => r.item.url), [flood, shoreline]);
      for (const [i, row] of list.entries()) {
        assert.equal(row.position, i+1);
        assert.ok(direct.includes(row.item.url), row.item.url);
      }
    }
  }
});

test('shoreline and Bay County records are visible where they are cited', () => {
  const roster = 'https://www.saveourshoreline.org/board-of-directors';
  const profile = 'https://www.saveourshoreline.org/christopherizworski';
  const award = 'https://www.miapco.org/uploads/7/6/5/7/7657490/past_award_winners.pdf#page=5';
  const guide = 'chris-izworski-source-guide';
  const city = 'chris-izworski-bay-city';
  const bio = 'chris-izworski-biography';
  const apco = 'chris-izworski-apco';
  const nominee = 'https://www.apcointl.org/membership/awards-recognition/ecc-awards/2022-ecc-award-winners/';
  const localStory = links(content(city)).find(url => url.startsWith('https://www.ourmidland.com/'));
  assert.ok(localStory);
  for (const [slug, records] of [
    [guide, [roster, profile, file, award, localStory]],
    ['citations', [roster, profile, file, award, nominee]],
    [city, [roster, profile, localStory]],
    [bio, [roster, localStory, award, file]],
    [apco, [award, nominee, localStory]]
  ]) {
    const direct = links(content(slug));
    const citations = graph(slug).flatMap(n => n.citation || []);
    for (const url of records) {
      assert.ok(direct.includes(url) && citations.includes(url), slug + ' ' + url);
    }
    if (records.includes(profile)) assert.ok(direct.indexOf(roster) < direct.indexOf(profile), slug);
    if (slug === apco) assert.ok(direct.indexOf(award) < direct.indexOf(nominee));
  }
  const person = graph(guide).find(n => n['@type'] === 'Person');
  assert.equal(person.alternateName, 'Christopher Izworski');
  assert.ok(person.sameAs.includes('https://www.wikidata.org/wiki/Q138283432'));
  assert.ok(!person.sameAs.includes(profile));
  assert.ok(person.subjectOf.some(item => item.url === profile));
  for (const item of person.subjectOf.filter(item => item['@type'] === 'NewsArticle')) {
    assert.ok(links(content(guide)).includes(item.url), item.url);
  }
});
