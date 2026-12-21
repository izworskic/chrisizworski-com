/*
 * Homepage front: live strip, shelf controls and season rules.
 * Live cards appear only while their own data shows something happening. There is no
 * calendar fallback: if a feed fails, is stale, or shows nothing new, its link stays available without a reading.
 * Every endpoint used here is cached at Vercel's edge (s-maxage), so most visits run no function.
 */
(function () {
  'use strict';

  const ais = typeof module !== 'undefined' && module.exports ? require('./ais-movement') : window.GreatLakesAisEvidence;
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

  // A report labeled "4 S Stony Lake" was measured near the town.
  // Keep the source location intact in the detailed snow report.
  function snowLocation(place) {
    const offset = /^\d+(?:\.\d+)? (?:N|E|S|W|NE|SE|SW|NW|NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW) (.+)$/.exec(place);
    return offset ? ' near ' + offset[1] : ' at ' + place;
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
        value: active ? 'Active signal' : 'Possible in the next 24 hours',
        detail: hits.length + ' of ' + d.ovation.regions.length + ' regions · ' + (hits.find(function (r) { return r.level === 'active'; }) || hits[0]).label,
        tone: active ? 'good' : 'caution',
        at: observed, until: until
      };
    },
    soo: function (d, now) {
      if (!d || !d.ok || !Array.isArray(d.vessels) || !fresh(d.checkedAt, now)) return null;
      // Position may remain valid after motion expires. Recheck each fix at
      // display time using the same contract as the Soo map, even on a cache hit.
      if (!ais) return null;
      const moving = ais.latestReports(d.vessels.filter(v => /^\d{9}$/.test(v?.mmsi)))
        .filter(v => v.motion?.state === 'moving' && ais.motion(v, now).state === 'moving')
        .sort((a, b) => ais.utcMs(b.seen) - ais.utcMs(a.seen));
      if (!moving.length) return null;
      return {
        title: 'Soo Locks traffic',
        value: moving.length + (moving.length === 1 ? ' ship reported moving' : ' ships reported moving'),
        detail: 'AIS near Sault Ste. Marie' + (moving[0].name ? ' · ' + moving[0].name : ''),
        at: moving[0].seen,
        count: moving.length,
        until: ais.utcMs(moving[moving.length - 1].seen) + ais.MOTION_MAX_AGE_MS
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
        value: w.largest.inches + ' in.' + snowLocation(w.largest.place),
        detail: 'Largest of ' + w.reportCount + (w.reportCount === 1 ? ' NWS report' : ' NWS reports') + ' statewide',
        at: d.generatedAt,
        until: w.largest.reportedAt ? Math.min(reported + 72 * 3600000, Date.parse(d.generatedAt) + STALE_MS) : null
      };
    },
    water: function (d, now) {
      if (!d || !Array.isArray(d.stations)) return null;
      var live = d.stations.filter(function (s) {
        return s?.observation_source === 'latest' && ['Erie', 'Huron', 'Michigan', 'Ontario', 'Superior'].includes(s.lake) &&
          num(s.water_t) && s.water_t >= -1 && s.water_t <= 40 && fresh(s.obs_time, now);
      }).sort(function (a, b) { return Date.parse(b.obs_time) - Date.parse(a.obs_time); });
      if (!live.length) return null;
      var s = live[0];
      // The lake field groups stations, including rivers and harbors. Name
      // the observing site instead of presenting a lake-wide temperature.
      const id = typeof s.id === 'string' && /^[A-Z0-9]{3,10}$/.test(s.id) ? s.id : '';
      const raw = typeof s.name === 'string' ? s.name.trim().replace(/^[A-Z0-9]{3,10}\s+-\s+/, '') : '';
      const name = raw !== id && /^[\p{L}][\p{L}0-9 ,.#’'()-]{1,68}$/u.test(raw) ? raw : '';
      const station = name || (id && 'station ' + id);
      return {
        title: 'Water temperature',
        station,
        value: cToF(s.water_t) + '°F' + (station ? ' at ' + station : ' at one station'),
        detail: name && id ? 'NOAA station ' + id : station ? 'NOAA station reading' : 'NOAA · Location unavailable',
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
    soo: ['Soo Locks', 'Sault Ste. Marie', 'On the river at the Soo', 'Look up and down the St. Marys River. A freighter moving toward the locks is worth a closer look from shore.', 'Open the ship map'],
    bridge: ['Bridge status', 'Mackinac Bridge', 'Before you cross the Mackinac Bridge', 'Read the Bridge Authority notice first. The cameras and wind readings give you a look at the Straits.', 'Check the crossing'],
    sky: ['Northern lights', 'Michigan night sky', 'A clear view to the north', 'The aurora forecast is only half the question. Check where the clouds could break after dark.', 'Check my sky'],
    snow: ['Snow totals', 'Michigan snow reports', 'Snowfall, town by town', 'A lake effect band can miss the next town over. Check where each snowfall was measured and when it was reported.', 'Find snow totals'],
    holiday: ['Christmas snow', 'A Michigan Christmas', 'Snow on Christmas morning', 'Compare the odds of waking up to snow in Michigan towns, from the Lower Peninsula to the Lake Superior snowbelt.', 'Compare towns'],
    ski: ['Ski hills', 'Skiing in Michigan', 'How much of the hill is open?', 'At Harbor Springs, compare the lift reports for Nub’s Nob and The Highlands. Snow depth alone won’t tell you which runs are open.', 'Compare ski hills'],
    winter: ['Winter trips', 'Michigan weekends', 'Two days in snow country', 'Pick a town for the night. Then work out which waterfall, ski trail or stretch of lakeshore fits the drive home.', 'Plan a weekend'],
    ice: ['Lake ice', 'Great Lakes ice', 'Ice on the Great Lakes', 'Compare this winter’s ice cover with past years. A satellite map can’t tell you whether the ice will hold.', 'Explore ice cover'],
    tomatoes: ['Tomatoes', 'Freighter View Farms', 'Room for one more tomato?', 'A short season and a small patch of garden narrow the list. Sort heirlooms by growing time, plant size and flavor.', 'Find a tomato'],
    seeds: ['Seed starting', 'Freighter View Farms', 'When to start the seed trays', 'Start with the last frost near your garden. Count back to find the week to sow each crop indoors.', 'Get planting dates'],
    beds: ['Planting dates', 'Freighter View Farms', 'What can I plant now?', 'Find your local planting window and see what to do in the garden this week.', 'Plan my garden'],
    harvest: ['Seed saving', 'Freighter View Farms', 'Next spring’s seeds', 'Some seeds dry in a pod. Others have to come out of a ripe tomato. Look up the steps for the crop you’re picking.', 'Save seeds'],
    river: ['Paddling', 'Michigan rivers', 'A half day on the river', 'Start with the takeout. Work upstream to find a launch that leaves time to get back to the car.', 'Plan a paddle'],
    beach: ['Beaches', 'Great Lakes beaches', 'Which shore for a swim?', 'Wind can leave one beach choppy while another is calm. Compare wave forecasts and temperatures, then read the beach notices.', 'Choose a beach'],
    fall: ['Fall color', 'Michigan fall drives', 'Where the color is turning', 'Look at the canopy along your route before you pick a weekend. Compare the cameras with the regional outlook.', 'Explore fall color'],
    layup: ['Winter layup', 'Great Lakes fleet', 'Where the freighters spend winter', 'Look up a ship’s winter berth and check the date it was last reported there.', 'Find a winter berth'],
    tracks: ['Nordic trails', 'Cross-country skiing', 'Where the tracks are set', 'New snow can bury a groomed trail. Check the date of the last grooming report alongside the latest snowfall.', 'Compare trails'],
    sled: ['Snowmobiling', 'Michigan trails', 'Will the trail take you all the way?', 'Trace the ride from town to town. Look for breaks in the route before you count the miles back.', 'Build a route'],
    frozen: ['Ice watch', 'Lake Michigan lighthouses', 'When spray freezes on the pier', 'Look for wind and freezing spray along Lake Michigan over the next three days. Check the shore cameras for ice.', 'Check the ice watch'],
    packets: ['Seed prices', 'Freighter View Farms', 'What does one seed cost?', 'Check how many seeds are in the packet. Look up the same variety in several catalogs and compare the cost per seed.', 'Compare seed prices'],
    dark: ['Stargazing', 'Michigan after dark', 'An hour of dark sky', 'Look for an hour when the sun and moon are both below the horizon. Then check the clouds.', 'Find a dark hour'],
    trout: ['Trout streams', 'Fly fishing in Michigan', 'Read the water on the Au Sable', 'Read about brook trout, hatches and the different stretches of the Au Sable.', 'Read the river guide'],
    birds: ['Bird migration', 'Great Lakes birding', 'Along the spring and fall flyways', 'From Saginaw Bay to Whitefish Point, see which birds to look for and where to stop along the way.', 'Find a birding spot'],
    falls: ['U.P. waterfalls', 'Upper Peninsula', 'A waterfall along the way', 'The last mile can take longer than the drive. Compare the walks from the parking areas before you make a detour.', 'Open the falls map'],
    island: ['Mackinac', 'Mackinac Island', 'A day between ferries', 'Start with the boat home. See how much of Mackinac Island you can cover on foot or by bike before you need to be back at the dock.', 'Plan my island day'],
    drives: ['Coastal drives', 'Michigan by road', 'Take the road along the lake', 'Find a stretch of shoreline with room for a picnic, a lookout or a detour.', 'Pick a drive'],
    water: ['Water temps', 'Great Lakes water', 'Where the water is warming', 'A reading far offshore can be very different from the water at your feet. Compare the lakes, then check your stretch of coast.', 'Compare the lakes'],
    moon: ['Full moon', 'Michigan night sky', 'When does the moon rise?', 'Find the time and direction of moonrise, then see where clouds may get in the way.', 'Find moonrise'],
    bay: ['Bay City ships', 'Saginaw River', 'Up the river through Bay City', 'A freighter headed in from Saginaw Bay may stop short of downtown. Follow it on the river map before you head for a bridge.', 'Open the river map'],
    beacons: ['Lighthouses', 'Great Lakes shoreline', 'The lights along the shore', 'Find the lighthouse you can see from the water, or pick the next one along your drive.', 'Explore the lights'],
    bands: ['Lake effect', 'Michigan snowbelts', 'Where could the snow bands set up?', 'Compare the hourly outlook along the snowbelts before you plan the drive.', 'Check the forecast']
  };

  const prompts = {
    ships: 'Find a ship', soo: 'Open the map', bridge: 'See the notice', sky: 'Check the sky',
    snow: 'See local totals', holiday: 'Compare towns', ski: 'Compare hills', winter: 'Plan two days',
    ice: 'See the map', tomatoes: 'Pick a variety', seeds: 'When to sow', beds: 'What to plant',
    harvest: 'Save seeds', river: 'Find a launch', beach: 'Pick a beach', fall: 'Where to go',
    layup: 'Find a berth', tracks: 'Check trails', sled: 'Plan a loop', frozen: 'See the outlook',
    packets: 'Compare costs', dark: 'Find dark hours', trout: 'River notes', birds: 'Where to look',
    falls: 'Pick a hike', island: 'Time the ferry', drives: 'Pick a route', water: 'Check the lake',
    moon: 'Find moonrise', bay: 'See the river', beacons: 'Find a light', bands: 'See the forecast'
  };

  // Use the original archive credits and link the licensed crops below the cover.
  const snowy = ['/assets/visual-discovery/michigan-snow-totals-discover.jpg', 'Archive · D. Jablonski / NWS Marquette'];
  const twilight = ['/assets/michigan-coastal-drives/m28-seney-stretch-boreal-drive.jpg', 'Lake Superior · The ed17 / CC BY-SA 4.0', 'twilight'];
  const artwork = {
    bridge: ['/assets/search/mackinac-bridge-live.jpg', 'Mackinac Bridge · Tammy Sue'],
    ski: ['/assets/visual-discovery/michigan-ski-hills-discover.jpg', 'Archive · Mr Swordfish2 / CC BY-SA 4.0', 'ski'],
    winter: snowy, tracks: snowy, bands: snowy, sled: snowy,
    layup: ['/assets/freighter-winter-hero.jpg', 'Archive · Sharon Mollerus / CC BY 2.0', 'layup'],
    frozen: ['/assets/frozen-lighthouse-photos/grand-haven-winter-1280.webp', 'Archive · Wayne Silver / CC BY 2.0', 'frozen'],
    packets: ['/assets/garden-notebook/seed-packets.webp', 'Freighter View Farms · Chris Izworski'],
    dark: twilight, moon: twilight,
    trout: ['/assets/michigan-rivers/au-sable-holy-water.jpg', 'Au Sable · Wikimedia Commons'],
    birds: ['/assets/michigan-coastal-drives/m134-les-cheneaux-islands-byway.jpg', 'Les Cheneaux · Kate Ter Haar / CC BY 2.0', 'birds'],
    falls: ['/assets/michigan-coastal-drives/m123-tahquamenon-scenic-byway.jpg', 'Tahquamenon Falls · USFWS'],
    island: ['/assets/search/mackinac-bridge-live.jpg', 'Straits of Mackinac · Tammy Sue'],
    drives: ['/assets/michigan-coastal-drives/m26-brockway-mountain-drive.jpg', 'Copper Harbor · Alan Wilcox'],
    water: ['/assets/beach-report/sleeping-bear-beach-nps.jpg', 'Sleeping Bear Dunes · NPS'],
    bay: ['/saginaw-river-ship-watch/courage.webp', 'American Courage · USACE archive / CC BY 2.0', 'bay'],
    beacons: ['/assets/michigan-coastal-drives/us23-tawas-point-sunrise-coast.jpg', 'Sturgeon Point · Notorious4life']
  };

  function stamp(iso) {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ }) +
      ' · ' + timeLabel(iso) + ' ET';
  }

  // A fresh response alone cannot establish a headline. Require the underlying
  // observation, and retire it even if the tab stays open past its cutoff.
  function headline(key, data, now, clock) {
    // Bridge verification is independent of the wind and forecast feeds.
    if (!data || (data.degraded && key !== 'mackinac')) return null;
    if (key === 'snow') {
      const w = data.windows?.['24h'], r = w?.largest;
      const at = Date.parse(r?.reportedAt);
      if (data.ok !== true || !fresh(data.generatedAt, now) || !Number.isInteger(w?.reportCount) ||
          w.reportCount < 1 || !r || r.measured !== true || !num(r.inches) || r.inches < 6 ||
          typeof r.place !== 'string' || !r.place.trim() || !isFinite(at) || at > now || now - at >= 86400000) return null;
      const place = r.place.trim();
      const named = place.length <= 32 && /^[\p{L}0-9 .’'()-]+$/u.test(place);
      return { id: 'snow', priority: r.inches >= 12 ? 28 : 24,
        until: Math.min(at + 86400000, Date.parse(data.generatedAt) + STALE_MS),
        kicker: 'Snow report · ' + stamp(r.reportedAt),
        title: r.inches + ' inches of snow' + (named ? snowLocation(place) : ' reported'),
        prompt: r.inches + ' in. reported',
        deck: 'Compare ' + w.reportCount + (w.reportCount === 1 ? ' Michigan report' : ' Michigan reports') + ' from the past 24 hours and find your town.' };
    }
    const c = RULES[key](data, now);
    if (!c || Date.parse(c.at) > now) return null;
    if (key === 'water' && clock.md >= 525 && clock.md <= 909 && clock.period === 'morning') {
      if (!c.station || c.station.length > 36) return null;
      return { id: 'water', priority: 10, until: Date.parse(c.at) + STALE_MS,
        kicker: 'Water temperature · ' + timeLabel(c.at) + ' ET',
        title: c.value, prompt: 'Latest readings',
        deck: 'Your beach may be warmer or colder than this NOAA reading. Check the water where you’re going.' };
    }
    if (!(c.until > now)) return null;
    if (key === 'mackinac') {
      const priority = { closed: 30, partial: 30, escort: 29, advisory: 18 }[data.official.level];
      if (!num(priority)) return null;
      const notice = { closed: 'Mackinac Bridge closed', partial: 'Partial closure at the Mackinac Bridge',
        escort: 'Escort notice at the Mackinac Bridge', advisory: 'Mackinac Bridge advisory' };
      return { id: 'bridge', priority, until: c.until, kicker: 'Authority check · ' + timeLabel(c.at) + ' ET',
        title: notice[data.official.level], prompt: 'Check the notice',
        deck: 'Read the Mackinac Bridge Authority update for the vehicles affected and the latest changes.' };
    }
    if (key === 'aurora' && data.ovation.observation_time && data.source_freshness?.ovation_fresh === true) {
      const night = clock.period === 'evening' || clock.period === 'late';
      const active = c.tone === 'good';
      if (!night && !active) return null;
      const hit = data.ovation.regions.find(r => r.level === (active ? 'active' : 'possible'));
      const where = typeof hit?.label === 'string' && /^[A-Za-z .]{2,24}$/.test(hit.label) ? hit.label : 'northern Michigan';
      return { id: 'sky', priority: night && active ? 27 : 15, until: c.until,
        kicker: active ? 'NOAA aurora model · ' + timeLabel(c.at) + ' ET' : 'Aurora · 24-hour outlook',
        title: active ? 'Aurora signal near ' + where : 'Aurora possible near ' + where,
        prompt: active ? 'Active signal' : '24-hour outlook',
        deck: 'Will you have a clear view? Check cloud cover, darkness and the latest aurora forecast.' };
    }
    if (key === 'soo') {
      const ships = c.count;
      const rush = ships >= 4 && (clock.period === 'morning' || clock.period === 'day');
      return { id: 'soo', priority: rush ? 21 : 8, until: c.until,
        kicker: 'Sault Ste. Marie · ' + timeLabel(c.at) + ' ET',
        title: ships + (ships === 1 ? ' ship reported moving' : ' ships reported moving') + ' near the Soo',
        prompt: ships + ' moving nearby',
        deck: 'See the latest positions on the river and check which ships are approaching the locks.' };
    }
    return null;
  }

  function currentReports(reports, now, at) {
    const events = [];
    Object.keys(reports).forEach(key => {
      try {
        const event = headline(key, reports[key], now, at);
        if (event && event.until > now) events.push(event);
      } catch (_) { /* A damaged report leaves this topic on its calendar. */ }
    });
    return events;
  }

  function initCover() {
    const editor = window.homeEdition;
    if (!editor) return function () {};
    const cover = document.querySelector('.hf-cover');
    const feature = cover.querySelector('.hf-feature');
    const nav = Array.from(cover.querySelectorAll('.hf-picks a'));
    const photos = { ...artwork };
    const autumn = document.querySelector('.hf-autumn-credit');
    const licenses = document.querySelectorAll('[data-cover-credit]');
    const credit = el('small', 'hf-credit');
    credit.hidden = true;
    const picture = feature.querySelector('.hf-picture');
    picture.append(credit);
    let image;
    function showPhoto(src, attribution, license) {
      // Two stories can use different captions for the same archive image.
      credit.textContent = /archive/i.test(attribution) ? attribution : 'Archive · ' + attribution;
      function reveal() {
        image.hidden = false;
        credit.hidden = !!license;
        licenses.forEach(n => { n.hidden = n.dataset.coverCredit !== license; });
      }
      if (image?.getAttribute('src') === src && !feature.hasAttribute('data-no-photo')) {
        if (image.complete && image.naturalWidth) reveal();
        return;
      }
      // A reused img can keep painting its previous bitmap during a slow load.
      // Detach it and reveal the new photo and its credit in the same paint.
      image?.remove();
      feature.removeAttribute('data-no-photo');
      licenses.forEach(n => { n.hidden = true; });
      credit.hidden = true;
      const next = new Image(1200, 675);
      image = next;
      next.alt = '';
      next.fetchPriority = 'high';
      next.decoding = 'async';
      next.hidden = true;
      next.onload = () => {
        if (next !== image) return;
        reveal();
      };
      next.onerror = () => {
        if (next === image) feature.setAttribute('data-no-photo', '');
      };
      picture.prepend(next);
      next.src = src;
    }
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
      link.dataset.story = id;
    }
    function markReport(link, event, busy) {
      // A retained link only has this position because of the prior report.
      // After expiry, wait for a real re-ranking before measuring it again.
      const held = busy && ['true', 'held'].includes(link.dataset.report);
      link.dataset.report = event ? 'true' : held ? 'held' : 'false';
    }
    function draw() {
      if (!ready) return;
      clearTimeout(timer);
      const now = Date.now(), at = editor.clock(now);
      const events = currentReports(reports, now, at);
      const { ids, report } = editor.select(now, remote, events);
      timer = setTimeout(draw, Math.min(60000, ...events.map(e => e.until - now + 10).filter(n => n > 0)));
      // Never redirect a focused or pressed link. Retire expired facts even then.
      const busy = pointing || cover.contains(document.activeElement);
      const id = busy ? current : ids[0];
      const live = report?.id === id ? report : null;
      const moon = id === 'moon' && at.moon;
      // The 850 ms fallback makes the links useful even on a slow connection.
      // Don't paint a provisional photo that the outstanding reports may replace.
      const photoReady = receivedMenu && receivedFeeds;
      const next = JSON.stringify([id, moon, live, busy ? null : ids, events.map(e => [e.id, e.prompt]), photoReady]);
      if (next === signature) return;
      signature = next;
      current = id;
      const [, kicker, question, deck, action] = covers[id];
      if (!busy) {
        destination(feature, id);
        nav.forEach((link, i) => {
          const topic = ids[i + 1];
          const event = events.find(e => e.id === topic && e.until > now);
          destination(link, topic);
          markReport(link, event, false);
          link.replaceChildren(el('strong', null, covers[topic][0]), el('span', null, event?.prompt || prompts[topic]));
        });
      }
      // Keep the destination stable during interaction, never a stale report.
      if (busy) {
        nav.forEach(link => {
          if (link.dataset.report !== 'true') return;
          const topic = link.dataset.story;
          const event = events.find(e => e.id === topic && e.until > now);
          link.querySelector('span').textContent = event?.prompt || prompts[topic];
          markReport(link, event, true);
        });
      }
      markReport(feature, live, busy);
      feature.dataset.edition = id;
      feature.querySelector('.hf-kicker').textContent = live?.kicker || kicker;
      const title = live?.title || (moon ? 'Full moon on ' + moon.label : question);
      feature.querySelector('h2').textContent = title;
      feature.classList.toggle('hf-long', title.length > 31);
      feature.querySelector('.hf-deck').textContent = live?.deck || deck;
      feature.querySelector('.hf-open').firstChild.nodeValue = action + ' ';
      if (!photos[id]) {
        const card = document.querySelector('.hf-story[data-track-tool="' + editor.slugs[id] + '"]');
        photos[id] = [card.querySelector('img').getAttribute('src'), card.querySelector('small').textContent];
      }
      if (photoReady) showPhoto(...photos[id]);
      cover.removeAttribute('data-choosing');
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
        const samePhoto = link.querySelector('img').getAttribute('src') === feature.querySelector('img')?.getAttribute('src')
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
    if (!button) return; // The built site uses native disclosure navigation.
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
    document.querySelectorAll('.hf-photo img').forEach(function (image) {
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
    // The first visible story depends on these requests. Start them without waiting for idle.
    initLiveStrip();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { headline, covers, artwork, prompts, RULES: RULES, FEEDS: FEEDS, lastSaturdayOfApril: lastSaturdayOfApril, laborDay: laborDay, inWindow: inWindow, planningDate: planningDate, seasonChoices: seasonChoices };
    return;
  }
  // The directory has its own layout. Share the same evidence, cutoffs, copy
  // and photographs without starting any homepage UI or measurement code.
  if (document.querySelector('[data-directory-edition]')) {
    window.directorySource = { currentReports, covers, artwork, FEEDS, getJson };
    return;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
