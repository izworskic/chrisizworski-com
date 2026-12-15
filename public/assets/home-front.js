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

  // ---------- Today's cover. The catalogue is the only source of destinations. ----------
  // Short label, section, visitor question, explanation and link text.
  const covers = {
    ships: ['Ship tracker', 'Great Lakes ship tracker', 'What ship is that?', 'Find a freighter by name or on the map. See its last reported position.', 'Track a ship'],
    soo: ['Soo Locks', 'Sault Ste. Marie', 'Who’s at the Soo?', 'Check ship positions near the locks and see where to watch from shore.', 'Open the ship map'],
    bridge: ['Bridge status', 'Mackinac Bridge', 'Crossing the Straits?', 'Check the Bridge Authority’s latest report, wind readings and cameras.', 'Check the crossing'],
    sky: ['Northern lights', 'Michigan night sky', 'Aurora tonight?', 'Compare the northern lights forecast with cloud cover in your part of Michigan.', 'Check my sky'],
    snow: ['Snow totals', 'Michigan snow reports', 'Where did it snow?', 'See how much fell near you and compare local reports across Michigan.', 'Find snow totals'],
    holiday: ['Christmas snow', 'A Michigan Christmas', 'Where might it be white?', 'Compare snow chances in Michigan towns before you book a Christmas trip.', 'Compare towns'],
    ski: ['Ski hills', 'Skiing in Michigan', 'Which hill this weekend?', 'Compare snow depth and the forecast, then check the resort’s lift report.', 'Compare ski hills'],
    winter: ['Winter trips', 'Michigan weekends', 'Two days in the snow?', 'Choose a base town and build a winter weekend around trails and lake views.', 'Plan a weekend'],
    ice: ['Lake ice', 'Great Lakes ice', 'How icy is the lake?', 'Compare ice cover with past winters. These maps can’t tell you if ice will hold.', 'Explore ice cover'],
    tomatoes: ['Tomatoes', 'Freighter View Farms', 'Which tomato to grow?', 'Pick an heirloom for a Michigan summer by flavor, growing time and garden space.', 'Find a tomato'],
    seeds: ['Seed starting', 'Freighter View Farms', 'Time to start seeds?', 'Work back from your local frost date to find the right week to sow indoors.', 'Get planting dates'],
    beds: ['Planting dates', 'Freighter View Farms', 'What can I plant now?', 'Find your local planting window and see what to do in the garden this week.', 'Plan my garden'],
    harvest: ['Seed saving', 'Freighter View Farms', 'Which seeds can I keep?', 'Choose a crop and learn how to save, dry and store its seeds for spring.', 'Save seeds'],
    river: ['Paddling', 'Michigan rivers', 'How far can I paddle?', 'Match a river stretch to the time you have. Find a launch and a takeout.', 'Plan a paddle'],
    beach: ['Beaches', 'Great Lakes beaches', 'Which beach today?', 'Compare water temperature, waves and beach reports before you head out.', 'Choose a beach'],
    fall: ['Fall color', 'Michigan fall drives', 'Where’s the color?', 'Compare regions and pick a drive for this week or the next.', 'Explore fall color']
  };

  // A fresh response alone cannot establish a headline. Require the underlying
  // observation, and retire it even if the tab stays open past its cutoff.
  function headline(key, data, now, clock) {
    if (!data || data.degraded) return null;
    if (key === 'snow') {
      const w = data.windows?.['24h'], r = w?.largest;
      const at = Date.parse(r?.reportedAt);
      if (data.ok !== true || !fresh(data.generatedAt, now) || !Number.isInteger(w?.reportCount) ||
          w.reportCount < 1 || !r || r.measured !== true || !num(r.inches) || r.inches < 6 ||
          typeof r.place !== 'string' || !r.place.trim() || !isFinite(at) || at > now || now - at >= 86400000) return null;
      return { id: 'snow', priority: r.inches >= 12 ? 28 : 24,
        until: Math.min(at + 86400000, Date.parse(data.generatedAt) + STALE_MS),
        kicker: 'Michigan · Past 24 hours',
        deck: r.inches + ' inches reported at ' + r.place.trim().slice(0, 50) + '. See how nearby towns compare.' };
    }
    const c = RULES[key](data, now);
    if (!c || Date.parse(c.at) > now) return null;
    if (key === 'water' && clock.md >= 525 && clock.md <= 909 && clock.period === 'morning') {
      return { id: 'beach', priority: 10, until: Date.parse(c.at) + STALE_MS,
        kicker: 'Great Lakes · Morning check',
        deck: 'Buoy readings are in. Compare waves and conditions at the beach you’re visiting.' };
    }
    if (!(c.until > now)) return null;
    if (key === 'mackinac') {
      const priority = { closed: 30, partial: 30, escort: 29, advisory: 18 }[data.official.level];
      if (!num(priority)) return null;
      const notice = { closed: 'Closure', partial: 'Partial closure', escort: 'Escort notice', advisory: 'Advisory' };
      return { id: 'bridge', priority, until: c.until, kicker: 'Bridge check · ' + timeLabel(c.at) + ' ET',
        deck: notice[data.official.level] + ' reported by the Mackinac Bridge Authority. Check the latest notice.' };
    }
    if (key === 'aurora' && data.ovation.observation_time && data.source_freshness?.ovation_fresh === true) {
      const night = clock.period === 'evening' || clock.period === 'late';
      const active = c.tone === 'good';
      if (!night && !active) return null;
      return { id: 'sky', priority: night && active ? 27 : 15, until: c.until,
        kicker: 'Aurora model · ' + timeLabel(c.at) + ' ET',
        deck: (active ? 'An active signal' : 'A possible signal') + ' in Michigan. Check clouds and darkness near you.' };
    }
    if (key === 'soo') {
      const reports = data.vessels.filter(v => {
        const seen = Date.parse(v?.motion?.asOf || v?.seen);
        return v?.motion?.state === 'moving' && seen <= now && now - seen < 30 * 60000;
      });
      const ships = new Set(reports.map(v => v.mmsi).filter(Boolean)).size;
      if (!ships) return null;
      const rush = ships >= 4 && (clock.period === 'morning' || clock.period === 'day');
      return { id: 'soo', priority: rush ? 21 : 8, until: c.until,
        kicker: 'Soo Locks · Recent AIS',
        deck: ships + (ships === 1 ? ' ship reported' : ' ships reported') + ' moving near Sault Ste. Marie. See their positions.' };
    }
    return null;
  }

  function initCover() {
    const editor = window.homeEdition;
    if (!editor) return function () {};
    const cover = document.querySelector('.hf-cover');
    const feature = cover.querySelector('.hf-feature');
    const image = feature.querySelector('img');
    const nav = Array.from(cover.querySelectorAll('.hf-picks a'));
    const photos = {
      ships: [image.getAttribute('src'), feature.querySelector('small').textContent],
      bridge: ['/assets/search/mackinac-bridge-live.jpg', 'Mackinac Bridge · Tammy Sue'],
      ski: ['/assets/visual-discovery/michigan-ski-hills-discover.jpg', 'Archive · Mr Swordfish2 / CC BY-SA 4.0'],
      winter: ['/assets/visual-discovery/michigan-snow-totals-discover.jpg', 'D. Jablonski / NWS Marquette']
    };
    const autumn = document.querySelector('.hf-autumn-credit');
    const ski = document.querySelector('.hf-ski-credit');
    const credit = feature.querySelector('.hf-credit');
    let reports = {}, remote = null, timer, current = 'ships', signature = '';
    let pointing = false, ready = false;
    let receivedMenu = false, receivedFeeds = false;
    // Batch fast responses into one paint. A slow API cannot hold up the page.
    function settle(force) {
      if (!force && !ready && !(receivedMenu && receivedFeeds)) return;
      ready = true;
      draw();
    }
    setTimeout(() => settle(true), 850);
    function destination(link, id) {
      const slug = editor.slugs[id];
      link.setAttribute('href', '/' + slug + '/');
      link.dataset.trackTool = slug;
    }
    function draw() {
      if (!ready) return;
      clearTimeout(timer);
      const now = Date.now(), at = editor.clock(now);
      const events = [];
      Object.keys(reports).forEach(key => {
        try {
          const event = headline(key, reports[key], now, at);
          if (event) events.push(event);
        } catch (_) { /* A damaged report leaves this topic on its calendar. */ }
      });
      const { ids, report } = editor.select(now, remote, events);
      timer = setTimeout(draw, Math.min(60000, ...events.map(e => e.until - now + 10).filter(n => n > 0)));
      // Never redirect a focused or pressed link. Retire expired facts even then.
      const busy = pointing || cover.contains(document.activeElement);
      const id = busy ? current : ids[0];
      const live = report?.id === id ? report : null;
      const next = JSON.stringify([id, live, busy ? null : ids]);
      if (next === signature) return;
      signature = next;
      current = id;
      const [, kicker, question, deck, action] = covers[id];
      if (!busy) {
        destination(feature, id);
        nav.forEach((link, i) => {
          destination(link, ids[i + 1]);
          link.textContent = covers[ids[i + 1]][0];
        });
      }
      feature.dataset.edition = id;
      feature.querySelector('.hf-kicker').textContent = live?.kicker || kicker;
      feature.querySelector('h2').textContent = question;
      feature.querySelector('.hf-deck').textContent = live?.deck || deck;
      feature.querySelector('.hf-open').firstChild.nodeValue = action + ' ';
      if (!photos[id]) {
        const card = document.querySelector('.hf-story[data-track-tool="' + editor.slugs[id] + '"]');
        photos[id] = [card.querySelector('img').getAttribute('src'), card.querySelector('small').textContent];
      }
      const [src, attribution] = photos[id];
      if (image.getAttribute('src') !== src) {
        image.alt = '';
        image.hidden = credit.hidden = false;
        image.src = src;
      }
      credit.textContent = attribution;
      ski.hidden = id !== 'ski';
      feature.dispatchEvent(new Event('edition'));
      autumn.hidden = id !== 'fall' && !document.querySelector('.hf-story[data-track-tool="fall-color"]:not([hidden])');
    }
    cover.addEventListener('pointerenter', e => { pointing = e.pointerType === 'mouse'; });
    cover.addEventListener('pointerdown', () => { pointing = true; });
    cover.addEventListener('pointerleave', () => { pointing = false; draw(); });
    cover.addEventListener('focusout', () => setTimeout(draw, 0));
    document.addEventListener('visibilitychange', draw);
    window.addEventListener('pageshow', draw);
    function refresh() {
      getJson('/api/home-edition').then(data => { remote = data; receivedMenu = true; settle(); });
    }
    refresh();
    setInterval(() => { if (!document.hidden) refresh(); }, 15 * 60000);
    return function (data, complete = true) {
      reports = { ...data };
      if (complete) receivedFeeds = true;
      settle();
    };
  }

  // Update the contents of each link in place. A feed arriving or expiring must
  // never remove a visitor's destination or move it out from under their finger.
  function initLiveStrip() {
    const track = document.querySelector('[data-live-track]');
    if (!track || typeof fetch !== 'function') return;
    const status = document.querySelector('[data-live-status]');
    const plainStatus = status.textContent;
    const updateCover = initCover();
    const data = {}, links = FEEDS.map(feed => {
      const link = track.querySelector('[data-live-fallback="' + feed.key + '"]');
      return { feed, link, fallback: Array.from(link.children) };
    });
    let timer, last = 0, pending = false;
    function render() {
      clearTimeout(timer);
      let count = 0;
      const now = Date.now();
      let expiry = now + 60000;
      links.forEach(({ feed, link, fallback }) => {
        let c;
        try { c = RULES[feed.key](data[feed.key], now); } catch (_) { c = null; }
        const until = c && (c.until || Date.parse(c.at) + STALE_MS);
        if (!c || until <= now) {
          if (link.dataset.liveCard) link.replaceChildren(...fallback);
          delete link.dataset.liveCard;
          delete link.dataset.tone;
          return;
        }
        expiry = Math.min(expiry, until);
        const time = el('time', null, timeLabel(c.at));
        time.dateTime = c.at;
        link.dataset.liveCard = feed.key;
        if (c.tone) link.dataset.tone = c.tone;
        link.replaceChildren(el('strong', null, c.title), time, el('span', 'hf-live__value', c.value), el('span', 'hf-detail', c.detail));
        count++;
      });
      const note = count ? count + (count === 1 ? ' recent report' : ' recent reports') + ' · Times Eastern' : plainStatus;
      if (status.textContent !== note) status.textContent = note;
      timer = setTimeout(render, expiry - now + 15);
    }
    function refresh() {
      if (pending || document.hidden || Date.now() - last < 4 * 60000) return;
      last = Date.now();
      pending = true;
      Promise.all(links.map(async ({ feed }) => {
        data[feed.key] = await getJson(feed.url);
        render();
        // Don't wait on a different endpoint for an exceptional report.
        if (feed.key !== 'water') updateCover(data, false);
      })).then(() => { pending = false; updateCover(data); });
    }
    function resume() { render(); refresh(); }
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    setInterval(refresh, 4 * 60000);
    refresh();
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
    const feature = document.querySelector('.hf-feature');
    const shipStory = document.querySelector('[data-ship-story]');
    function balance() {
      const present = active === buttons[0];
      let duplicate;
      stories.forEach(link => {
        if (link.dataset.onCalendar !== 'yes') return;
        const sameTopic = link.getAttribute('href') === feature.getAttribute('href');
        // A different tool may use the same archive photo. In that case only
        // substitute when the original destination remains in today's rail.
        const samePhoto = link.querySelector('img').getAttribute('src') === feature.querySelector('img').getAttribute('src')
          && Array.from(document.querySelectorAll('.hf-picks a')).some(a => a.href === link.href);
        if (present && !duplicate && (sameTopic || samePhoto)) duplicate = link;
        link.hidden = link === duplicate;
      });
      shipStory.hidden = !duplicate;
      if (duplicate) duplicate.after(shipStory);
    }
    feature.addEventListener('edition', balance);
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
        link.dataset.onCalendar = link.hidden ? 'no' : 'yes';
        if (!link.hidden) featured.add(link.getAttribute('href'));
        link.dataset.placement = 'home-calendar-' + days;
      });
      balance();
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
        if (n.matches('.hf-autumn-credit') && document.querySelector('.hf-feature[data-edition="fall"]')) n.hidden = false;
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
    setInterval(checkDay, 60000);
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
    module.exports = { headline, covers, RULES: RULES, FEEDS: FEEDS, lastSaturdayOfApril: lastSaturdayOfApril, laborDay: laborDay, inWindow: inWindow, planningDate: planningDate, seasonChoices: seasonChoices };
    return;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
