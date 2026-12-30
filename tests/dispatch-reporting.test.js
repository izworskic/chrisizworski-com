const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

const read = slug => readFileSync('public/' + slug + '/index.html', 'utf8');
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
