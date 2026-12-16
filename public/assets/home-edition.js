/* Shared Michigan calendar. Only editorial IDs cross the network. The browser can
 * make a complete edition from the clock and public reports alone. */
(function () {
  'use strict';
  const local = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23'
  });
  // Michigan civil dates from moon-core.fullMoons, checked against the ephemeris
  // in tests. Outside the verified range the calendar simply omits this topic.
  // Keep the astronomy library off the homepage and out of the critical path.
  const moonDates = new Set([
    20260103, 20260201, 20260303, 20260401, 20260501, 20260531, 20260629, 20260729, 20260828, 20260926, 20261026, 20261124, 20261223,
    20270122, 20270220, 20270322, 20270420, 20270520, 20270618, 20270718, 20270817, 20270915, 20271015, 20271113, 20271213,
    20280111, 20280210, 20280310, 20280409, 20280508, 20280607, 20280706, 20280805, 20280903, 20281003, 20281102, 20281201, 20281231,
    20290130, 20290228, 20290329, 20290428, 20290527, 20290625, 20290725, 20290823, 20290922, 20291022, 20291120, 20291220,
    20300119, 20300218, 20300319, 20300417, 20300517, 20300615, 20300714, 20300813, 20300911, 20301011, 20301109, 20301209,
    20310108, 20310207, 20310308, 20310407, 20310506, 20310605, 20310704, 20310802, 20310901, 20310930, 20311030, 20311128, 20311228,
    20320127, 20320226, 20320326, 20320425, 20320524, 20320623, 20320722, 20320820, 20320919, 20321018, 20321117, 20321216,
    20330115, 20330214, 20330315, 20330414, 20330514, 20330612, 20330712, 20330810, 20330908, 20331008, 20331106, 20331206,
    20340104, 20340203, 20340304, 20340403, 20340503, 20340601, 20340701, 20340731, 20340829, 20340927, 20341027, 20341125, 20341225,
    20350123, 20350222, 20350323, 20350422, 20350522, 20350620, 20350720, 20350818, 20350917, 20351016, 20351115, 20351214,
    20360113, 20360211, 20360312, 20360410, 20360510, 20360608, 20360708, 20360806, 20360905, 20361005, 20361103, 20361203,
  ]);
  function fullMoon(day) {
    for (let offset = 0; offset <= 2; offset++) {
      const date = new Date(day + offset * 86400000);
      const key = date.getUTCFullYear() * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
      if (moonDates.has(key)) return { offset, label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) };
    }
    return null;
  }
  function clock(now) {
    const p = Object.fromEntries(local.formatToParts(now).map(k => [k.type, k.value]));
    const day = Date.UTC(+p.year, +p.month - 1, +p.day);
    const weekday = new Date(day).getUTCDay();
    const hour = +p.hour;
    const period = hour < 5 ? 'late' : hour < 11 ? 'morning' : hour < 17 ? 'day' : 'evening';
    return { md: +p.month * 100 + +p.day, weekday, period, day, moon: fullMoon(day),
      slot: [p.year, p.month, p.day, period].join('-') };
  }
  const slugs = {
    ships: 'great-lakes-freighter-tracking',
    soo: 'soo-locks',
    bridge: 'mackinac-bridge-live',
    sky: 'northern-lights-michigan',
    snow: 'michigan-snow-totals',
    holiday: 'michigan-white-christmas-escapes',
    ski: 'michigan-ski-hills',
    winter: 'michigan-winter-weekends',
    ice: 'michigan-ice',
    tomatoes: 'heirloom-tomatoes-michigan',
    seeds: 'seed-starting-guide',
    beds: 'michigan-gardening',
    harvest: 'heirloom-seed-saving-guide',
    river: 'michigan-paddling-map',
    beach: 'great-lakes-beaches',
    fall: 'fall-color',
    layup: 'great-lakes-freighter-winter-layup',
    tracks: 'michigan-cross-country-skiing',
    sled: 'snowmobile',
    frozen: 'frozen-lighthouses-michigan',
    packets: 'seed-finder',
    dark: 'michigan-dark-sky-field-guide',
    trout: 'michigan-trout-streams',
    birds: 'great-lakes-birding',
    falls: 'upper-peninsula-waterfalls',
    island: 'mackinac-island',
    drives: 'michigan-coastal-drives-field-guide',
    water: 'great-lakes-water-temperature',
    moon: 'full-moon',
    bay: 'saginaw-river-ship-watch',
    beacons: 'great-lakes-lighthouses',
    bands: 'lake-effect-snow',
  };

  // Calendar points (up to 20) and time-of-week points (up to 10).
  // Off-season tools are excluded before any popularity or commercial input.
  function choices({ md, weekday, period, moon }) {
    const inRange = (a, b) => a <= b ? md >= a && md <= b : md >= a || md <= b;
    const morning = period === 'morning';
    const evening = period === 'evening' || period === 'late';
    const planning = weekday === 4 || weekday === 5;
    const weekend = weekday === 6 || weekday === 0;
    const choices = [];
    function add(id, group, season, time) {
      if (season) choices.push({ id, slug: slugs[id], group, points: season + time });
    }
    add('ships', 'ships', inRange(316,115) ? 14 : 5, period === 'day' ? 8 : 4);
    add('soo', 'ships', inRange(316,410) || inRange(101,115) ? 20 : inRange(316,115) ? 12 : 0, morning ? 8 : 3);
    add('bridge', 'road', inRange(515,1031) ? 10 : 7, planning || weekend ? 8 : 3);
    add('sky', 'sky', inRange(815,1031) || inRange(215,415) ? 15 : 10, evening ? 10 : 0);
    add('snow', 'snow', inRange(1115,331) && 16, morning ? 9 : 3);
    add('holiday', 'trip', inRange(1120,1225) && (md >= 1210 ? 20 : 16), planning ? 7 : 3);
    add('ski', 'snow', inRange(1201,331) && 18, weekday === 4 || (weekend && morning) ? 10 : planning ? 7 : 2);
    add('winter', 'trip', inRange(1201,315) && 19, weekday === 5 ? 10 : weekday === 4 ? 7 : 1);
    add('ice', 'ice', inRange(1226,315) && 16, morning ? 8 : 2);
    add('tomatoes', 'garden', inRange(1101,331) && 16, weekend || evening ? 9 : 4);
    add('seeds', 'garden', inRange(201,415) && (inRange(220,325) ? 20 : 16), weekend ? 10 : 6);
    add('beds', 'garden', inRange(416,731) && 18, weekend || morning ? 9 : 4);
    add('harvest', 'garden', inRange(801,1031) && 16, weekend || morning ? 7 : 3);
    add('river', 'water', inRange(411,930) && 18, planning ? 10 : weekend ? 7 : 3);
    add('beach', 'water', inRange(525,909) && 19, morning || weekend ? 10 : 5);
    add('fall', 'trip', inRange(910,1031) && 20, planning || weekend ? 10 : 6);
    // Specific Michigan windows. Each competes with its closest alternatives.
    add('layup', 'ships', inRange(1201,315) && (inRange(110,205) ? 20 : 14), period === 'day' ? 9 : 4);
    add('tracks', 'trails', inRange(1215,315) && 17, weekend && morning ? 10 : planning ? 7 : 3);
    add('sled', 'trails', inRange(1215,315) && 17, planning && evening ? 10 : weekend ? 7 : 2);
    add('frozen', 'ice', inRange(1215,310) && (inRange(105,228) ? 19 : 13), morning ? 8 : 4);
    add('packets', 'garden', inRange(1201,415) && (inRange(1226,210) ? 20 : 14), evening || weekend ? 8 : 4);
    add('dark', 'sky', evening && 14, weekend || planning ? 10 : 7);
    add('trout', 'water', inRange(415,930) && (inRange(420,610) ? 19 : 12), morning ? 9 : 4);
    add('birds', 'migration', (inRange(315,605) || inRange(815,1115)) && (inRange(425,525) ? 20 : 16), morning ? 10 : evening ? 6 : 3);
    add('falls', 'trip', inRange(401,1031) && (inRange(415,531) ? 20 : 14), planning ? 10 : 5);
    add('island', 'trip', inRange(415,1015) && 18, planning ? 9 : 5);
    add('drives', 'road', inRange(501,1031) && (inRange(901,1020) ? 18 : 15), weekend || planning ? 9 : 5);
    add('water', 'water', inRange(501,930) && 17, period === 'day' ? 8 : 5);
    add('moon', 'sky', moon && 20, evening ? 10 : 5);
    add('bay', 'ships', inRange(325,1220) && 15, period === 'day' && weekend ? 9 : 5);
    add('beacons', 'trip', inRange(515,1031) && 15, morning || weekend ? 9 : 4);
    add('bands', 'snow', inRange(1101,315) && 15, evening ? 8 : 4);
    return choices;
  }

  function edition(now, bonus = {}, feedback = {}) {
    const at = clock(now);
    const pool = choices(at);
    function ranked(placement) {
      function score(c) {
        return c.points + (bonus[c.id] || 0) + (feedback[placement]?.[c.id] || 0);
      }
      return pool.slice().sort((a, b) => score(b) - score(a));
    }
    // Quiet-day leaders must be a close match for the decision window.
    // A strong past month can still earn a link without monopolizing every daypart.
    const bestFit = Math.max(...pool.map(c => c.points));
    const gap = at.weekday === 4 || at.weekday === 5 ? 2 : 7;
    const lead = ranked('cover').find(c => c.points >= bestFit - gap);
    const links = ranked('pick').filter(c => c.group !== lead.group);
    const used = new Set([lead.group]);
    const picks = [lead.id];
    for (const link of links) {
      if (used.has(link.group)) continue;
      picks.push(link.id);
      used.add(link.group);
      if (picks.length === 3) break;
    }
    // Reserve one link for discovery. Rotate among close seasonal matches
    // on the Michigan date, consistently across visits, without visitor IDs.
    const rest = links.filter(c => !used.has(c.group));
    const timely = rest.filter(c => c.points >= bestFit - 8);
    const last = timely.length > 1 ? timely[(at.day / 86400000) % timely.length] : rest[0];
    picks.push(last.id);
    return { slot: at.slot, picks };
  }

  // An exceptional report takes precedence over the quiet-day ranking. Ordinary
  // activity can earn a related link without a single moving ship owning the cover.
  function select(now, remote, events) {
    const at = clock(now);
    const base = edition(now);
    const eligible = choices(at);
    const valid = remote && remote.slot === base.slot && Array.isArray(remote.picks) &&
      remote.picks.length === 4 && remote.picks.every(id => eligible.some(c => c.id === id));
    const picks = valid ? remote.picks : base.picks;
    const live = events.filter(e => e.until > now).sort((a, b) => b.priority - a.priority);
    const moonNight = at.moon?.offset === 0 && (at.period === 'evening' || at.period === 'day');
    const lead = live[0]?.priority >= 20 ? live[0].id : moonNight ? 'moon' : picks[0];
    const menu = [lead, ...live.map(e => e.id), ...picks, ...base.picks];
    // A promoted lead displaces a pick. Keep one route to a less familiar
    // subject when no additional live story needs that position.
    if (live.length === 1 && lead !== picks[3]) menu.splice(3, 0, picks[3]);
    const group = id => id === 'soo' ? 'ships' : eligible.find(c => c.id === id)?.group || id;
    const used = new Set();
    const ids = menu.filter(id => !used.has(group(id)) && used.add(group(id))).slice(0, 4);
    return { ids, report: live.find(e => e.id === lead) };
  }

  const api = { slugs, clock, choices, edition, select };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.homeEdition = api;
})();
