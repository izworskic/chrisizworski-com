// The normal operating calendar in 33 CFR 207.440(u) is a planning reference.
// The Corps can change it. A date alone never confirms a transit or gate status.
(function (root) {
  'use strict';
  var TZ = 'America/Detroit';
  // ---- time in Sault Ste. Marie ----
  var partsFormat = null;
  function zonedParts(ms) {
    if (!partsFormat) {
      partsFormat = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'
      });
    }
    var out = {};
    partsFormat.formatToParts(new Date(ms)).forEach(function (p) { if (p.type !== 'literal') out[p.type] = Number(p.value); });
    if (out.hour === 24) out.hour = 0;
    return { y: out.year, mo: out.month, d: out.day, h: out.hour, mi: out.minute };
  }
  // The instant at a Sault Ste. Marie wall-clock time.
  function zonedInstant(y, mo, d, h, mi) {
    var guess = Date.UTC(y, mo - 1, d, h, mi || 0);
    for (var i = 0; i < 2; i++) {
      var p = zonedParts(guess);
      var wall = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi);
      guess += Date.UTC(y, mo - 1, d, h, mi || 0) - wall;
    }
    return guess;
  }

  function navigationSeason(ms) {
    var p = zonedParts(ms);
    var md = p.mo * 100 + p.d;
    var open = md >= 325 || md <= 115;
    var year = md > 325 ? p.y + 1 : p.y;
    // Count local calendar dates, avoiding half-day rounding and DST shifts.
    var target = !open || md === 325 ? Date.UTC(year, 2, 25) : Date.UTC(year, 0, 15);
    return {
      open: open, winterYear: year, closingDay: md === 115, openingDay: md === 325,
      reopens: open ? null : zonedInstant(year, 3, 25, 0, 0),
      days: (target - Date.UTC(p.y, p.mo - 1, p.d)) / 86400000
    };
  }

  function expand() {
    var details = document.getElementById('liveStrip');
    if (details) {
      details.open = true;
      details.querySelector('summary').focus({preventScroll:true});
    }
  }

  var shownDay, lastOpen;
  function render(ms) {
    var day = new Date(ms).toLocaleDateString('en-US', { timeZone: TZ, weekday:'long', month:'long', day:'numeric', year:'numeric' });
    if (day === shownDay) return;
    shownDay = day;
    var season = navigationSeason(ms);
    if (lastOpen !== undefined && lastOpen !== season.open) root.SooAis?.seasonChanged?.();
    lastOpen = season.open;
    var year = season.winterYear;
    var target = season.open && !season.openingDay ? 'closing' : 'reopening';
    document.getElementById('sooScheduleDate').textContent = 'Today · ' + day + ' · Sault Ste. Marie time';
    document.getElementById('sooWinterYear').textContent = ' ' + year;
    document.getElementById('sooSeasonDistance').textContent = season.days === 0
      ? 'Today is the usual ' + target + ' date.'
      : season.days + (season.days === 1 ? ' day' : ' days') + ' until the usual ' + target + ' date.';
  }

  var api = { TZ: TZ, zonedParts: zonedParts, zonedInstant: zonedInstant, navigationSeason: navigationSeason, render:render, expand:expand };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.SooSeason = api;
    render(Date.now());
  }
})(typeof window !== 'undefined' ? window : globalThis);
