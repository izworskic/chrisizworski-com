/*
 * Homepage front: live strip, shelf controls and season rules.
 * Live cards appear only while their own data shows something happening. There is no
 * calendar fallback: if a feed fails, is stale, or shows nothing new, its card stays hidden.
 * Every endpoint used here is cached at Vercel's edge (s-maxage), so most visits run no function.
 */
(function () {
  'use strict';

  var TZ = 'America/Detroit';
  var STALE_MS = 6 * 3600 * 1000;

  function partsInDetroit(date) {
    var out = {};
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(date).forEach(function (p) { out[p.type] = p.value; });
    return { y: +out.year, m: +out.month, d: +out.day };
  }

  function timeLabel(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return '';
    return 'as of ' + new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(t));
  }

  function fresh(iso, now) {
    var t = Date.parse(iso);
    return isFinite(t) && now - t <= STALE_MS;
  }

  function cToF(c) { return Math.round(c * 9 / 5 + 32); }

  // isFinite(null) is true in JavaScript, so a missing reading would read as zero. Require a real number.
  function num(x) { return typeof x === 'number' && isFinite(x); }

  // /api/mackinac verification contract, the same rule as /mackinac-bridge-live/: verified, checked no
  // more than 60 s ahead, and now <= min(fresh_until, checked + 6 min). Returns {checked, until} or null.
  function bridgeCheck(o, now) {
    var v = o && o.verification;
    if (!o || o.available !== true || !v || v.state !== 'verified') return null;
    var checked = Date.parse(v.checked_at);
    if (!isFinite(checked) || checked > now + 60000) return null;
    var until = checked + 6 * 60000, stated = Date.parse(v.fresh_until);
    if (isFinite(stated)) until = Math.min(until, stated);
    return now <= until ? { checked: checked, until: until } : null;
  }

  var RULES = {
    aurora: function (d, now) {
      if (!d || !d.ovation || !Array.isArray(d.ovation.regions) || !fresh(d.fetched_at, now)) return null;
      var hits = d.ovation.regions.filter(function (r) { return r.level === 'active' || r.level === 'possible'; });
      if (!hits.length) return null;
      var active = hits.some(function (r) { return r.level === 'active'; });
      return {
        score: active ? 100 : 80,
        title: 'Northern lights',
        value: active ? 'Active now' : 'Possible tonight',
        detail: hits.length + ' of ' + d.ovation.regions.length + ' Michigan regions, led by ' + hits[0].label,
        tone: active ? 'good' : 'caution',
        at: d.fetched_at
      };
    },
    soo: function (d, now) {
      if (!d || !d.ok || !Array.isArray(d.vessels) || !fresh(d.checkedAt, now)) return null;
      var moving = d.vessels.filter(function (v) { return v.motion && v.motion.state === 'moving'; });
      if (!moving.length) return null;
      return {
        score: 50,
        title: 'Soo Locks traffic',
        value: moving.length + (moving.length === 1 ? ' ship moving' : ' ships moving'),
        detail: 'Near Sault Ste. Marie, including ' + moving[0].name,
        at: d.checkedAt
      };
    },
    // Only a verified Bridge Authority check inside its 6-minute window is shown (the same rule as
    // /mackinac-bridge-live/). An unconfirmed or reference-only report, and nearby wind, never stand in
    // for the bridge status: the card is left out instead.
    mackinac: function (d, now) {
      if (!d) return null;
      var o = d.official || {};
      var check = bridgeCheck(o, now);
      if (!check || !o.title) return null;
      var calm = o.level === 'open';
      return {
        score: calm ? 10 : 90,
        title: 'Mackinac Bridge',
        value: o.title,
        detail: 'Verified with the Mackinac Bridge Authority',
        tone: calm ? 'good' : 'alert',
        at: new Date(check.checked).toISOString(),
        until: check.until
      };
    },
    snow: function (d, now) {
      if (!d || !d.ok || !d.windows || !fresh(d.generatedAt, now)) return null;
      var w = d.windows['72h'];
      if (!w || !w.reportCount || !w.largest || !num(w.largest.inches)) return null;
      return {
        score: 70 + Math.min(20, w.largest.inches || 0),
        title: 'New snow, last 72 hours',
        value: w.largest.inches + ' in. at ' + w.largest.place,
        detail: w.reportCount + (w.reportCount === 1 ? ' NWS report' : ' NWS reports') + ' statewide',
        at: d.generatedAt
      };
    },
    water: function (d, now) {
      if (!d || !Array.isArray(d.stations)) return null;
      var live = d.stations.filter(function (s) {
        return s.observation_source === 'latest' && num(s.water_t) && fresh(s.obs_time, now);
      }).sort(function (a, b) { return Date.parse(b.obs_time) - Date.parse(a.obs_time); });
      if (!live.length) return null;
      var s = live[0];
      return {
        score: 30,
        title: 'Great Lakes water',
        value: cToF(s.water_t) + '°F, Lake ' + s.lake,
        detail: live.length + (live.length === 1 ? ' buoy reporting' : ' buoys reporting') + ' water temperature',
        at: s.obs_time
      };
    }
  };

  var FEEDS = [
    { key: 'aurora', url: '/api/aurora', href: '/northern-lights-michigan/', tool: 'northern-lights-michigan' },
    { key: 'soo', url: '/api/soo-ais', href: '/soo-locks/', tool: 'soo-locks' },
    { key: 'mackinac', url: '/api/mackinac', href: '/mackinac-bridge-live/', tool: 'mackinac-bridge-live' },
    { key: 'snow', url: '/api/michigan-snow-totals', href: '/michigan-snow-totals/', tool: 'michigan-snow-totals' },
    { key: 'water', url: '/api/buoys', href: '/great-lakes-buoys/', tool: 'great-lakes-buoys' }
  ];

  function getJson(url) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    return fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (j) { if (timer) clearTimeout(timer); return j; });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function buildCard(feed, c) {
    var a = el('a', 'hf-live__card');
    a.href = feed.href;
    a.setAttribute('data-live-card', feed.key);
    a.setAttribute('data-track-tool', feed.tool);
    a.setAttribute('data-placement', 'home-live');
    a.appendChild(el('span', 'hf-kind', 'Live'));
    a.appendChild(el('strong', null, c.title));
    var v = el('span', 'hf-live__value', c.value);
    a.appendChild(v);
    if (c.tone) {
      var st = el('span', 'hf-live__state', c.tone === 'good' ? 'Normal' : c.tone === 'caution' ? 'Worth a look' : 'Check before you go');
      st.setAttribute('data-tone', c.tone);
      a.appendChild(st);
    }
    a.appendChild(el('span', null, c.detail));
    var label = timeLabel(c.at);
    if (label) {
      var t = el('time', null, label);
      t.setAttribute('datetime', c.at);
      a.appendChild(t);
    }
    return a;
  }

  function initLiveStrip() {
    var track = document.querySelector('[data-live-track]');
    if (!track || typeof fetch !== 'function') return;
    var status = document.querySelector('[data-live-status]');
    var plainLinks = track.cloneNode(true);
    var plainStatus = status ? status.textContent : '';
    Promise.all(FEEDS.map(function (f) { return getJson(f.url); })).then(function (data) {
      var now = Date.now(); // after the fetch, so a window is never judged against an earlier time
      var cards = [];
      FEEDS.forEach(function (f, i) {
        var c = null;
        try { c = RULES[f.key](data[i], now); } catch (_e) { c = null; }
        if (c) cards.push({ feed: f, card: c });
      });
      if (!cards.length) return; // keep the plain links
      cards.sort(function (a, b) { return b.card.score - a.card.score; });
      cards = cards.slice(0, 6);
      var frag = document.createDocumentFragment();
      cards.forEach(function (x) { frag.appendChild(buildCard(x.feed, x.card)); });
      track.textContent = '';
      track.appendChild(frag);
      var setCount = function () {
        var n = track.querySelectorAll('[data-live-card]').length;
        if (status) status.textContent = n ? n + (n === 1 ? ' reading' : ' readings') + ' changing now' : plainStatus;
      };
      setCount();
      // A card with a validity window (the bridge status) leaves the strip when it ends; the plain links
      // come back if nothing else is left. Re-checked when the tab is shown again.
      var expiring = cards.filter(function (x) { return x.card.until; });
      if (!expiring.length) return;
      var expire = function () {
        var t = Date.now();
        expiring = expiring.filter(function (x) {
          if (t <= x.card.until) return true;
          var node = track.querySelector('[data-live-card="' + x.feed.key + '"]');
          if (node && node.parentNode) node.parentNode.removeChild(node);
          return false;
        });
        if (!track.querySelector('[data-live-card]')) {
          track.textContent = '';
          Array.prototype.slice.call(plainLinks.childNodes).forEach(function (n) { track.appendChild(n.cloneNode(true)); });
        }
        setCount();
        if (expiring.length) {
          setTimeout(expire, Math.max(0, Math.min.apply(null, expiring.map(function (x) { return x.card.until; })) - Date.now()) + 250);
        }
      };
      setTimeout(expire, Math.max(0, Math.min.apply(null, expiring.map(function (x) { return x.card.until; })) - Date.now()) + 250);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState !== 'hidden') expire(); });
      window.addEventListener('pageshow', expire);
    });
  }

  // ---------- Season rules for text and the winter decision block ----------

  function lastSaturdayOfApril(y) {
    var d = new Date(Date.UTC(y, 3, 30));
    while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() - 1);
    return d.getUTCDate();
  }

  function laborDay(y) {
    var d = new Date(Date.UTC(y, 8, 1));
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
    return d.getUTCDate();
  }

  function inWindow(windowText, md) {
    var r = windowText.split('..');
    var a = +r[0].replace('-', ''), b = +r[1].replace('-', '');
    return a <= b ? (md >= a && md <= b) : (md >= a || md <= b);
  }

  function initSeasonRules() {
    var p = partsInDetroit(new Date());
    var md = p.m * 100 + p.d;
    var trout = document.querySelectorAll('[data-rule="trout-opener"]');
    for (var i = 0; i < trout.length; i++) trout[i].textContent = ' (April ' + lastSaturdayOfApril(p.y) + ' this year)';
    var walk = document.querySelectorAll('[data-rule="labor-day"]');
    for (var j = 0; j < walk.length; j++) walk[j].textContent = ' (September ' + laborDay(p.y) + ' this year)';
    var blocks = document.querySelectorAll('[data-season-block]');
    for (var k = 0; k < blocks.length; k++) {
      blocks[k].hidden = !inWindow(blocks[k].getAttribute('data-season-block'), md);
    }
  }

  // ---------- Shelf controls (phones only; wide screens show a grid) ----------

  function initShelves() {
    var shelves = document.querySelectorAll('[data-shelf]');
    var narrow = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;
    for (var i = 0; i < shelves.length; i++) {
      (function (shelf) {
        var track = shelf.querySelector('[data-shelf-track]');
        var controls = shelf.querySelector('[data-shelf-controls]');
        if (!track || !controls) return;
        var prev = controls.querySelector('[data-shelf-prev]');
        var next = controls.querySelector('[data-shelf-next]');
        var count = controls.querySelector('[data-shelf-count]');
        function items() {
          return Array.prototype.filter.call(track.children, function (c) { return !c.hidden && c.tagName !== 'SCRIPT'; });
        }
        function step() {
          var first = items()[0];
          return first ? first.getBoundingClientRect().width + 16 : track.clientWidth;
        }
        function update() {
          var list = items();
          var idx = Math.round(track.scrollLeft / Math.max(1, step()));
          var max = track.scrollWidth - track.clientWidth - 2;
          if (count) count.textContent = Math.min(list.length, idx + 1) + ' of ' + list.length;
          if (prev) prev.disabled = track.scrollLeft <= 2;
          if (next) next.disabled = track.scrollLeft >= max;
        }
        function sync() {
          var show = narrow ? narrow.matches : false;
          controls.hidden = !show || items().length < 2;
          update();
        }
        if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
        if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
        track.addEventListener('scroll', function () { window.requestAnimationFrame(update); }, { passive: true });
        if (narrow && narrow.addEventListener) narrow.addEventListener('change', sync);
        sync();
      })(shelves[i]);
    }
  }

  function start() {
    initSeasonRules();
    initShelves();
    if ('requestIdleCallback' in window) window.requestIdleCallback(initLiveStrip, { timeout: 2000 });
    else setTimeout(initLiveStrip, 300);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { RULES: RULES, FEEDS: FEEDS, lastSaturdayOfApril: lastSaturdayOfApril, laborDay: laborDay, inWindow: inWindow };
    return;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
