'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const E = require('../public/assets/epic-ikon-2026-27.js');
const V = require('../public/assets/epic-ikon-v3.js');
const EIR = require('../public/assets/epic-ikon-return.js');

test('sanitizePlan and makeIdNormalizer enforce strict brand, calendar, season, and non-UNKNOWN rules', () => {
  const norm = EIR.makeIdNormalizer(E);
  assert.equal(norm('epicLocal|vail|2026-12-31|'), 'epicLocal|vail|2026-12-31|');
  assert.equal(norm('epicLocal|vail|2026-12-25|2026-12-29'), 'epicLocal|vail|2026-12-25|2026-12-29');
  assert.equal(norm('epicLocal|snowmass|2027-01-12|'), ''); // brand mismatch
  assert.equal(norm('epicLocal|vail|2027-02-30|'), ''); // impossible calendar date
  assert.equal(norm('epicLocal|vail|2026-10-15|'), ''); // outside season
  assert.equal(norm('epicLocal|vail|2026-12-29|2026-12-25'), ''); // end before start
  assert.equal(norm('ikon|jackson-hole|2027-01-12|2027-01-14'), ''); // endDate only supported on vail

  const valid = EIR.sanitizePlan({
    pass: 'ikon',
    resort: 'jackson-hole',
    date: '2027-01-12',
    usedDays: '2',
    reservationMade: 'no',
    intent: 'terrain'
  }, E, V);
  assert.ok(valid);
  assert.equal(valid.pass, 'ikon');
  assert.equal(valid.resort, 'jackson-hole');
  assert.equal(valid.usedDays, '2');
  assert.equal(valid.reservationMade, 'no');
  assert.equal(valid.intent, 'terrain');
  assert.equal(EIR.evaluatePlan(valid, E, V).status, 'ACTION');

  // Incomplete Epic Day / Ikon Session (status === UNKNOWN) cannot be saved
  assert.equal(EIR.sanitizePlan({ pass: 'epicDay', resort: 'vail', date: '2027-01-12' }, E, V), null);
  assert.equal(EIR.sanitizePlan({ pass: 'ikonSession', resort: 'steamboat', date: '2027-01-12' }, E, V), null);
  assert.ok(EIR.sanitizePlan({ pass: 'epicDay', resort: 'vail', date: '2027-01-12', epicDayTotal: '4', epicPeak: 'no', usedDays: '1' }, E, V));
  assert.equal(EIR.sanitizePlan({ pass: 'epicLocal', resort: 'vail', date: '2027-01-12', usedDays: '400' }, E, V), null);
});

test('Vail range evaluation, record round-trip, URL precedence, and deep links stay deterministic', () => {
  const vailSpan = EIR.sanitizePlan({
    pass: 'epicLocal',
    resort: 'vail',
    date: '2026-12-25',
    endDate: '2026-12-28',
    usedDays: '0'
  }, E, V);
  assert.ok(vailSpan);
  const verdict = EIR.evaluatePlan(vailSpan, E, V);
  assert.equal(verdict.status, 'NO');
  assert.match(verdict.title, /3 of 4 days blocked/);

  const bl = EIR.planToBaseline(vailSpan, E, V);
  const restored = EIR.recordToPlan({ id: EIR.planIdentity(vailSpan), baseline: bl }, E, V);
  assert.ok(EIR.plansEqual(vailSpan, restored));
  assert.equal(
    EIR.planUrl(vailSpan),
    'https://chrisizworski.com/epic-ikon-pass/?pass=epicLocal&resort=vail&date=2026-12-25&used=0&last=2026-12-28'
  );
  assert.equal(EIR.planLabel(vailSpan, E), 'Vail · Dec 25–Dec 28 · Epic Local');

  assert.equal(EIR.hasExplicitUrlPlan(''), false);
  assert.equal(EIR.hasExplicitUrlPlan('?utm_source=winter&fbclid=123'), false);
  assert.equal(EIR.hasExplicitUrlPlan('?pass=ikonBase&resort=snowmass&date=2027-01-12'), true);
  assert.equal(EIR.hasExplicitUrlPlan('?last=2026-12-29'), true);
});

