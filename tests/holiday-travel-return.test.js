'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const CizMemory = require('../public/assets/ciz-memory.js');
const CizDelta = require('../public/assets/ciz-delta.js');
const HTR = require('../public/assets/holiday-travel-return.js');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('buildPlanId, parsePlanId, planLabel and planUrl validate and reject malformed plans', () => {
  const id = HTR.buildPlanId({
    holiday: 'christmas',
    dir: 'there',
    year: 2026,
    plan: { from: 'ord', to: 'lga', via: null, layover: 60, depart: -2 * 1440 + 17 * 60, deadline: -1 * 1440 + 12 * 60 },
  });
  assert.equal(id, 'xm|there|ORD|LGA|nonstop|60|-2.17|-1.12|2026');
  assert.ok(id.length <= 60);
  assert.match(id, HTR.PLAN_ID_RE);

  const parsed = HTR.parsePlanId(id);
  assert.deepEqual(parsed, {
    id,
    holiday: 'christmas',
    holCode: 'xm',
    dir: 'there',
    from: 'ORD',
    to: 'LGA',
    via: 'nonstop',
    layover: 60,
    depDay: -2,
    depHour: 17,
    dueDay: -1,
    dueHour: 12,
    year: 2026,
  });
  assert.equal(HTR.planLabel(parsed), 'ORD → LGA · Xmas 2026');
  assert.equal(
    HTR.planUrl(parsed),
    'https://chrisizworski.com/holiday-travel/?h=xm&m=fly&d=there&from=ORD&to=LGA&via=nonstop&lay=60&dep=-2.17&due=-1.12&y=2026#departure-dashboard'
  );

  const connId = HTR.buildPlanId({
    holiday: 'thanksgiving',
    dir: 'home',
    year: 2026,
    plan: { from: 'ORD', to: 'SLC', via: 'DEN', layover: 90, depart: 3 * 1440 + 8 * 60, deadline: 3 * 1440 + 22 * 60 },
  });
  assert.equal(connId, 'th|home|ORD|SLC|DEN|90|3.8|3.22|2026');
  const connParsed = HTR.parsePlanId(connId);
  assert.equal(HTR.planLabel(connParsed), 'ORD → DEN → SLC · Thx 2026');
  assert.equal(connParsed.holiday, 'thanksgiving');
  assert.equal(
    HTR.planUrl(connParsed),
    'https://chrisizworski.com/holiday-travel/?h=th&m=fly&d=home&from=SLC&to=ORD&via=DEN&lay=90&dep=3.8&due=3.22&y=2026#departure-dashboard'
  );

  // Rejections
  assert.equal(HTR.buildPlanId(null), null);
  assert.equal(HTR.buildPlanId({ holiday: 'easter', dir: 'there', year: 2026, plan: { from: 'ORD', to: 'LGA', layover: 60, depart: 0, deadline: 60 } }), null);
  assert.equal(HTR.buildPlanId({ holiday: 'th', dir: 'there', year: 2026, plan: { from: 'ORD', to: 'ORD', layover: 60, depart: 0, deadline: 60 } }), null);
  assert.equal(HTR.buildPlanId({ holiday: 'th', dir: 'there', year: 2026, plan: { from: 'ORD', to: 'LGA', via: 'ORD', layover: 60, depart: 0, deadline: 60 } }), null);
  assert.equal(HTR.buildPlanId({ holiday: 'th', dir: 'there', year: 2026, plan: { from: 'ORD', to: 'LGA', layover: 5, depart: 0, deadline: 60 } }), null);
  assert.equal(HTR.buildPlanId({ holiday: 'th', dir: 'there', year: 2026, plan: { from: 'ORD', to: 'LGA', layover: 60, depart: -8 * 1440, deadline: 60 } }), null);

  assert.equal(HTR.parsePlanId(''), null);
  assert.equal(HTR.parsePlanId('xm|there|ord|lga|nonstop|60|-2.17|-1.12|2026'), null);
  assert.equal(HTR.parsePlanId('xm|there|ORD|ORD|nonstop|60|-2.17|-1.12|2026'), null);
  assert.equal(HTR.parsePlanId('xm|there|ORD|LGA|LGA|60|-2.17|-1.12|2026'), null);
  assert.equal(HTR.parsePlanId('xm|there|ORD|LGA|nonstop|60|-2.25|-1.12|2026'), null);
  assert.equal(HTR.parsePlanId('xm|there|ORD|LGA|nonstop|60|-2.17|-1.12|2026|extra'), null);
});

