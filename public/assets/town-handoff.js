// Stateful Town Handoff: carries the visitor's active U.S. town across
// national town-lookup tools via ?q= (and Michigan towns to ?town=) without
// requiring re-entry or sending any place text to analytics.
(function () {
  'use strict';

  var US_STATES = {
    AL:1,AK:1,AZ:1,AR:1,CA:1,CO:1,CT:1,DE:1,FL:1,GA:1,HI:1,ID:1,IL:1,IN:1,IA:1,KS:1,KY:1,LA:1,ME:1,MD:1,
    MA:1,MI:1,MN:1,MS:1,MO:1,MT:1,NE:1,NV:1,NH:1,NJ:1,NM:1,NY:1,NC:1,ND:1,OH:1,OK:1,OR:1,PA:1,RI:1,SC:1,
    SD:1,TN:1,TX:1,UT:1,VT:1,VA:1,WA:1,WV:1,WI:1,WY:1,DC:1
  };

  var PAGES = {
    'snow-storm-timeline': {
      placeId: 'stPlaceName',
      metaId: 'stMeta',
      targets: ['black-ice-tonight', 'snow-day-calculator', 'michigan-snow-totals', 'days-getting-longer']
    },
    'black-ice-tonight': {
      placeId: 'biPlaceName',
      metaId: 'biMeta',
      targets: ['snow-storm-timeline', 'snow-day-calculator', 'michigan-snow-totals', 'days-getting-longer']
    },
    'snow-day-calculator': {
      placeId: 'sdPlaceName',
      metaId: 'sdMeta',
      targets: ['snow-storm-timeline', 'black-ice-tonight', 'michigan-snow-totals', 'days-getting-longer']
    },
    'days-getting-longer': {
      placeId: 'dlPlaceName',
      metaId: 'dlMeta',
      targets: ['snow-storm-timeline', 'black-ice-tonight', 'snow-day-calculator', 'wildfire-smoke-trail-air-quality']
    },
    'wildfire-smoke-trail-air-quality': {
      placeId: 'wfPlaceName',
      metaId: 'wfMeta',
      targets: ['days-getting-longer', 'snow-storm-timeline', 'black-ice-tonight']
    }
  };

  var CATALOG = {
    'snow-storm-timeline': { path: '/snow-storm-timeline/', label: 'When will it snow?', param: 'q', usOnly: true },
    'black-ice-tonight': { path: '/black-ice-tonight/', label: 'Black ice tonight', param: 'q', usOnly: true },
    'snow-day-calculator': { path: '/snow-day-calculator/', label: 'Snow day odds', param: 'q', usOnly: true },
    'days-getting-longer': { path: '/days-getting-longer/', label: 'Days getting longer', param: 'q', usOnly: false },
    'wildfire-smoke-trail-air-quality': { path: '/wildfire-smoke-trail-air-quality/', label: 'Wildfire smoke', param: 'q', usOnly: true },
    'michigan-snow-totals': { path: '/michigan-snow-totals/', label: 'Michigan snow totals', param: 'town', miOnly: true }
  };

  function parsePlace(raw) {
    var clean = String(raw || '').replace(/\s*\([^)]*\)\s*$/g, '').trim();
    if (!clean || /^your location$/i.test(clean)) return null;
    if (/^\d{5}$/.test(clean)) return { label: clean, query: clean, isUS: true, isMI: false, townOnly: clean };
    var m = clean.match(/^(.+?),\s*([A-Z]{2})(?:\s*\/\s*[A-Z]{2})?$/);
    if (m && US_STATES[m[2]]) {
      var town = m[1].trim();
      var st = m[2];
      var q = town + ', ' + st;
      return { label: q, query: q, isUS: true, isMI: st === 'MI', townOnly: town };
    }
    return { label: clean, query: clean, isUS: false, isMI: false, townOnly: clean };
  }

  function buildHref(targetKey, place) {
    var item = CATALOG[targetKey];
    if (!item || !place) return null;
    if (item.miOnly && !place.isMI) return null;
    if (item.usOnly && !place.isUS) return null;
    var val = item.param === 'town' ? place.townOnly : place.query;
    return item.path + '?' + item.param + '=' + encodeURIComponent(val);
  }

  function trackHandoff(fromTool, toTool, placement) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'tool_open', {
          from_tool: fromTool,
          to_tool: toTool,
          placement: placement || 'stateful_handoff'
        });
      }
    } catch (e) { /* analytics off */ }
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { parsePlace: parsePlace, buildHref: buildHref, PAGES: PAGES, CATALOG: CATALOG };
    return;
  }

  function currentSlug() {
    var p = String(location.pathname || '').replace(/^\/+|\/+$/g, '');
    return PAGES[p] ? p : null;
  }

  function injectStyle() {
    if (document.getElementById('cizTownHandoffCss')) return;
    var s = document.createElement('style');
    s.id = 'cizTownHandoffCss';
    s.textContent = '.ciz-handoff{margin:.9rem 0 .2rem;padding:.65rem .8rem;border-radius:10px;background:#f4f7f9;font-size:.93rem;line-height:1.55}'
      + '.ciz-handoff strong{font-weight:600;margin-right:.35rem}'
      + '.ciz-handoff a{font-weight:600;white-space:nowrap}'
      + '.ciz-handoff span.sep{color:#6b7a86;margin:0 .4rem}';
    document.head.appendChild(s);
  }

  function init() {
    var slug = currentSlug();
    if (!slug) return;
    var cfg = PAGES[slug];
    var placeEl = document.getElementById(cfg.placeId);
    var metaEl = document.getElementById(cfg.metaId);
    if (!placeEl || !metaEl) return;

    injectStyle();
    var bar = document.createElement('nav');
    bar.className = 'ciz-handoff';
    bar.id = 'cizTownHandoff';
    bar.setAttribute('aria-label', 'Check this same town in other tools');
    bar.hidden = true;
    metaEl.parentNode.insertBefore(bar, metaEl);

    function syncRelatedLinks(place) {
      var relLinks = document.querySelectorAll('section[class$="-related"] a[href^="/"]');
      Array.prototype.forEach.call(relLinks, function (a) {
        var base = a.getAttribute('data-base-href') || a.getAttribute('href').split('?')[0];
        a.setAttribute('data-base-href', base);
        var matchKey = null;
        for (var k in CATALOG) {
          if (CATALOG[k].path === base) { matchKey = k; break; }
        }
        if (!matchKey) return;
        var nextHref = buildHref(matchKey, place);
        a.setAttribute('href', nextHref || base);
        if (!a.getAttribute('data-handoff-bound')) {
          a.setAttribute('data-handoff-bound', '1');
          a.addEventListener('click', function () { trackHandoff(slug, matchKey, 'related_list'); });
        }
      });
    }

    function update() {
      var place = parsePlace(placeEl.textContent);
      syncRelatedLinks(place);
      if (!place) { bar.hidden = true; return; }

      var items = [];
      cfg.targets.forEach(function (k) {
        var href = buildHref(k, place);
        if (href) items.push({ key: k, label: CATALOG[k].label, href: href });
      });

      if (!items.length) { bar.hidden = true; return; }

      bar.innerHTML = '';
      var lead = document.createElement('strong');
      lead.textContent = 'Also for ' + place.label + ':';
      bar.appendChild(lead);

      items.forEach(function (it, idx) {
        if (idx > 0) {
          var sep = document.createElement('span');
          sep.className = 'sep';
          sep.setAttribute('aria-hidden', 'true');
          sep.textContent = '\u00b7';
          bar.appendChild(sep);
        }
        var a = document.createElement('a');
        a.href = it.href;
        a.textContent = it.label;
        a.addEventListener('click', function () { trackHandoff(slug, it.key, 'stateful_handoff'); });
        bar.appendChild(a);
      });
      bar.hidden = false;
    }

    var obs = new MutationObserver(update);
    obs.observe(placeEl, { childList: true, characterData: true, subtree: true });
    update();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