function createMiniDom({ search = '', throwingSet = false, initialRaw = null } = {}) {
  const storeMap = new Map();
  let setCalls = 0;
  if (initialRaw != null) storeMap.set(EIR.STORAGE_KEY, initialRaw);

  const localStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => {
      setCalls++;
      if (throwingSet) throw new Error('QuotaExceededError');
      storeMap.set(k, String(v));
    },
    removeItem: (k) => { storeMap.delete(k); }
  };

  function makeEl(tag, id = '') {
    const attrs = new Map();
    const listeners = {};
    const el = {
      tagName: String(tag).toUpperCase(),
      id,
      className: '',
      textContent: '',
      hidden: false,
      disabled: false,
      type: '',
      value: '',
      children: [],
      parentNode: null,
      setAttribute(k, v) {
        const sv = String(v);
        attrs.set(k, sv);
        if (k === 'id') el.id = sv;
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      click() { (listeners.click || []).forEach((fn) => fn({ target: el })); },
      focus() { document.activeElement = el; },
      append(...nodes) {
        for (const n of nodes) {
          if (n && typeof n === 'object') {
            n.parentNode = el;
            el.children.push(n);
            if (n.id) byId.set(n.id, n);
          }
        }
      },
      replaceChildren(...nodes) {
        el.children = [];
        el.append(...nodes);
      },
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      querySelectorAll(sel) {
        const m = sel.match(/^\[([a-z0-9-]+)\]$/i);
        const out = [];
        function walk(node) {
          for (const ch of node.children || []) {
            if (m && ch.getAttribute(m[1]) !== null) out.push(ch);
            walk(ch);
          }
        }
        walk(el);
        return out;
      }
    };
    if (id) attrs.set('id', id);
    return el;
  }

  const byId = new Map();
  for (const id of ['calculator', 'mySavedPassChecks', 'save-plan', 'save-plan-note', 'v3-end-date']) {
    const el = makeEl(id === 'save-plan' ? 'button' : id === 'v3-end-date' ? 'input' : 'section', id);
    if (id === 'mySavedPassChecks' || id === 'save-plan') el.hidden = true;
    byId.set(id, el);
  }

  const winListeners = {};
  const document = {
    activeElement: null,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => makeEl(tag)
  };

  let curState = {
    pass: 'epicLocal',
    resort: 'vail',
    date: '2026-12-31',
    usedDays: '',
    reservationMade: 'unknown',
    epicDayTotal: '',
    epicPeak: '',
    sessionTotal: '',
    intent: 'first'
  };
  const applied = [];

  const window = {
    URL,
    URLSearchParams,
    document,
    localStorage,
    location: { search, pathname: '/epic-ikon-pass/', origin: 'https://chrisizworski.com' },
    addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
    removeEventListener() {},
    dispatchEvent(ev) { (winListeners[ev.type] || []).forEach((fn) => fn(ev)); },
    CustomEvent: function CustomEvent(type) { this.type = type; },
    EpicIkonApp: {
      getInput: () => ({ ...curState }),
      applyPlan(p) {
        applied.push(p);
        curState = {
          pass: p.pass,
          resort: p.resort,
          date: p.date,
          usedDays: p.usedDays || '',
          reservationMade: p.reservationMade || 'unknown',
          epicDayTotal: p.epicDayTotal || '',
          epicPeak: p.epicPeak || '',
          sessionTotal: p.sessionTotal || '',
          intent: p.intent || 'first'
        };
        byId.get('v3-end-date').value = p.resort === 'vail' ? (p.endDate || '') : '';
        window.dispatchEvent(new window.CustomEvent('epicikon:rendered'));
        return true;
      }
    }
  };
  window.self = window;
  window.window = window;

  const ctx = vm.createContext(window);
  vm.runInContext(read('public/assets/ciz-memory.js'), ctx);
  vm.runInContext(read('public/assets/epic-ikon-2026-27.js'), ctx);
  vm.runInContext(read('public/assets/epic-ikon-v3.js'), ctx);
  vm.runInContext(read('public/assets/epic-ikon-return.js'), ctx);

  return {
    window,
    byId,
    storeMap,
    getSetCalls: () => setCalls,
    applied,
    setState(patch) {
      curState = { ...curState, ...patch };
      if ('endDate' in patch) byId.get('v3-end-date').value = patch.endDate;
      window.dispatchEvent(new window.CustomEvent('epicikon:rendered'));
    }
  };
}