test('extractTripBaseline and mergeBaseline enforce 5m FAA, 30m complete NWS, and event-level faaSig', () => {
  const now = Date.parse('2026-12-23T15:00:00Z');
  const plan = { from: 'ORD', to: 'LGA', via: 'DTW', layover: 60, depart: -2 * 1440 + 17 * 60, deadline: -1 * 1440 + 12 * 60 };

  // Fresh FAA (4m ago) with two ORD notices, expired DTW notice omitted, and fresh complete NWS warning
  const stFresh = {
    riskBand: '10–15%',
    plan,
    faaSnapshot: {
      status: 'available',
      checkedAt: new Date(now - 240000).toISOString(),
      events: [
        { airport: 'ORD', type: 'departureDelay', label: 'Departure delay', averageMinutes: 30, end: new Date(now + 3600000).toISOString() },
        { airport: 'ORD', type: 'groundStop', label: 'Ground stop', end: new Date(now + 3600000).toISOString() },
        { airport: 'DTW', label: 'Expired', end: new Date(now - 1000).toISOString() },
        { airport: 'MCO', label: 'Other airport' },
      ],
    },
    dashboardWeather: {
      state: 'done',
      label: 'Significant weather warning',
      detail: 'Retrieved Dec 23, 2:50 PM UTC. Not a flight delay forecast.',
      checkedAt: new Date(now - 600000).toISOString(),
      partial: false,
    },
  };
  const bFresh = HTR.extractTripBaseline(stFresh, now);
  assert.equal(Object.keys(bFresh).length, 7);
  assert.equal(bFresh.riskBand, '10–15%');
  assert.equal(bFresh.faaAffected, 'ORD');
  assert.equal(bFresh.faaCount, 2); // Counts active notices, not just airports
  assert.ok(typeof bFresh.faaSig === 'string' && bFresh.faaSig.length > 0 && bFresh.faaSig.length <= 200);
  assert.equal(bFresh.wxState, 'severe');

  // Partial weather coverage rejected even when another airport sets warning/hazard label
  const bPartialHazard = HTR.extractTripBaseline({
    riskBand: '10–15%',
    plan,
    dashboardWeather: {
      state: 'done',
      label: 'Weather hazard in forecast',
      detail: 'Retrieved Dec 23, 2:59 PM UTC. 1 airport(s) have incomplete coverage. Not a flight delay forecast.',
      checkedAt: new Date(now).toISOString(),
      partial: true,
    },
  }, now);
  assert.equal(bPartialHazard.wxCheckedAt, null);
  assert.equal(bPartialHazard.wxState, null);

  // Exact boundary expiry: FAA 300001ms expired, NWS 1800001ms expired
  const bExpired = HTR.extractTripBaseline({
    riskBand: '10–15%',
    plan,
    faaSnapshot: { status: 'available', checkedAt: new Date(now - 300001).toISOString(), events: [] },
    dashboardWeather: { state: 'done', label: 'No named hazards in available forecast', checkedAt: new Date(now - 1800001).toISOString() },
  }, now);
  assert.equal(bExpired.faaCheckedAt, null);
  assert.equal(bExpired.faaAffected, null);
  assert.equal(bExpired.faaCount, null);
  assert.equal(bExpired.faaSig, null);
  assert.equal(bExpired.wxCheckedAt, null);
  assert.equal(bExpired.wxState, null);

  // mergeBaseline preserves previous FAA baseline (including faaSig) when current FAA is null
  const merged = HTR.mergeBaseline(
    { riskBand: '10–15%', faaCheckedAt: '2026-12-23T12:00:00Z', faaAffected: 'ORD', faaCount: 1, faaSig: 'ORD:departureDelay:Departure delay:30:::::', wxCheckedAt: '2026-12-23T12:00:00Z', wxState: 'severe' },
    { riskBand: '10–15%', faaCheckedAt: null, faaAffected: null, faaCount: null, faaSig: null, wxCheckedAt: null, wxState: null }
  );
  assert.equal(merged.faaCheckedAt, '2026-12-23T12:00:00Z');
  assert.equal(merged.faaAffected, 'ORD');
  assert.equal(merged.faaSig, 'ORD:departureDelay:Departure delay:30:::::');
  assert.equal(merged.wxState, 'severe');
});

