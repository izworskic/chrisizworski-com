/* Shared Michigan calendar. Only editorial IDs cross the network. The browser can
 * make a complete edition from the clock and public reports alone. */
(function () {
  'use strict';
  const local = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23'
  });
  function clock(now) {
    const p = Object.fromEntries(local.formatToParts(now).map(k => [k.type, k.value]));
    const weekday = new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay();
    const hour = +p.hour;
    const period = hour < 5 ? 'late' : hour < 11 ? 'morning' : hour < 17 ? 'day' : 'evening';
    return { md: +p.month * 100 + +p.day, weekday, period,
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
  };

  // Calendar points (up to 20) and time-of-week points (up to 10).
  // Off-season tools are excluded before any popularity or commercial input.
  function choices({ md, weekday, period }) {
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
    return choices;
  }

  function edition(now, bonus = {}) {
    const at = clock(now);
    const ranked = choices(at).sort((a, b) =>
      (b.points + (bonus[b.id] || 0)) - (a.points + (bonus[a.id] || 0)));
    // Quiet-day leaders must be a close match for the decision window.
    // A strong past month can still earn a link without monopolizing every daypart.
    const bestFit = Math.max(...ranked.map(c => c.points));
    const gap = at.weekday === 4 || at.weekday === 5 ? 2 : 7;
    const index = ranked.findIndex(c => c.points >= bestFit - gap);
    ranked.unshift(...ranked.splice(index, 1));
    // Give each link a distinct job, even when several ports are popular.
    const used = new Set();
    const picks = ranked.filter(c => !used.has(c.group) && used.add(c.group)).slice(0, 4).map(c => c.id);
    return { slot: at.slot, picks };
  }

  // An exceptional report takes precedence over the quiet-day ranking. Ordinary
  // activity can earn a related link without a single moving ship owning the cover.
  function select(now, remote, events) {
    const base = edition(now);
    const eligible = choices(clock(now));
    const valid = remote && remote.slot === base.slot && Array.isArray(remote.picks) &&
      remote.picks.length === 4 && remote.picks.every(id => eligible.some(c => c.id === id));
    const picks = valid ? remote.picks : base.picks;
    const live = events.filter(e => e.until > now).sort((a, b) => b.priority - a.priority);
    const lead = live[0]?.priority >= 20 ? live[0].id : picks[0];
    const menu = [lead, ...live.map(e => e.id), ...picks, ...base.picks];
    const group = id => id === 'soo' ? 'ships' : eligible.find(c => c.id === id)?.group || id;
    const used = new Set();
    const ids = menu.filter(id => !used.has(group(id)) && used.add(group(id))).slice(0, 4);
    return { ids, report: live.find(e => e.id === lead) };
  }

  const api = { slugs, clock, choices, edition, select };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.homeEdition = api;
})();