test('browser lifecycle: zero writes before opt-in, save/update/cap-at-5/switch/forget/clear, URL override, and fail-closed storage', () => {
  const dom = createMiniDom();
  const btn = dom.byId.get('save-plan');
  const host = dom.byId.get('mySavedPassChecks');
  const note = dom.byId.get('save-plan-note');

  // Zero writes on boot before user opt-in
  assert.equal(dom.getSetCalls(), 0);
  assert.equal(host.hidden, true);
  assert.equal(btn.hidden, false);
  assert.equal(btn.textContent, 'Save check on device');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');

  // Save check #1
  btn.click();
  assert.equal(dom.getSetCalls(), 1);
  assert.equal(host.hidden, false);
  assert.equal(btn.textContent, 'Saved on this device');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');

  // Changing usedDays on same pass+resort+date switches button to Update saved check
  dom.setState({ date: '2027-01-04', usedDays: '' });
  btn.click(); // save Jan 4 (CHECK)
  assert.equal(btn.textContent, 'Saved on this device');
  dom.setState({ usedDays: '3' }); // now YES
  assert.equal(btn.textContent, 'Update saved check');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  btn.click(); // updates Jan 4 in place without duplicating pill
  assert.equal(btn.textContent, 'Saved on this device');
  assert.equal(host.querySelectorAll('[data-open-plan]').length, 2);

  // Cap at 5 saved checks
  for (const d of ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']) {
    dom.setState({ date: d, usedDays: '2' });
    btn.click();
  }
  const pills = host.querySelectorAll('[data-open-plan]');
  assert.equal(pills.length, 5);

  // Switch via saved pill click
  pills[2].click();
  assert.equal(dom.window.EpicIkonApp.getInput().date, '2027-01-06');

  // Auto-restore on bare /epic-ikon-pass/ vs URL query override
  const savedJson = dom.storeMap.get(EIR.STORAGE_KEY);
  const restoredDom = createMiniDom({ initialRaw: savedJson, search: '' });
  assert.equal(restoredDom.applied.length, 1);
  assert.equal(restoredDom.window.EpicIkonApp.getInput().date, '2027-01-08');

  const urlDom = createMiniDom({ initialRaw: savedJson, search: '?pass=ikonBase&resort=snowmass&date=2027-01-12' });
  assert.equal(urlDom.applied.length, 0);

  // Policy RELEASE update note when verdict flips
  const stalePolicyJson = JSON.stringify([{
    id: 'epicLocal|vail|2026-12-31|',
    savedAt: '2026-10-01T12:00:00.000Z',
    lastCheckedAt: '2026-10-01T12:00:00.000Z',
    baseline: { usedDays: '0', reservationMade: 'unknown', release: '2026-09-01', status: 'YES' }
  }]);
  const revDom = createMiniDom({ initialRaw: stalePolicyJson, search: '' });
  const collectText = (node) => [node.textContent || '', ...(node.children || []).map(collectText)].join(' ');
  assert.match(collectText(revDom.byId.get('mySavedPassChecks')), /Published rules updated/);

  // Clear all removes storage key
  dom.byId.get('clearSavedPassChecks').click();
  assert.equal(dom.byId.get('mySavedPassChecks').hidden, true);
  assert.equal(dom.storeMap.has(EIR.STORAGE_KEY), false);

  // Fail-closed when browser storage throws on write: failed save never leaks into subsequent renders
  const blockedDom = createMiniDom({ throwingSet: true });
  blockedDom.byId.get('save-plan').click();
  assert.match(blockedDom.byId.get('save-plan-note').textContent, /Browser storage is unavailable/);
  assert.equal(blockedDom.byId.get('mySavedPassChecks').hidden, true);
  blockedDom.setState({ date: '2027-01-09', usedDays: '1' });
  assert.equal(blockedDom.byId.get('mySavedPassChecks').hidden, true);
  assert.equal(blockedDom.byId.get('mySavedPassChecks').querySelectorAll('[data-open-plan]').length, 0);
  blockedDom.setState({ date: '2026-12-31', usedDays: '' });
  assert.equal(blockedDom.byId.get('save-plan').textContent, 'Save check on device');
  assert.equal(blockedDom.byId.get('save-plan').getAttribute('aria-pressed'), 'false');
});