test('compareTripDelta handles FAA event-level changes, partial NWS, and unchecked/expired sources', () => {
  const t0 = Date.parse('2026-12-23T12:00:00Z');
  const iso0 = new Date(t0).toISOString();
  const plan = { from: 'ORD', to: 'LGA', via: null, layover: 60, depart: -2 * 1440 + 17 * 60, deadline: -1 * 1440 + 12 * 60 };
  const baseSaved = {
    id: 'xm|there|ORD|LGA|nonstop|60|-2.17|-1.12|2026',
    savedAt: iso0,
    lastCheckedAt: iso0,
    baseline: { riskBand: '10–15%', faaCheckedAt: iso0, faaAffected: '', faaCount: 0, faaSig: '', wxCheckedAt: iso0, wxState: 'clear' },
  };

  // < 30m quiet
  assert.equal(HTR.compareTripDelta(baseSaved, { plan }, t0 + 20 * 60e3, CizDelta), null);
  // > 7d beyond
  const beyond = HTR.compareTripDelta(baseSaved, { plan }, t0 + 8 * 864e5, CizDelta);
  assert.equal(beyond.status, 'beyond');
  assert.match(beyond.text, /more than 7 days ago/);

  const t1 = t0 + 2 * 3600e3;
  // Prompt before refresh when neither FAA nor NWS is checked
  const prompt = HTR.compareTripDelta(baseSaved, { plan }, t1, CizDelta);
  assert.equal(prompt.status, 'prompt');
  assert.match(prompt.text, /Select Refresh airport reports/);

  // Codex P2 #2: When NWS auto-loads unchanged but FAA is unchecked or expired, prompt for FAA refresh instead of unqualified "No change"
  const nwsOnlyUncheckedFaa = HTR.compareTripDelta(baseSaved, {
    plan,
    dashboardWeather: { state: 'done', label: 'No named hazards in available forecast', checkedAt: new Date(t1).toISOString(), partial: false },
  }, t1, CizDelta);
  assert.equal(nwsOnlyUncheckedFaa.status, 'prompt');
  assert.match(nwsOnlyUncheckedFaa.text, /7-day NWS forecast is unchanged; FAA notices are not yet checked/);

  const nwsOnlyExpiredFaa = HTR.compareTripDelta(baseSaved, {
    plan,
    faaSnapshot: { status: 'available', checkedAt: new Date(t1 - 360000).toISOString(), events: [] },
    dashboardWeather: { state: 'done', label: 'No named hazards in available forecast', checkedAt: new Date(t1).toISOString(), partial: false },
  }, t1, CizDelta);
  assert.equal(nwsOnlyExpiredFaa.status, 'prompt');
  assert.match(nwsOnlyExpiredFaa.text, /FAA report is out of date/);

  // Codex P2 #3: Partial NWS coverage with hazard at one airport and missing coverage at warned airport fails closed as unverified
  const savedWarn = {
    ...baseSaved,
    baseline: {
      riskBand: '10–15%',
      faaCheckedAt: iso0,
      faaAffected: 'ORD',
      faaCount: 1,
      faaSig: 'ORD:departureDelay:Departure delay:30:::::',
      wxCheckedAt: iso0,
      wxState: 'severe',
    },
  };
  const partialMask = HTR.compareTripDelta(savedWarn, {
    plan,
    faaSnapshot: { status: 'available', checkedAt: new Date(t1).toISOString(), events: [{ airport: 'ORD', type: 'departureDelay', label: 'Departure delay', averageMinutes: 30 }] },
    dashboardWeather: {
      state: 'done',
      label: 'Weather hazard in forecast',
      detail: 'Retrieved Dec 23, 2:00 PM UTC. 1 airport(s) have incomplete coverage. Not a flight delay forecast.',
      checkedAt: new Date(t1).toISOString(),
      partial: true,
    },
  }, t1, CizDelta);
  assert.equal(partialMask.status, 'unverified');
  assert.doesNotMatch(partialMask.text, /shifted from warning to forecast hazard/);
  assert.match(partialMask.text, /NWS coverage is incomplete/);

  // Codex P2 #4: Same airport ORD adds a Ground Stop on top of existing Departure delay -> detected as changed!
  const sameAirportNewNotice = HTR.compareTripDelta(savedWarn, {
    plan,
    faaSnapshot: {
      status: 'available',
      checkedAt: new Date(t1).toISOString(),
      events: [
        { airport: 'ORD', type: 'departureDelay', label: 'Departure delay', averageMinutes: 30 },
        { airport: 'ORD', type: 'groundStop', label: 'Ground stop' },
      ],
    },
    dashboardWeather: { state: 'done', label: 'Significant weather warning', checkedAt: new Date(t1).toISOString(), partial: false },
  }, t1, CizDelta);
  assert.equal(sameAirportNewNotice.status, 'changed');
  assert.match(sameAirportNewNotice.text, /FAA notices updated at ORD \(1 to 2 active\)/);

  // Same airport ORD changes delay duration from 30m to 75m -> detected as changed!
  const sameAirportLongerDelay = HTR.compareTripDelta(savedWarn, {
    plan,
    faaSnapshot: {
      status: 'available',
      checkedAt: new Date(t1).toISOString(),
      events: [{ airport: 'ORD', type: 'departureDelay', label: 'Departure delay', averageMinutes: 75 }],
    },
    dashboardWeather: { state: 'done', label: 'Significant weather warning', checkedAt: new Date(t1).toISOString(), partial: false },
  }, t1, CizDelta);
  assert.equal(sameAirportLongerDelay.status, 'changed');
  assert.match(sameAirportLongerDelay.text, /FAA notices updated at ORD/);

  // FAA airport changed & NWS shifted from warning to hazard
  const shifted = HTR.compareTripDelta(savedWarn, {
    plan,
    faaSnapshot: { status: 'available', checkedAt: new Date(t1).toISOString(), events: [{ airport: 'LGA', type: 'groundStop', label: 'Ground stop' }] },
    dashboardWeather: { state: 'done', label: 'Weather hazard in forecast', checkedAt: new Date(t1).toISOString(), partial: false },
  }, t1, CizDelta);
  assert.equal(shifted.status, 'changed');
  assert.match(shifted.text, /FAA notice airports changed from ORD to LGA/);
  assert.match(shifted.text, /shifted from warning to forecast hazard/);

  // Both FAA and complete NWS verified unchanged -> status: 'none'
  const same = HTR.compareTripDelta(baseSaved, {
    plan,
    faaSnapshot: { status: 'available', checkedAt: new Date(t1).toISOString(), events: [] },
    dashboardWeather: { state: 'done', label: 'No named hazards in available forecast', checkedAt: new Date(t1).toISOString(), partial: false },
  }, t1, CizDelta);
  assert.equal(same.status, 'none');
  assert.match(same.text, /No change in checked route conditions/);
});

