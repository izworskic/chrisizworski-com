/*
 * Dated facts engine.
 *
 * One place for figures that change on a known date or need a periodic
 * re-check (toll rates, fines, transponder coverage). Each fact in
 * data/dated-facts/facts.json has a schedule of { from, value } entries,
 * an official source, a time zone and a last-verified date. This engine
 * picks the entry in force on a given day, formats it, and (in the
 * browser) refreshes every element marked with data-fact so a visitor
 * sees the figure in force today even before the next deploy re-bakes
 * the page. scripts/dated-facts.mjs uses the same functions at build.
 */
((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DatedFacts = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const STATE_NAMES = {
    AL: 'Alabama', CA: 'California', CO: 'Colorado', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
    IL: 'Illinois', IN: 'Indiana', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', MA: 'Massachusetts',
    MD: 'Maryland', ME: 'Maine', MI: 'Michigan', MN: 'Minnesota', NC: 'North Carolina', NH: 'New Hampshire',
    NJ: 'New Jersey', NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', PA: 'Pennsylvania', RI: 'Rhode Island',
    SC: 'South Carolina', TX: 'Texas', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia',
  };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /** YYYY-MM-DD for "now" (or a Date) in an IANA time zone. */
  function isoDay(date, timeZone) {
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const d = date instanceof Date ? date : new Date();
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(d);
      const get = (t) => parts.find((p) => p.type === t).value;
      return `${get('year')}-${get('month')}-${get('day')}`;
    } catch {
      return d.toISOString().slice(0, 10);
    }
  }

  function humanDate(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    if (!y || !m || !d) return String(iso);
    return `${MONTHS[m - 1]} ${d}, ${y}`;
  }

  function sortedSchedule(fact) {
    return (fact && Array.isArray(fact.schedule) ? fact.schedule : [])
      .slice()
      .sort((a, b) => String(a.from).localeCompare(String(b.from)));
  }

  function pick(value, key) {
    if (!key || key === 'value') return value;
    return String(key).split('.').reduce((v, k) => (v == null ? undefined : v[k]), value);
  }

  function formatValue(value, format) {
    if (value === null || value === undefined) return '';
    switch (format) {
      case 'usd': {
        const n = Number(value);
        return Number.isFinite(n) ? `$${n.toFixed(2)}` : String(value);
      }
      case 'usd0': {
        const n = Number(value);
        return Number.isFinite(n) ? `$${Number.isInteger(n) ? n : n.toFixed(2)}` : String(value);
      }
      case 'states': {
        const names = (Array.isArray(value) ? value : []).map((c) => STATE_NAMES[c] || c);
        if (names.length < 2) return names.join('');
        return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
      }
      case 'codes':
        return (Array.isArray(value) ? value : []).join(', ');
      default:
        return String(value);
    }
  }

  function create(data) {
    const facts = (data && data.facts) || {};

    function fact(id) {
      const f = facts[id];
      if (!f) throw new Error(`Unknown dated fact: ${id}`);
      return f;
    }

    function dayFor(id, date) {
      return isoDay(date, fact(id).timeZone);
    }

    /** Schedule entry in force on `date` (string YYYY-MM-DD, Date, or now). */
    function entryOn(id, date) {
      const day = dayFor(id, date);
      let current = null;
      for (const entry of sortedSchedule(fact(id))) {
        if (entry.from <= day) current = entry;
      }
      return current;
    }

    function valueOn(id, key, date) {
      const entry = entryOn(id, date);
      return entry ? pick(entry.value, key) : undefined;
    }

    function nextChange(id, date) {
      const day = dayFor(id, date);
      return sortedSchedule(fact(id)).find((e) => e.from > day) || null;
    }

    /** Text for a marker: key "year" is the effective year of the entry in force. */
    function render(id, key, format, date) {
      const entry = entryOn(id, date);
      if (!entry) return '';
      if (key === 'year') return entry.from.slice(0, 4);
      if (key === 'from') return humanDate(entry.from);
      return formatValue(pick(entry.value, key), format);
    }

    function meta(id, date) {
      const f = fact(id);
      const entry = entryOn(id, date);
      const next = nextChange(id, date);
      return {
        id,
        label: f.label,
        source: f.source,
        lastVerified: f.lastVerified,
        effectiveFrom: entry ? entry.from : null,
        nextChangeFrom: next ? next.from : null,
      };
    }

    /** Plain-language "as of" line for a fact. */
    function asOfText(id, date) {
      const m = meta(id, date);
      const parts = [];
      if (m.effectiveFrom && fact(id).showEffective !== false) parts.push(`In effect since ${humanDate(m.effectiveFrom)}`);
      if (m.nextChangeFrom) parts.push(`next scheduled change ${humanDate(m.nextChangeFrom)}`);
      if (m.lastVerified) parts.push(`checked against the official source ${humanDate(m.lastVerified)}`);
      const text = parts.join('; ');
      return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : '';
    }

    /** Fill [data-fact] and [data-fact-asof] elements under `scope` (browser only). */
    function hydrate(scope, date) {
      if (!scope || typeof scope.querySelectorAll !== 'function') return 0;
      let n = 0;
      scope.querySelectorAll('[data-fact]').forEach((el) => {
        const id = el.getAttribute('data-fact');
        if (!facts[id]) return;
        const text = render(id, el.getAttribute('data-fact-key'), el.getAttribute('data-fact-format'), date);
        if (text && el.textContent !== text) el.textContent = text;
        n += 1;
      });
      scope.querySelectorAll('[data-fact-asof]').forEach((el) => {
        const id = el.getAttribute('data-fact-asof');
        if (!facts[id]) return;
        const m = meta(id, date);
        el.textContent = `${asOfText(id, date)} Source: `;
        const a = el.ownerDocument.createElement('a');
        a.href = m.source.url;
        a.rel = 'noopener';
        a.textContent = m.source.name;
        el.append(a);
        n += 1;
      });
      return n;
    }

    return {
      facts, entryOn, valueOn, nextChange, render, meta, asOfText, hydrate, dayFor,
    };
  }

  const api = { create, isoDay, humanDate, formatValue, STATE_NAMES };

  // Browser: bind to the generated data file and refresh marked elements.
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && window.DatedFactsData) {
    const store = create(window.DatedFactsData);
    api.store = store;
    const run = () => store.hydrate(document);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
    else run();
  }

  return api;
});
