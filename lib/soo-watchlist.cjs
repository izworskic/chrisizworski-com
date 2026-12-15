((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SooWatchlist = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const POPULAR_FREIGHTERS = [
    'PAUL R. TREGURTHA',
    'EDWIN H. GOTT',
    'EDGAR B. SPEER',
    'BURNS HARBOR',
    'STEWART J. CORT',
    'ARTHUR M. ANDERSON',
    'JAMES R. BARKER',
    'MARK W. BARKER',
  ];

  function normalizeShipName(name) {
    return String(name || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 64);
  }

  function matchWatchedShips(watchedList, liveVesselTexts) {
    const watched = (Array.isArray(watchedList) ? watchedList : [])
      .map((x) => normalizeShipName(typeof x === 'string' ? x : x?.id))
      .filter(Boolean);
    const live = (Array.isArray(liveVesselTexts) ? liveVesselTexts : [])
      .map((t) => String(t || '').trim())
      .filter(Boolean);

    const matches = [];
    for (const ship of watched) {
      const hit = live.find((line) => line.toUpperCase().includes(ship));
      if (hit) matches.push({ ship, line: hit });
    }
    return matches;
  }

  return {
    POPULAR_FREIGHTERS,
    normalizeShipName,
    matchWatchedShips,
  };
});
