// Seed variety finder: search a variety or crop, compare every store's listing side by side.
// Data is the weekly harvest on the isolated seed-finder-data branch
// (scripts/seed-finder/harvest.mjs, .github/workflows/seed-finder-harvest.yml).
(function () {
  'use strict';
  var DATA = 'https://raw.githubusercontent.com/izworskic/chrisizworski-com/seed-finder-data/seed-finder/';
  var app = document.getElementById('finder');
  if (!app || !window.fetch) return;
  var form = document.getElementById('finder-form');
  var input = document.getElementById('finder-q');
  var list = document.getElementById('finder-names');
  var results = document.getElementById('finder-results');
  var status = document.getElementById('finder-status');
  var indexRecovery = document.getElementById('finder-index-recovery');
  var indexRetry = document.getElementById('finder-retry-index');
  var chips = document.getElementById('finder-crops');
  var popular = document.getElementById('finder-popular');
  var example = document.getElementById('finder-example');
  var packetLedger = document.getElementById('packet-ledger');
  var exampleStatus = document.getElementById('finder-example-status');
  var exampleAction = document.getElementById('finder-example-action');
  var exampleRead = document.getElementById('finder-example-read');
  var exampleLink = document.getElementById('finder-example-compare');
  var exampleOffers = document.getElementById('finder-example-offers');
  var storesEl = document.getElementById('finder-stores');
  var filterEls = Array.prototype.slice.call(document.querySelectorAll('[data-finder-filter]'));
  var index = null;
  var stores = {};
  var cropCache = {};
  // Hydrate a shared query before exposing the input. Later background loads
  // may restore committed results, but must not replace a visitor's draft.
  var initialQuery = new URLSearchParams(location.search).get('q');
  if (initialQuery !== null) input.value = initialQuery.trim();
  // A variety link already answers the crop question. Keep manual browsing unchanged.
  var guideSearch = /\S\s+(tomato|pepper)$/i.test(input.value);
  if (guideSearch) {
    app.closest('main').classList.add('guide-search');
    document.getElementById('finder-tools').open = false;
  }
  if (packetLedger) packetLedger.hidden = !!input.value;
  app.hidden = false;
  var noscript = document.getElementById('finder-fallback');
  if (noscript) noscript.hidden = true;

  // Send fixed interaction labels to the site's existing analytics. Never send
  // a search, variety, listing URL or a frost/planting link's query parameters.
  var journeySource = 'other';
  var journeySources = {
    '/when-to-plant-tomatoes-michigan/': 'tomato-timing',
    '/michigan-frost-dates/': 'frost-dates',
    '/heirloom-tomatoes-michigan/': 'heirloom-guide'
  };
  var journeyReferrer = '';
  try {
    var referrer = new URL(document.referrer);
    if (referrer.origin === location.origin && Object.prototype.hasOwnProperty.call(journeySources, referrer.pathname)) {
      journeySource = journeySources[referrer.pathname];
      journeyReferrer = location.origin + referrer.pathname;
    }
  } catch (_) { /* Referrer absent or unavailable. */ }
  function measureJourney(action) {
    if (typeof window.gtag !== 'function') return;
    try {
      window.gtag('event', action, {
        journey_source: journeySource,
        page_location: location.origin + '/seed-finder/',
        page_referrer: journeyReferrer,
        transport_type: 'beacon'
      });
    } catch (_) { /* Shopping must work when analytics is unavailable. */ }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function money(n) { return '$' + Number(n).toFixed(2); }
  function cents(n) { return n == null ? '' : (n * 100 < 10 ? (n * 100).toFixed(1) : Math.round(n * 100)) + '¢'; }
  function day(iso) { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Detroit' }); }

  function filters() {
    var f = {};
    filterEls.forEach(function (el) { f[el.getAttribute('data-finder-filter')] = el.checked; });
    return f;
  }
  function updateReadCue(state, label) {
    if (!example || !exampleAction || !exampleRead) return;
    example.dataset.read = state;
    exampleAction.textContent = state === 'unavailable' ? 'Why latest prices aren’t available' : 'Check latest Cherokee Purple prices';
    exampleRead.textContent = label;
  }

  function held(o) {
    if (!index || index.priceHistorySchema !== 1) return false;
    var q = index.priceQuality;
    if (!q || q.observedAt !== index.generatedAt || !Array.isArray(q.heldStores) || !Array.isArray(q.heldPackets) || !Array.isArray(q.quarantinedStores)) return true;
    if (q.heldStores.includes(o.s) || q.quarantinedStores.includes(o.s)) return true;
    try {
      var u = new URL(o.u).href;
      return o.z.some(function(z){return q.heldPackets.includes(JSON.stringify([o.s,u,z[0]]));});
    } catch (_) { return true; }
  }
  function keep(o, f) {
    if (held(o)) return false;
    if (f.organic && !o.o) return false;
    if (f.heirloom && !(o.e || o.op)) return false;
    if (f.hybrid && !o.h) return false;
    if (f.instock && o.a === 0) return false;
    if (f.counted && o.ps == null) return false;
    return true;
  }

  function loadCrop(crop) {
    if (cropCache[crop]) return Promise.resolve(cropCache[crop]);
    return fetch(DATA + 'crops/' + encodeURIComponent(crop) + '.json').then(function (r) {
      if (!r.ok) throw new Error('crop ' + r.status);
      return r.json();
    }).then(function (d) { if (index && index.priceHistorySchema === 1 && d.generatedAt !== index.generatedAt) throw new Error('Price observation mismatch'); cropCache[crop] = d; return d; });
  }

  function describePack(label, count, separator) {
    var countLabel=count.toLocaleString('en-US')+' seeds';
    return label.trim().toLowerCase()===countLabel.toLowerCase()?label:label+separator+countLabel;
  }
  function exactOfferButton(option, v, cropId) {
    if (!option || option.count===null) return '';
    var countLabel=option.count.toLocaleString('en-US')+'-seed pack';
    var description=countLabel+' from '+option.retailer;
    var saved=shopping.selectedPack(cropId,v.n)===option.key;
    return '<div class="pack-action"><button type="button" class="save-pack" data-save-pack="' + esc(option.key) + '" data-pack-variety="' + esc(v.n) + '" data-pack-crop="' + esc(cropId) +
      '" data-pack-count-label="'+esc(countLabel)+'" data-pack-description="'+esc(description)+'" aria-label="Save '+esc(description)+'"'+(saved?' hidden':'')+'>Save '+esc(countLabel)+'</button>' +
      '<p class="save-pack-feedback" role="status" tabindex="-1" data-pack-feedback'+(saved?' data-saved-pack-status':'')+'>'+(saved?'Saved '+esc(countLabel)+' on this browser.':'')+'</p>' +
      '<button type="button" class="pack-cancel" data-pack-cancel hidden>Keep saved pack</button><a class="view-saved" href="#seed-shopping"'+(saved?'':' hidden')+' data-pack-notebook>Open saved packets</a></div>';
  }
  function packActionState(button, chosen, note) {
    var action=button.closest('.pack-action'), message=action.querySelector('[data-pack-feedback]');
    var countLabel=button.getAttribute('data-pack-count-label');
    button.hidden=chosen;
    button.textContent='Save '+countLabel;
    button.setAttribute('aria-label','Save '+button.getAttribute('data-pack-description'));
    button.removeAttribute('data-replace-pack');
    action.querySelector('[data-pack-cancel]').hidden=true;
    action.querySelector('[data-pack-notebook]').hidden=!chosen;
    if(chosen)message.setAttribute('data-saved-pack-status','');
    else message.removeAttribute('data-saved-pack-status');
    var text=chosen?'Saved '+countLabel+' on this browser.':note||'';
    if(message.textContent!==text)message.textContent=text;
  }
  function offerRow(o, v, cropId) {
    var eligible=shopping && window.SeedShopping.recentFeed(index) ? window.SeedShopping.options({o:[o]},stores,held) : [];
    function optionFor(z) {
      return z && eligible.find(function(p){return p.label===z[0] && p.count===z[2] && p.cents===Math.round(z[1]*100) && z[3]!==0;});
    }
    var store = stores[o.s] || { name: o.s };
    var tags = [];
    if (o.o) tags.push('Organic');
    if (o.h) tags.push('Hybrid');
    else if (o.e) tags.push('Heirloom');
    else if (o.op) tags.push('Open-pollinated');
    if (o.a === 0) tags.push('Sold out');
    var mainOption=eligible.find(function(p){return p.count===o.sd&&p.cents===Math.round(o.p*100);});
    var mainLabel=mainOption && mainOption.label;
    var sizes = o.z.length > 1 ? '<details><summary>' + o.z.length + ' sizes</summary><ul>' + o.z.map(function (z) {
      return '<li>' + esc(z[0]) + ': ' + money(z[1]) + (z[2] ? ' (' + cents(z[1] / z[2]) + ' per seed)' : '') + (z[3] === 0 ? ', sold out' : '') + (z[0] !== mainLabel || z[2] !== o.sd || z[1] !== o.p ? exactOfferButton(optionFor(z),v,cropId) : '') + '</li>';
    }).join('') + '</ul></details>' : '';
    var smallest = o.z.find(function (z) {
      return z[1] === o.p && (z[2] || 0) === (o.sd || 0) && (o.a === 0 || z[3] !== 0);
    });
    function label(name) { return '<span class="offer-field-label" aria-hidden="true">' + name + '</span>'; }
    return '<tr role="row"' + (o.a === 0 ? ' class="sold"' : '') + '>' +
      '<th scope="row" role="rowheader"><a href="' + esc(o.u) + '" rel="noopener" target="_blank" data-seed-retailer aria-label="' + esc(store.name) + ' retailer listing">' + esc(store.name) + '</a><span class="retailer-action" aria-hidden="true">Retailer listing</span>' + (o.b ? '<span class="brand">' + esc(o.b) + ' packet</span>' : '') + '<span class="listing">' + esc(o.t) + '</span></th>' +
      '<td class="num" role="cell">' + label('Smallest pack') + money(o.p) + (smallest ? '<span class="pack-label">' + esc(smallest[0]) + '</span>' : '') + '</td>' +
      '<td class="num" role="cell">' + label('Seed count') + (o.sd ? Number(o.sd).toLocaleString('en-US') : '<span class="na">not stated</span>') + '</td>' +
      '<td class="num per" role="cell">' + label('Per seed') + (o.ps != null ? cents(o.ps) : '<span class="na">n/a</span>') + (o.bp != null ? '<span class="bulk">' + cents(o.bp) + ' in bulk</span>' : '') + '</td>' +
      '<td class="num" role="cell">' + label('Days') + (o.d ? (o.d[0] === o.d[1] ? o.d[0] : o.d[0] + '–' + o.d[1]) : '<span class="na">not stated</span>') + '</td>' +
      '<td class="offer-extra" role="cell">' + (tags.length || sizes ? label('Options and notes') + tags.join(', ') : '') + exactOfferButton(mainOption,v,cropId) + sizes + '</td></tr>';
  }

  function listingCount(offers) {
    var n = offers.map(function (o) { return o.s; }).filter(function (s, i, a) { return a.indexOf(s) === i; }).length;
    return offers.length === n ? n + (n === 1 ? ' store.' : ' stores.') : offers.length + ' listings from ' + n + ' stores.';
  }
  function hasFreshPrices() {
    var age = Date.now() - Date.parse(index && index.generatedAt);
    return Number.isFinite(age) && age >= 0 && Math.floor(age / 86400000) <= 14;
  }
  function buyableOffers(offers) {
    return offers.filter(function (o) { return o.a !== 0 && Number.isFinite(o.p) && o.p > 0; });
  }
  function packetAnswer(offers) {
    if (!hasFreshPrices()) return '<p class="vsum" data-packet-answer>Older or undated prices are for reference only. Check each store before ordering.</p>';
    var buyable = buyableOffers(offers);
    if (!buyable.length) return '<p class="vsum" data-packet-answer>No packs were reported in stock for these results.</p>';
    var cheapest = buyable.reduce(function (best, o) { return o.p < best.p ? o : best; });
    var counted = buyable.filter(function (o) { return Number.isFinite(o.ps) && o.ps >= 0 && o.sd > 0; });
    var perSeed = counted.reduce(function (best, o) { return !best || o.ps < best.ps ? o : best; }, null);
    function name(o) { return esc((stores[o.s] || { name: o.s }).name); }
    return '<p class="vsum" data-packet-answer><strong>Lowest packet price:</strong> ' + money(cheapest.p) + ' at ' + name(cheapest) + '. ' +
      (perSeed ? '<strong>Lowest per seed:</strong> ' + cents(perSeed.ps) + ' at ' + name(perSeed) + ' (smallest available pack).' : 'No available packet has a stated seed count.') +
      ' From the last store read; shipping and tax not included.</p>';
  }
  function varietyTable(v, cropLabel, f, cropId) {
    var offers = v.o.filter(function (o) { return keep(o, f); });
    if (!offers.length) return '';
    var priced = buyableOffers(offers).filter(function (o) { return Number.isFinite(o.ps); }).map(function (o) { return o.ps; });
    var spread = priced.length > 1 ? 'Price per seed runs from ' + cents(Math.min.apply(null, priced)) + ' to ' + cents(Math.max.apply(null, priced)) + '.' : '';
    return '<section class="variety"><h3>' + esc(v.n) + ' <span class="crop">' + esc(cropLabel) + '</span></h3>' +
      '<div class="compare-decision"><p class="compare-decision-kicker">COMPARE &amp; SAVE</p>' + packetAnswer(offers) +
      (shopping ? '<button type="button" class="save-variety" data-save-crop="' + esc(cropId) + '" data-save-name="' + esc(v.n) + '">' + (shopping.has(cropId, v.n) ? 'Saved to list' : 'Save variety') + '</button>' : '') +
      '</div><p class="vsum">' + listingCount(offers) + ' ' + spread + '</p>' +
      '<div class="tablewrap offer-wrap"><table class="offer-table" role="table" aria-label="Retailer offers for ' + esc(v.n) + '"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Store</th><th scope="col" role="columnheader" class="num">Smallest pack</th><th scope="col" role="columnheader" class="num">Seeds</th><th scope="col" role="columnheader" class="num">Per seed</th><th scope="col" role="columnheader" class="num">Days</th><th scope="col" role="columnheader">Notes</th></tr></thead><tbody role="rowgroup">' +
      offers.map(function(o){return offerRow(o,v,cropId);}).join('') + '</tbody></table></div></section>';
  }

  function cropList(d, f) {
    var rows = d.varieties.map(function (v) {
      var offers = v.o.filter(function (o) { return keep(o, f); });
      if (!offers.length) return null;
      var available = buyableOffers(offers);
      var per = available.filter(function (o) { return Number.isFinite(o.ps); }).map(function (o) { return o.ps; });
      var prices = available.map(function (o) { return o.p; });
      return { v: v, n: new Set(offers.map(function (o) { return o.s; })).size, per: per.length ? Math.min.apply(null, per) : null, lo: prices.length ? Math.min.apply(null, prices) : null, hi: Math.max.apply(null, prices) };
    }).filter(Boolean).sort(function (a, b) { return b.n - a.n || a.v.n.localeCompare(b.v.n); });
    if (!rows.length) return '<p class="none">Nothing matches those filters. Turn one off to see more.</p>';
    var shown = rows.slice(0, 150);
    return '<p class="vsum">' + rows.length.toLocaleString('en-US') + ' ' + esc(d.label.toLowerCase()) + ' varieties across the stores below, most widely sold first. Pick one to compare every listing.</p>' +
      '<div class="tablewrap"><table class="crop-table"><thead><tr><th scope="col">Variety</th><th scope="col" class="num">Stores</th><th scope="col" class="num">Packet price</th><th scope="col" class="num">Lowest per seed</th></tr></thead><tbody>' +
      shown.map(function (r) {
        return '<tr><th scope="row"><a href="?q=' + encodeURIComponent(r.v.n) + '" data-q="' + esc(r.v.n) + '">' + esc(r.v.n) + '</a></th><td class="num">' + r.n + '</td><td class="num">' + (r.lo == null ? '<span class="na">No in-stock pack</span>' : money(r.lo) + (r.hi > r.lo ? '–' + money(r.hi) : '')) + '</td><td class="num">' + (r.per != null ? cents(r.per) : '<span class="na">n/a</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (rows.length > shown.length ? '<p class="vsum">Showing the ' + shown.length + ' most widely sold. Search a name to find any of the rest.</p>' : '');
  }

  // Each search gets a number. A slow response from an earlier search is dropped, so it can
  // never replace the results of the search the visitor made last.
  var generation = 0;
  var retrySearch = null;
  function run(q, push, trigger, exactCrop, preserveDraft) {
    var mine = ++generation;
    retrySearch = null;
    function current() { return mine === generation; }
    function show(html) {
      results.innerHTML = (exactCrop && shopping ? '<button type="button" class="save-variety" data-back-saved>Back to saved seeds</button>' : '') + html;
      if (!trigger || (document.activeElement !== trigger && !results.contains(trigger) && document.activeElement !== document.body)) return;
      var target = results.querySelector('h2, h3, .none');
      if (!target) return;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      (results.querySelector('[data-back-saved]') || target).scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    function failed() {
      if (!current()) return;
      retrySearch = function (button) { run(q, false, button, exactCrop); };
      show('<div class="finder-recovery"><p class="none">The price data did not load for this search.</p><button type="button" class="finder-retry" data-finder-retry-search>Retry this search</button><a href="#finder-stores-heading">Browse retailer websites</a></div>');
    }
    q = String(q || '').trim();
    if (push) {
      var url = q ? '?q=' + encodeURIComponent(q) + (exactCrop ? '&crop=' + encodeURIComponent(exactCrop) : '') : location.pathname;
      if (exactCrop && location.search !== url) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    }
    if (!preserveDraft) input.value = q;
    if (example) example.hidden = !!q;
    if (packetLedger) packetLedger.hidden = !!q;
    if (!index) {
      if (exactCrop) show('<p class="none">Current listings are unavailable. Your saved selection has not changed.</p>');
      return;
    }
    if (!q) {
      results.innerHTML = ''; popular.hidden = false;
      // After an intentional comparison, surface the dated example on return
      // using cached data only. A cold landing never makes a preview request.
      if (example && cropCache.tomato && window.SeedShopping && window.SeedShopping.recentFeed(index)) example.open=true;
      return;
    }
    popular.hidden = true;
    var nq = norm(q);
    var f = filters();
    if (exactCrop) {
      var missing = '<p class="none">This variety is not in the latest price feed. Your saved selection has not changed.</p>';
      if (!Object.prototype.hasOwnProperty.call(index.cropLabels, exactCrop)) { show(missing); return; }
      results.innerHTML = '<p class="loading">Loading saved variety…</p>';
      loadCrop(exactCrop).then(function (d) {
        if (!current()) return;
        var variety = d.varieties.find(function (v) { return v.n === q; });
        show(!variety ? missing : varietyTable(variety, d.label, f, exactCrop) ||
          '<p class="none">No eligible listings match your filters. Turn off filters or check back after the next price update.</p>');
      }).catch(failed);
      return;
    }
    var crop = index.crops.filter(function (c) { return norm(c.label) === nq || c.crop === nq.replace(/ /g, '-') || norm(c.label) + 's' === nq || norm(c.label) === nq.replace(/e?s$/, ''); })[0];
    results.innerHTML = '<p class="loading">Loading…</p>';
    if (crop) {
      loadCrop(crop.crop).then(function (d) { if (current()) show('<h2>' + esc(d.label) + '</h2>' + cropList(d, f)); }).catch(failed);
      return;
    }
    var words = nq.split(' ');
    var qualified = nq.match(/^(.+) (tomato|pepper)$/);
    function exactName(n) {
      return qualified ? n[1] === qualified[2] && norm(n[0]) === qualified[1] : norm(n[0]) === nq;
    }
    var hits = index.names.filter(function (n) {
      var k = norm(n[0] + ' ' + (index.cropLabels[n[1]] || ''));
      return words.every(function (w) { return k.indexOf(w) !== -1; });
    }).sort(function (a, b) { return Number(exactName(b)) - Number(exactName(a)) || b[2] - a[2]; }).slice(0, 12);
    if (!hits.length) { show('<p class="none">No variety matches “' + esc(q) + '” yet. Try a crop such as tomato, or fewer words.</p>'); return; }
    var crops = hits.map(function (h) { return h[1]; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
    Promise.all(crops.map(loadCrop)).then(function () {
      if (!current()) return;
      var matches = hits.map(function (h) {
        var d = cropCache[h[1]];
        var v = d.varieties.filter(function (x) { return x.n === h[0]; })[0];
        return v ? varietyTable(v, d.label, f, h[1]) : '';
      });
      var html;
      if (qualified && exactName(hits[0])) {
        html = matches.shift() || '<p class="none">No listings for this exact variety match your filters. Try clearing a filter.</p>';
        var related = matches.filter(Boolean);
        if (related.length) html += '<details class="related-seeds"><summary>Other varieties with similar names (' + related.length + ')</summary>' + related.join('') + '</details>';
      } else {
        html = matches.join('');
        if (qualified && html) html = '<p class="none">No exact match in this price list. These are similar names.</p>' + html;
      }
      show(html || '<p class="none">Nothing matches those filters. Turn one off to see more.</p>');
    }).catch(failed);
  }

  var shoppingPanel = document.getElementById('seed-shopping');
  var shopping = shoppingPanel && window.SeedShopping ? window.SeedShopping.mount({
    panel: shoppingPanel, stores: stores, loadCrop: loadCrop, held: held,
    loadHistory: function () {
      return fetch(DATA + 'price-history/index.json').then(function(r){if(!r.ok)throw new Error('History unavailable');return r.json();});
    },
    loadHistorical: function (commit,crop) {
      if(!/^[a-f0-9]{40}$/.test(commit)||!/^[a-z0-9-]+$/.test(crop))return Promise.reject(new Error('Invalid history reference'));
      var base='https://raw.githubusercontent.com/izworskic/chrisizworski-com/'+commit+'/seed-finder/';
      return Promise.all(['index.json','crops/'+crop+'.json'].map(function(p){return fetch(base+p).then(function(r){if(!r.ok)throw new Error('Archived data unavailable');return r.json();});}));
    },
    onChange: function (items) {
      Array.prototype.forEach.call(results.querySelectorAll('[data-save-crop][data-save-name]'), function (b) {
        b.textContent = items.some(function (s) { return s.crop === b.getAttribute('data-save-crop') && s.name === b.getAttribute('data-save-name'); }) ? 'Saved to list' : 'Save variety';
      });
      Array.prototype.forEach.call(results.querySelectorAll('[data-save-pack]'), function (b) {
        var chosen=items.some(function(s){return s.crop===b.getAttribute('data-pack-crop') && s.name===b.getAttribute('data-pack-variety') && s.choice===b.getAttribute('data-save-pack');});
        packActionState(b,chosen);
      });
    },
    compare: function (crop, name, button) {
      shoppingPanel.open = false;
      run(name, true, button, crop);
    }
  }) : null;
  if (shopping) results.addEventListener('click', function (e) {
    var cancel=e.target.closest('[data-pack-cancel]');
    if(cancel){
      var cancelled=cancel.closest('.pack-action').querySelector('[data-save-pack]');
      if(cancelled.getAttribute('aria-disabled')==='true')return;
      packActionState(cancelled,false,'Kept the pack already saved.');
      cancelled.focus({preventScroll:true});
      return;
    }
    var exact = e.target.closest('[data-save-pack]');
    if (exact) {
      if(exact.hidden||exact.getAttribute('aria-disabled')==='true')return;
      var hadFocus=document.activeElement===exact;
      var action=exact.closest('.pack-action'), message=action.querySelector('[data-pack-feedback]');
      exact.setAttribute('aria-disabled','true');
      shopping.savePack(exact.getAttribute('data-pack-crop'),exact.getAttribute('data-pack-variety'),exact.getAttribute('data-save-pack'),exact.getAttribute('data-replace-pack')).then(function(receipt){
        if(!exact.isConnected)return;
        exact.removeAttribute('aria-disabled');
        if(receipt.status==='saved'){
          packActionState(exact,true);
          if(hadFocus&&(document.activeElement===exact||document.activeElement===document.body))message.focus({preventScroll:true});
          if(receipt.added)measureJourney('seed_finder_variety_saved');
        } else if(receipt.status==='replace') {
          exact.setAttribute('data-replace-pack',receipt.previous);
          exact.textContent='Replace saved pack';
          exact.setAttribute('aria-label','Replace saved pack with '+exact.getAttribute('data-pack-description'));
          action.querySelector('[data-pack-cancel]').hidden=false;
          message.textContent='Replace '+receipt.oldPack+' with '+receipt.newPack+'? Your pack quantity will stay the same.';
        } else {
          message.textContent=receipt.status==='ordered'?'This variety is marked ordered. Uncheck Ordered in your saved list before changing packs.':receipt.status==='full'?'Your saved list is full. Remove a variety before saving another.':'This exact pack could not be verified in the current read. Nothing was changed.';
        }
      });
      return;
    }
    if (e.target.closest('[data-pack-notebook]')) shoppingPanel.open=true;
    if (e.target.closest('[data-back-saved]')) {
      run('', true);
      shoppingPanel.open = true;
      var summary = shoppingPanel.querySelector('summary');
      summary.focus();
      summary.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      return;
    }
    var b = e.target.closest('[data-save-crop][data-save-name]');
    if (!b) return;
    var crop = b.getAttribute('data-save-crop'), name = b.getAttribute('data-save-name');
    var alreadySaved = shopping.has(crop, name);
    if (!shopping.add(crop, name)) return;
    if (!alreadySaved) measureJourney('seed_finder_variety_saved');
    b.textContent = 'Saved to list';
    shoppingPanel.querySelector('summary').focus();
  });

  form.addEventListener('submit', function (e) { e.preventDefault(); run(input.value, true, document.activeElement); });
  function restoreQuery(initial, preserveDraft) {
    var p = new URLSearchParams(location.search);
    if (initial && !p.has('q')) return;
    if (shopping && (p.get('crop') || (initial && guideSearch))) shoppingPanel.open = false;
    run(p.get('q'), false, null, p.get('crop'), preserveDraft);
  }
  filterEls.forEach(function (el) {
    el.addEventListener('change', function () {
      if (new URLSearchParams(location.search).has('crop')) restoreQuery();
      else run(input.value, false);
    });
  });
  window.addEventListener('popstate', function () {
    restoreQuery();
    if (shopping && !new URLSearchParams(location.search).has('crop')) shoppingPanel.open = true;
  });
  // Listen after bubbling so cancelled clicks never count. The native link
  // still works without analytics, including activation with the keyboard.
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || !e.isTrusted || e.button !== 0) return;
    var origin = e.target;
    var listing = origin && typeof origin.closest === 'function' && origin.closest('a[data-seed-retailer]');
    if (listing && app.contains(listing)) measureJourney('seed_finder_retailer_open');
  });

  app.addEventListener('click', function (e) {
    var retry = e.target.closest('[data-finder-retry-search]');
    if (retry && retrySearch) { retrySearch(retry); return; }
    var a = e.target.closest('[data-q]');
    if (!a) return;
    e.preventDefault();
    run(a.getAttribute('data-q'), true, a);
  });

  function showExample() {
    if (!example || !example.open) return;
    exampleLink.hidden=true;
    exampleOffers.hidden=true;
    exampleOffers.textContent='';
    if (!window.SeedShopping || !window.SeedShopping.recentFeed(index)) {
      exampleStatus.textContent='A current example is not available. You can still search by variety or browse retailer sites.';
      return;
    }
    var source=index;
    var known=source.names.some(function(n){return n[0]==='Cherokee Purple'&&n[1]==='tomato';});
    if (!known) { exampleStatus.textContent='This example variety is not in the latest feed. Try searching for a variety.'; return; }
    exampleStatus.textContent='Reading the example pack…';
    loadCrop('tomato').then(function(d){
      if(source!==index || !example.open)return;
      var variety=d.varieties.find(function(v){return v.n==='Cherokee Purple';});
      var verified=window.SeedShopping.options(variety,stores,held).filter(function(p){
        return p.count!==null&&!/\b(?:approx(?:imately)?|appx|about|avg|average|minimum|min)\b/i.test(p.label);
      });
      var first=verified[0];
      var second=first&&(verified.find(function(p){return p.store!==first.store&&p.count===first.count;})||
        verified.find(function(p){return p.store!==first.store;}));
      if(!first || !window.SeedShopping.recentFeed(index)){
        exampleStatus.textContent='No comparable example pack was reported. Search for a variety instead.';return;
      }
      exampleStatus.textContent='Cherokee Purple tomato · Prices read '+day(source.generatedAt)+'.';
      (second?[first,second]:[first]).forEach(function(pack){
        var row=document.createElement('li'), merchant=document.createElement('strong');
        merchant.textContent=pack.retailer;
        row.appendChild(merchant);
        row.appendChild(document.createTextNode(' · '+describePack(pack.label,pack.count,' · ')+' · '+money(pack.cents/100)+'/pack · '+cents(pack.cents/100/pack.count)+'/seed'));
        exampleOffers.appendChild(row);
      });
      exampleOffers.hidden=false;
      exampleLink.hidden=false;
    }).catch(function(){exampleStatus.textContent='The example did not load. Search again or check retailer sites for current prices.';});
  }
  if (example) example.addEventListener('toggle',showExample);
  var loadingIndex = false;
  function fetchIndex() {
    if (loadingIndex) return;
    loadingIndex = true;
    if (indexRecovery) indexRecovery.hidden = true;
    status.classList.remove('stale');
    status.textContent = 'Loading the latest price read…';
    updateReadCue('loading', 'Checking store read…');
    fetch(DATA + 'index.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    index = d;
    index.cropLabels = {};
    d.crops.forEach(function (c) { index.cropLabels[c.crop] = c.label; });
    d.stores.forEach(function (s) { stores[s.id] = s; });
    var ok = d.stores.filter(function (s) { return s.ok; });
    // Freshness contract: the harvest runs weekly, so data older than 14 days means at least one
    // run failed. Say so instead of presenting old prices as this week's.
    var ageDays = Math.floor((Date.now() - new Date(d.generatedAt).getTime()) / 86400000);
    var stale = ageDays > 14 ? ' These prices are ' + ageDays + ' days old, older than the usual weekly read, so treat them as a rough guide.' : ' Stores change prices often, so check the store before you buy.';
    status.textContent = 'Prices read from ' + ok.length + ' seed stores on ' + day(d.generatedAt) + ': ' + d.names.length.toLocaleString('en-US') + ' varieties of ' + d.crops.length + ' crops.' + stale;
    if (d.priceHistorySchema === 1) {
      var q=d.priceQuality;
      status.textContent += q && q.observedAt===d.generatedAt && Array.isArray(q.heldStores) && Array.isArray(q.heldPackets) && Array.isArray(q.quarantinedStores)
        ? ' Price history is archived. Listings under data-quality review are excluded from comparisons.'
        : ' Price-quality evidence unavailable; current comparisons withheld.';
    }
    var ranked = d.priceHistorySchema !== 1 || (q && q.observedAt===d.generatedAt && Array.isArray(q.heldStores) && Array.isArray(q.heldPackets) && Array.isArray(q.quarantinedStores));
    if (guideSearch && ranked && window.SeedShopping && window.SeedShopping.recentFeed(d)) {
      status.textContent = 'Prices read ' + day(d.generatedAt) + ' from ' + ok.length + ' stores. Check availability at the store.';
    }
    if (ageDays > 14) status.classList.add('stale');
    if (!window.SeedShopping || !window.SeedShopping.recentFeed(d) || !ranked) {
      updateReadCue('unavailable', ranked && Number.isFinite(ageDays) && ageDays > 14 ? 'Older read: '+day(d.generatedAt) : 'No verified recent read');
    } else {
      updateReadCue('available', 'Last read: '+day(d.generatedAt));
    }

    chips.innerHTML = d.crops.slice(0, 16).map(function (c) { return '<button type="button" data-q="' + esc(c.label) + '">' + esc(c.label) + '</button>'; }).join('');
    var top = d.names.slice().sort(function (a, b) { return b[2] - a[2]; }).slice(0, 14);
    popular.innerHTML = '<h2>Sold by the most stores</h2><p class="vsum">The varieties you can compare most widely right now.</p><ul class="pop">' + top.map(function (n) {
      return '<li><a href="?q=' + encodeURIComponent(n[0]) + '" data-q="' + esc(n[0]) + '">' + esc(n[0]) + ' <span>' + esc(index.cropLabels[n[1]]) + ', ' + n[2] + ' stores</span></a></li>';
    }).join('') + '</ul>';
    list.innerHTML = d.names.filter(function (n) { return n[2] > 1; }).slice(0, 3000).map(function (n) { return '<option value="' + esc(n[0]) + '">'; }).join('');
    storesEl.innerHTML = d.stores.map(function (s) {
      return '<li><a href="' + esc(s.site) + '" rel="noopener" target="_blank">' + esc(s.name) + '</a>' + (s.state ? ' (' + esc(s.state) + ')' : '') + ': ' + (s.ok ? s.offers.toLocaleString('en-US') + ' seed listings' : 'not checked in this update') + '</li>';
    }).join('');
    if (shopping) shopping.refresh(d);
    if (example && example.open) showExample();
    restoreQuery(true, true);
    }).catch(function () {
      status.textContent = 'The price data did not load. Check retailer websites for current prices.';
      updateReadCue('unavailable', 'Store read unavailable');
      status.classList.add('stale');
      if (indexRecovery) indexRecovery.hidden = false;
      if (shopping) shopping.refresh(null);
      restoreQuery(true, true);
    }).finally(function () { loadingIndex = false; });
  }
  if (indexRetry) indexRetry.addEventListener('click', function () {
    input.focus({ preventScroll: true });
    fetchIndex();
  });
  fetchIndex();
})();