test('HTML, self-contained 134-167w FAQs, outbound handoffs, vercel no-store header, return contract, and 5 inbound hubs hold invariants', () => {
  const html = read('public/epic-ikon-pass/index.html');
  assert.match(html, /\/_vercel\/insights\/script\.js/);
  assert.match(html, /\/assets\/ciz-memory\.js\?v=20261207-ei1/);
  assert.match(html, /\/assets\/epic-ikon-return\.js\?v=20261207-ei1/);
  assert.match(html, /id="mySavedPassChecks"/);
  assert.match(html, /id="save-plan"/);
  assert.match(html, /id="related-ski-tools"/);

  // Outbound handoffs use data-track-tool, preserving data-ski-intent === 4
  assert.equal((html.match(/data-ski-intent=/g) || []).length, 4);
  for (const target of ['/utah-ski-access/', '/michigan-ski-hills/', '/holiday-travel/', '/flight-tracker/']) {
    assert.ok(html.includes('href="' + target + '"'), 'missing outbound handoff: ' + target);
  }

  // FAQPage parity + 134-167 word self-contained answers
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = ld['@graph'].find((n) => n['@type'] === 'FAQPage');
  assert.ok(faq);
  assert.equal(faq.mainEntity.length, 6);
  const badRef = /\b(?:above|below|this page|this tool|click here)\b/i;
  for (const row of faq.mainEntity) {
    const text = row.acceptedAnswer.text.trim();
    const words = text.split(/\s+/).length;
    assert.ok(words >= 134 && words <= 167, `${row.name} word count ${words} outside 134..167`);
    assert.doesNotMatch(text, badRef, `${row.name} has page-dependent phrasing`);
    assert.ok(html.includes('<summary>' + row.name + '</summary>'));
    assert.ok(html.includes('<p>' + text + '</p>'));
  }

  // vercel.json no-store header on /assets/epic-ikon-return.js
  const vercel = JSON.parse(read('vercel.json'));
  assert.ok(
    vercel.headers.some(
      (h) => h.source === '/assets/epic-ikon-return.js' &&
        h.headers.some((x) => x.key === 'Cache-Control' && x.value.includes('no-store'))
    )
  );

  // Return contract doc exists
  assert.ok(fs.existsSync(path.join(root, 'docs/return-contracts/epic-ikon-pass.md')));

  // 5 new inbound hub links + pre-existing utah-ski-access & synced-national-tools
  for (const hub of [
    'public/holiday-travel/index.html',
    'public/flight-tracker/index.html',
    'public/michigan-white-christmas-escapes/index.html',
    'public/guides/index.html',
    'public/michigan-late-fall-adventures/index.html'
  ]) {
    assert.match(read(hub), /href="\/epic-ikon-pass\/"[^>]*data-track-tool="epic-ikon-pass"/, `missing inbound link in ${hub}`);
  }
});