test('browser runtime only advances lastCheckedAt after fresh evidence and merges cached weather independently', () => {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const baseNow = Date.now();
  const savedIso = new Date(baseNow - 2 * 3600e3).toISOString();
  const id = 'xm|there|ORD|LGA|nonstop|60|-2.17|-1.12|2026';
  localStorage.setItem(HTR.STORAGE_KEY, JSON.stringify([{
    id,
    savedAt: savedIso,
    lastCheckedAt: savedIso,
    baseline: { riskBand: '10–15%', faaCheckedAt: savedIso, faaAffected: '', faaCount: 0, faaSig: '', wxCheckedAt: null, wxState: null },
  }]));

  const makeEl = (tag, elId) => ({
    tagName: tag,
    id: elId || '',
    className: '',
    textContent: '',
    hidden: false,
    disabled: false,
    attrs: {},
    children: [],
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {},
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    contains() { return false; },
    querySelector() { return null; },
  });
  const els = {
    'departure-dashboard': makeEl('section', 'departure-dashboard'),
    mySavedTrips: makeEl('div', 'mySavedTrips'),
    'dashboard-save': makeEl('button', 'dashboard-save'),
  };
  let currentState = {
    mode: 'fly',
    ready: true,
    example: false,
    holiday: 'christmas',
    dir: 'there',
    year: 2026,
    plan: { from: 'ORD', to: 'LGA', via: null, layover: 60, depart: -2 * 1440 + 17 * 60, deadline: -1 * 1440 + 12 * 60 },
    result: { p: 0.12 },
    riskBand: '10–15%',
    faaPending: false,
    faaSnapshot: null,
    dashboardWeather: { state: 'early', label: 'Forecast opens Dec 16', checkedAt: null, partial: false },
  };
  const listeners = {};
  const win = {
    localStorage,
    location: { search: '?h=xm&m=fly' },
    HolidayTravelReturnBridge: {
      getState: () => currentState,
      applySavedPlan() {},
    },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  win.document = {
    activeElement: null,
    getElementById: (k) => els[k] || null,
    createElement: (tag) => makeEl(tag),
  };
  win.window = win;
  win.self = win;
  const ctx = vm.createContext({
    self: win,
    window: win,
    document: win.document,
    location: win.location,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    JSON,
  });
  vm.runInContext(read('public/assets/ciz-memory.js'), ctx);
  vm.runInContext(read('public/assets/ciz-delta.js'), ctx);
  vm.runInContext(read('public/assets/holiday-travel-return.js'), ctx);

  // Without fresh FAA or NWS evidence, lastCheckedAt MUST stay at savedIso
  const afterOpen = JSON.parse(localStorage.getItem(HTR.STORAGE_KEY));
  assert.equal(afterOpen[0].lastCheckedAt, savedIso);

  // Once fresh FAA snapshot arrives (30s ago), lastCheckedAt advances to freshFaaIso
  const freshFaaIso = new Date(baseNow - 30e3).toISOString();
  currentState = {
    ...currentState,
    faaSnapshot: { status: 'available', checkedAt: freshFaaIso, events: [] },
  };
  listeners['holiday-travel:state']();
  const afterFaa = JSON.parse(localStorage.getItem(HTR.STORAGE_KEY));
  assert.equal(afterFaa[0].lastCheckedAt, freshFaaIso);
  assert.equal(afterFaa[0].baseline.wxState, null);

  // Subsequent NWS completion using valid cached observation (2m ago, older than freshFaaIso) still merges wxState
  const cachedWxIso = new Date(baseNow - 120e3).toISOString();
  currentState = {
    ...currentState,
    dashboardWeather: { state: 'done', label: 'Significant weather warning', checkedAt: cachedWxIso, partial: false },
  };
  listeners['holiday-travel:state']();
  const afterCachedWx = JSON.parse(localStorage.getItem(HTR.STORAGE_KEY));
  assert.equal(afterCachedWx[0].lastCheckedAt, freshFaaIso);
  assert.equal(afterCachedWx[0].baseline.wxCheckedAt, cachedWxIso);
  assert.equal(afterCachedWx[0].baseline.wxState, 'severe');
});

test('holiday-travel HTML, FAQPage, return module, vercel headers and inbound links hold invariants', () => {
  const html = read('public/holiday-travel/index.html');
  const retSrc = read('public/assets/holiday-travel-return.js');
  const vercel = JSON.parse(read('vercel.json'));

  // Zero em dashes
  assert.doesNotMatch(html, /—/);
  assert.doesNotMatch(retSrc, /—/);

  // Return JS syntax, <= 6 KB gzip wire budget, <= 12 KB raw source & forbidden APIs
  assert.doesNotThrow(() => new Function(retSrc));
  assert.ok(zlib.gzipSync(retSrc).length <= 6144, `return module gzip ${zlib.gzipSync(retSrc).length}B exceeds 6KB`);
  assert.ok(Buffer.byteLength(retSrc, 'utf8') <= 12288, `return module ${Buffer.byteLength(retSrc, 'utf8')}B exceeds 12KB`);
  assert.doesNotMatch(retSrc, /\b(Notification|serviceWorker|PushManager|document\.cookie)\b/);

  // Single attribute-less inline <script> preserved
  assert.equal((html.match(/<script>/g) || []).length, 1);

  // Required mounts, deferred scripts and tracked handoffs
  for (const needle of [
    'id="mySavedTrips"',
    'id="dashboard-save"',
    'id="holiday-travel-faq"',
    'id="related-holiday-tools"',
    '/assets/ciz-memory.js?v=20261206-ht1',
    '/assets/ciz-delta.js?v=20261206-ht1',
    '/assets/holiday-travel-return.js?v=20261206-ht1',
    'HolidayTravelReturnBridge',
    'data-placement="holiday-dashboard"',
    'data-placement="holiday-faa"',
    'data-placement="holiday-first-flight"',
    'data-placement="holiday-live"',
    'data-placement="holiday-related"',
  ]) {
    assert.ok(html.includes(needle), 'missing: ' + needle);
  }

  // JSON-LD graph + FAQPage parity + self-contained word count
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch);
  const graph = JSON.parse(ldMatch[1])['@graph'];
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/#person'));
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/holiday-travel/#app' && n.dateModified === '2026-12-07'));
  assert.ok(graph.some((n) => n['@id'] === 'https://chrisizworski.com/holiday-travel/#breadcrumbs'));
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage' && n['@id'] === 'https://chrisizworski.com/holiday-travel/#faq');
  assert.ok(faqNode);
  assert.equal(faqNode.mainEntity.length, 5);

  const faqSection = html.match(/<section[^>]*id="holiday-travel-faq"[\s\S]*?<\/section>/)?.[0];
  assert.ok(faqSection);
  const details = [...faqSection.matchAll(/<details><summary>([^<]+)<\/summary><p>([^<]+)<\/p><\/details>/g)];
  assert.equal(details.length, 5);

  const depPatterns = [
    /\bthe (?:table|map|chart|list|tool|forecast|reading|outlook|panel|section|banner) above\b/i,
    /\b(?:above|below) (?:on this page|tell|tells|show|shows)\b/i,
    /\bnear the top of this page\b/i,
    /\bat the top of this page\b/i,
    /\bsee (?:the )?(?:table|list|section) below\b/i,
    /\bas (?:shown|described) above\b/i,
  ];

  details.forEach(([, q, a], i) => {
    assert.equal(faqNode.mainEntity[i].name, q);
    assert.equal(faqNode.mainEntity[i].acceptedAnswer.text, a);
    const words = a.trim().split(/\s+/).length;
    assert.ok(words >= 142 && words <= 160, `FAQ ${i + 1} word count ${words} outside 142-160`);
    for (const re of depPatterns) assert.doesNotMatch(a, re);
    assert.doesNotMatch(a, /[\u2013\u2014]/);
  });

  // vercel.json no-store header for holiday-travel-return.js
  assert.ok(
    vercel.headers.some(
      (h) =>
        h.source === '/assets/holiday-travel-return.js' &&
        h.headers.some((x) => x.key === 'Cache-Control' && /no-store/.test(x.value))
    )
  );

  // Inbound links on 4 high-authority hub/guide pages without touching SERP-protected surfaces
  assert.match(read('public/flight-tracker/index.html'), /href="\/holiday-travel\/"[^>]*data-track-tool="holiday-travel"/);
  assert.match(read('public/niagara-border-crossing/index.html'), /href="\/holiday-travel\/"[^>]*data-track-tool="holiday-travel"/);
  assert.match(read('public/michigan-white-christmas-escapes/index.html'), /href="\/holiday-travel\/"[^>]*data-track-tool="holiday-travel"/);
  assert.match(read('public/guides/index.html'), /href="\/holiday-travel\/"[^>]*data-track-tool="holiday-travel"/);
});
