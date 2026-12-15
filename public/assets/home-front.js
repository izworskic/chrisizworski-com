/*
 * Homepage front: live strip, shelf controls and season rules.
 * Live cards appear only while their own data shows something happening. There is no
 * calendar fallback: if a feed fails, is stale, or shows nothing new, its link stays available without a reading.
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
    return new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(t));
  }

  function fresh(iso, now) {
    var t = Date.parse(iso);
    return isFinite(t) && t <= now + 60000 && now - t <= STALE_MS;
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
      if (d.source_freshness && d.source_freshness.ovation_fresh === false) return null;
      var observed = d.ovation.observation_time || d.fetched_at;
      var until = Date.parse(observed) + 2 * 3600000;
      if (!fresh(observed, now) || until <= now) return null;
      var hits = d.ovation.regions.filter(function (r) { return r.level === 'active' || r.level === 'possible'; });
      if (!hits.length) return null;
      var active = hits.some(function (r) { return r.level === 'active'; });
      return {
        title: 'Northern lights',
        value: active ? 'Active signal' : 'Possible tonight',
        detail: hits.length + ' of ' + d.ovation.regions.length + ' regions · ' + (hits.find(function (r) { return r.level === 'active'; }) || hits[0]).label,
        tone: active ? 'good' : 'caution',
        at: observed, until: until
      };
    },
    soo: function (d, now) {
      if (!d || !d.ok || !Array.isArray(d.vessels) || !fresh(d.checkedAt, now)) return null;
      var age = 30 * 60000; // lib/soo-ais.js report lifetime
      var moving = d.vessels.filter(function (v) {
        if (!v || !v.motion || v.motion.state !== 'moving') return false;
        var seen = v.motion.asOf || v.seen || d.checkedAt;
        return fresh(seen, now) && now - Date.parse(seen) <= age;
      });
      if (!moving.length) return null;
      return {
        title: 'Soo Locks traffic',
        value: moving.length + (moving.length === 1 ? ' ship reported moving' : ' ships reported moving'),
        detail: 'AIS near Sault Ste. Marie' + (moving[0].name ? ' · ' + moving[0].name : ''),
        at: moving[0].motion.asOf || moving[0].seen || d.checkedAt,
        until: Math.min.apply(null, moving.map(function (v) {
          return Date.parse(v.motion.asOf || v.seen || d.checkedAt) + age;
        }))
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
      if (!w || !num(w.reportCount) || w.reportCount <= 0 || !w.largest || !w.largest.place || !num(w.largest.inches) || w.largest.inches < 0) return null;
      if (w.largest.reportedAt) {
        var reported = Date.parse(w.largest.reportedAt);
        if (!isFinite(reported) || reported > now + 60000 || now - reported > 72 * 3600000) return null;
      }
      return {
        title: 'Snow reports · 72 hours',
        value: w.largest.inches + ' in. at ' + w.largest.place,
        detail: 'Largest of ' + w.reportCount + (w.reportCount === 1 ? ' NWS report' : ' NWS reports') + ' statewide',
        at: d.generatedAt,
        until: w.largest.reportedAt ? Math.min(reported + 72 * 3600000, Date.parse(d.generatedAt) + STALE_MS) : null
      };
    },
    water: function (d, now) {
      if (!d || !Array.isArray(d.stations)) return null;
      var live = d.stations.filter(function (s) {
        return s.observation_source === 'latest' && s.lake && num(s.water_t) && fresh(s.obs_time, now);
      }).sort(function (a, b) { return Date.parse(b.obs_time) - Date.parse(a.obs_time); });
      if (!live.length) return null;
      var s = live[0];
      return {
        title: 'Great Lakes water',
        value: cToF(s.water_t) + '°F, Lake ' + s.lake,
        detail: (s.name || 'Latest buoy reading') + ' · NOAA',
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

  // Update the contents of each link in place. A feed arriving or expiring must
  // never remove a visitor's destination or move it out from under their finger.
  function initLiveStrip() {
    var track = document.querySelector('[data-live-track]');
    if (!track || typeof fetch !== 'function') return;
    var status = document.querySelector('[data-live-status]');
    var plainStatus = status.textContent;
    var count = 0;
    FEEDS.forEach(function (feed) {
      var link = track.querySelector('[data-live-fallback="' + feed.key + '"]');
      if (!link) return;
      var fallback = Array.from(link.children);
      function reportCount() {
        status.textContent = count ? count + (count === 1 ? ' recent report' : ' recent reports') + ' · Times Eastern' : plainStatus;
      }
      getJson(feed.url).then(function (data) {
        var c;
        try { c = RULES[feed.key](data, Date.now()); } catch (_e) { return; }
        if (!c) return;
        var until = c.until || Date.parse(c.at) + STALE_MS;
        var time = el('time', null, timeLabel(c.at));
        time.dateTime = c.at;
        link.setAttribute('data-live-card', feed.key);
        if (c.tone) link.dataset.tone = c.tone;
        link.replaceChildren(el('strong', null, c.title), time, el('span', 'hf-live__value', c.value), el('span', 'hf-detail', c.detail));
        count++;
        reportCount();

        var timer;
        function expire() {
          clearTimeout(timer);
          if (Date.now() <= until) {
            timer = setTimeout(expire, until - Date.now() + 100);
            return;
          }
          document.removeEventListener('visibilitychange', expire);
          window.removeEventListener('pageshow', expire);
          link.replaceChildren.apply(link, fallback);
          delete link.dataset.liveCard;
          delete link.dataset.tone;
          count--;
          reportCount();
        }
        document.addEventListener('visibilitychange', expire);
        window.addEventListener('pageshow', expire);
        expire();
      });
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

  // Add calendar days in Detroit, including across DST and New Year's Eve.
  function planningDate(now, days) {
    var p = partsInDetroit(now);
    return new Date(Date.UTC(p.y, p.m - 1, p.d + days));
  }

  function seasonChoices(cards, date, featured) {
    var md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
    var choices = [], extras = [];
    cards.forEach(function (link) {
      if (featured.has(link.getAttribute('href'))) return;
      var w = link.dataset.season;
      if (w === 'evergreen') { extras.push(link); return; }
      if (link.dataset.seasonRule === 'labor-day') w = w.split('..')[0] + '..09-0' + laborDay(date.getUTCFullYear());
      if (inWindow(w, md)) choices.push(link);
    });
    function priority(a, b) { return +b.dataset.priority - +a.dataset.priority; }
    choices.sort(priority);
    extras.sort(priority);
    // Only fill spare positions when fewer than four timely choices exist.
    return choices.slice(0, 8).concat(extras.slice(0, Math.max(0, 4 - choices.length)));
  }

  function initSeasonRules() {
    var controls = document.querySelector('.hf-horizon');
    var note = document.querySelector('[data-plan-note]');
    var stories = Array.from(document.querySelectorAll('[data-window]'));
    var track = document.querySelector('[data-season-track]');
    var cards = Array.from(track.querySelectorAll('[data-season]'));
    var today = document.querySelector('[data-home-date]');
    var buttons = Array.from(controls.querySelectorAll('button'));
    var active = buttons[0];
    function format(date) {
      return date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
    }
    function show(button) {
      var now = new Date();
      var days = +button.dataset.days;
      var date = planningDate(now, days);
      var md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
      var y = date.getUTCFullYear();
      var featured = new Set();
      active = button;
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === active)); });
      stories.forEach(function (link) {
        link.hidden = !inWindow(link.dataset.window, md);
        if (!link.hidden) featured.add(link.getAttribute('href'));
        link.dataset.placement = 'home-calendar-' + days;
      });
      document.getElementById('hf-plan-heading').textContent = days ? 'Plan for ' + format(date) : 'This week in Michigan';
      note.textContent = days ? 'Seasonal ideas only. Check live conditions closer to ' + format(date) + '.' : '';
      document.querySelectorAll('[data-rule="trout-opener"]').forEach(function (n) { n.textContent = ' (April ' + lastSaturdayOfApril(y) + ', ' + y + ')'; });
      document.querySelectorAll('[data-rule="labor-day"]').forEach(function (n) { n.textContent = ' (September ' + laborDay(y) + ', ' + y + ')'; });
      var selected = seasonChoices(cards, date, featured);
      cards.forEach(function (link) {
        link.hidden = !selected.includes(link);
        link.dataset.placement = days ? 'home-season-' + days : 'home-season';
      });
      selected.forEach(function (link) { track.appendChild(link); });
      track.scrollTo({ left: 0, behavior: 'instant' });
      track.dispatchEvent(new Event('choices'));
      document.querySelectorAll('[data-season-block]').forEach(function (n) {
        var when = n.closest('.hf-ports') ? planningDate(now, 0) : date;
        n.hidden = !inWindow(n.dataset.seasonBlock, (when.getUTCMonth() + 1) * 100 + when.getUTCDate());
      });
      var local = planningDate(now, 0);
      today.dateTime = local.toISOString().slice(0, 10);
      today.textContent = local.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
    }
    show(active);
    controls.hidden = false;
    buttons.forEach(function (button) {
      button.addEventListener('click', function () { show(button); });
    });
    function checkDay() {
      if (today.dateTime !== planningDate(new Date(), 0).toISOString().slice(0, 10)) show(active);
    }
    document.addEventListener('visibilitychange', checkDay);
    window.addEventListener('pageshow', checkDay);
  }

  function initMenu() {
    var button = document.querySelector('.hf-menu');
    var header = button.closest('header');
    var nav = document.getElementById('home-nav');
    function toggle(open) {
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'Close' : 'Menu';
    }
    button.addEventListener('click', function () { toggle(button.getAttribute('aria-expanded') !== 'true'); });
    header.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
        toggle(false);
        button.focus();
      }
    });
    nav.addEventListener('click', function () { toggle(false); });
    button.hidden = false;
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
        if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'auto' }); });
        if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'auto' }); });
        track.addEventListener('choices', sync);
        track.addEventListener('scroll', function () { window.requestAnimationFrame(update); }, { passive: true });
        if (narrow && narrow.addEventListener) narrow.addEventListener('change', sync);
        sync();
      })(shelves[i]);
    }
  }

  function start() {
    // The shared almanac script sets these attributes on the chapter buttons.
    var chapters = document.querySelector('.hm-dossier-bar');
    if (chapters) chapters.hidden = false;
    document.querySelectorAll('.hf-photo img, .hf-feature img').forEach(function (image) {
      function failed() {
        image.hidden = true;
        var credit = image.parentElement.querySelector('small');
        if (credit) credit.hidden = true;
      }
      image.addEventListener('error', failed);
      if (image.complete && !image.naturalWidth) failed();
    });
    initMenu();
    initSeasonRules();
    initShelves();
    if ('requestIdleCallback' in window) window.requestIdleCallback(initLiveStrip, { timeout: 2000 });
    else setTimeout(initLiveStrip, 300);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { RULES: RULES, FEEDS: FEEDS, lastSaturdayOfApril: lastSaturdayOfApril, laborDay: laborDay, inWindow: inWindow, planningDate: planningDate, seasonChoices: seasonChoices };
    return;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
