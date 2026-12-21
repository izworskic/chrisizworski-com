/* Seed shopping notebook. No account, tracking or server writes. */
(function (root) {
  'use strict';
  var KEY = 'ciz:seed-finder:shopping:v1', LIMIT = 40;
  function text(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function url(v) { try { var u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch (_) { return ''; } }
  function id(crop, name) { return JSON.stringify([crop, name]); }
  function quantity(v) { return Number.isInteger(v) && v >= 1 && v <= 99 ? v : 1; }
  function price(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100000 ? Math.round(v * 100) : null; }
  function recentFeed(index) {
    var time=Date.parse(index && index.generatedAt), age=Date.now()-time;
    return Number.isFinite(time)&&age>=-3600000&&age<=14*86400000;
  }
  function optionKey(store, href, label, count) { return JSON.stringify([store, href, label, count]); }
  function options(variety, stores, held) {
    var out = [], seen = new Set();
    (variety && Array.isArray(variety.o) ? variety.o : []).forEach(function (o) {
      if (!o || o.a === 0 || !stores[o.s] || !stores[o.s].ok || !Array.isArray(o.z) || (held && held(o))) return;
      var href = url(o.u);
      if (!href) return;
      o.z.forEach(function (z) {
        if (!Array.isArray(z) || z[3] === 0 || price(z[1]) === null || typeof z[0] !== 'string') return;
        var count = Number.isInteger(z[2]) && z[2] > 0 ? z[2] : null;
        var k = optionKey(o.s, href, z[0], count);
        if (seen.has(k)) return;
        seen.add(k);
        out.push({ key:k, store:o.s, retailer:text(stores[o.s].name || o.s, 120), href:href, label:text(z[0], 150), count:count, cents:price(z[1]), organic:/\borganic\b/i.test(z[0]) || (!!o.o&&!/\bconventional\b/i.test(z[0])), hybrid:!!o.h });
      });
    });
    return out.sort(function (a,b) { return a.cents-b.cents || a.retailer.localeCompare(b.retailer); });
  }
  function clean(raw) {
    var list = [], seen = new Set();
    (Array.isArray(raw) ? raw : []).slice(0,LIMIT).forEach(function (s) {
      if (!s || typeof s.crop !== 'string' || !/^[a-z0-9-]{1,80}$/.test(s.crop) || typeof s.name !== 'string' || !s.name.trim() || s.name.length > 200) return;
      var k = id(s.crop,s.name);
      if (seen.has(k)) return;
      seen.add(k);
      var snap = s.snapshot;
      var snapshot = snap && typeof snap.cents === 'number' && Number.isSafeInteger(snap.cents) && snap.cents >= 0 && snap.cents <= 10000000 && Number.isFinite(Date.parse(snap.at)) && url(snap.href) ?
        { cents:snap.cents, at:snap.at, href:url(snap.href), retailer:text(snap.retailer,120), label:text(snap.label,150) } : null;
      list.push({crop:s.crop,name:s.name,qty:quantity(s.qty),choice:text(s.choice,2000),ordered:s.ordered===true,snapshot:snapshot});
    });
    return list;
  }
  function read(storage) { try { return {items:clean(JSON.parse(storage.getItem(KEY))),ok:true}; } catch (_) { return {items:[],ok:false}; } }
  function write(storage, items) { try { storage.setItem(KEY,JSON.stringify(clean(items))); return true; } catch (_) { return false; } }
  function totals(items, available) {
    var cents=0, missing=0, groups=new Map();
    items.forEach(function(s) {
      if (s.ordered) return;
      var row=available.get(id(s.crop,s.name));
      var chosen=row && row.state==='ready' && row.options.find(function(o){return o.key===s.choice;});
      if (!chosen) { missing++; return; }
      var amount=chosen.cents*quantity(s.qty);
      cents+=amount;
      var g=groups.get(chosen.store)||{retailer:chosen.retailer,cents:0,packs:0};
      g.cents+=amount; g.packs+=quantity(s.qty); groups.set(chosen.store,g);
    });
    return {cents:cents,missing:missing,groups:Array.from(groups.values()).sort(function(a,b){return a.retailer.localeCompare(b.retailer);})};
  }
  function savedChange(s, row) {
    if (!s.choice || !s.snapshot || !row || row.state!=='ready') return null;
    var old; try { old=JSON.parse(s.choice); } catch (_) {return null;}
    if(!Array.isArray(old)||old.length!==4)return null;
    var exact=row.options.find(function(o){return o.key===s.choice;});
    if(exact && exact.cents!==s.snapshot.cents) return {kind:'price',before:s.snapshot.cents,after:exact.cents,at:s.snapshot.at};
    if(exact)return null;
    var same=row.options.filter(function(o){return o.store===old[0]&&o.href===old[1]&&o.label===old[2];});
    if(same.length===1&&same[0].count!==old[3])return {kind:'count',before:old[3],after:same[0].count};
    return {kind:'unconfirmed'};
  }
  function historicalObservation(pair, entry, crop, name, choice) {
    var idx=pair[0],d=pair[1],key;
    try {key=JSON.parse(choice);}catch(_){return null;}
    if(!Array.isArray(key)||key.length!==4||!idx||!d||idx.generatedAt!==entry.observedAt||d.crop!==crop)return null;
    var q=idx.priceQuality;
    if(idx.priceHistorySchema===1&&(!q||q.observedAt!==idx.generatedAt||d.generatedAt!==idx.generatedAt||!Array.isArray(q.heldStores)||!Array.isArray(q.heldPackets)||!Array.isArray(q.quarantinedStores)))return null;
    if(!Array.isArray(idx.stores)||!idx.stores.some(function(s){return s.id===key[0]&&s.ok===true;}))return null;
    if(q&&(q.heldStores.includes(key[0])||q.quarantinedStores.includes(key[0])||q.heldPackets.includes(JSON.stringify(key.slice(0,3)))))return null;
    var v=Array.isArray(d.varieties)&&d.varieties.find(function(x){return x.n===name;});
    if(!v)return null;
    var matches=[];
    (v.o||[]).forEach(function(o){if(o.s!==key[0]||url(o.u)!==key[1])return;(o.z||[]).forEach(function(z){if(z[0]===key[2])matches.push({z:z,available:o.a!==0&&z[3]!==0});});});
    if(matches.length!==1||price(matches[0].z[1])===null)return null;
    var m=matches[0],count=Number.isInteger(m.z[2])&&m.z[2]>0?m.z[2]:null;
    return {at:entry.observedAt,cents:price(m.z[1]),count:count,available:m.available,baseline:idx.priceHistorySchema!==1};
  }
  // Public standard-shipping policies, verified 2026-12-03. No network calls or checkout.
  // Tier limits are inclusive order subtotals in integer cents.
  var ORDER_POLICIES = [
    {id:'baker-creek', name:'Baker Creek', source:'https://www.rareseeds.com/pages/faq', tiers:[[Infinity,0]]},
    {id:'burpee', name:'Burpee', source:'https://www.burpee.com/pages/shipping-information', tiers:[[Infinity,395]]},
    {id:'johnnys', name:"Johnny's", source:'https://www.johnnyseeds.com/customer-support/shipping/shipping-usa.html', tiers:[[3000,850],[5000,1250],[10000,1500],[15000,1900],[20000,2350],[Infinity,0]]},
    {id:'migardener', name:'MIgardener', source:'https://migardener.com/pages/shipping-questions', tiers:[[1998,null],[Infinity,0]]},
    {id:'pinetree', name:'Pinetree Garden Seeds', source:'https://www.superseeds.com/pages/shipping-info', tiers:[[2999,495],[6999,795],[9999,1095],[14999,1395],[Infinity,0]]}
  ];
  var ORDER_CHECKED = '2026-12-03', ORDER_MAX_AGE = 35*86400000;
  var ORDER_CROPS = ['tomato','pepper','cucumber','bean','lettuce','carrot','radish','squash'];
  function standardPacket(o) {
    // Do not estimate bulk/by-weight or non-packet variants, regardless of their price.
    return !!o && o.cents>0 && (o.count===null || o.count<=250) &&
      !/\b(?:bulk|gram|grams|ounce|ounces|oz|pound|pounds|lb|lbs|kg|pelleted|tape|plant|plants)\b/i.test(o.label) &&
      (/\bpacket\b/i.test(o.label) || (o.count!==null && /^\s*\d+\s+(?:organic\s+)?seeds?\s*$/i.test(o.label)));
  }
  function orderComparison(items, available, stores, now) {
    var needed=items.filter(function(s){return !s.ordered;});
    var age=now-Date.parse(ORDER_CHECKED);
    var stale=!Number.isFinite(age)||age < -86400000||age>ORDER_MAX_AGE;
    var rows=ORDER_POLICIES.map(function(policy){
      var r={policy:policy, lines:[], missing:[], cents:0, shipping:null, total:null, reason:''};
      if(!needed.length)return r;
      if(!stores[policy.id] || !stores[policy.id].ok) {r.reason='Retailer prices not confirmed in this harvest.';return r;}
      needed.forEach(function(s){
        var row=available.get(id(s.crop,s.name)), label=s.name+' · '+s.crop.replace(/-/g,' ');
        if(!ORDER_CROPS.includes(s.crop)){r.missing.push(label+': outside this comparison’s crop coverage.');return;}
        if(!row||row.state!=='ready'){r.missing.push(label+': current listings unavailable.');return;}
        var exact=s.choice&&row.options.find(function(o){return o.key===s.choice;});
        if(s.choice&&!standardPacket(exact)){r.missing.push(label+': saved packet needs review.');return;}
        var match=row.options.filter(function(o){
          if(o.store!==policy.id||!standardPacket(o))return false;
          if(!exact)return true;
          if(o.store===exact.store)return o.key===exact.key;
          return exact.count!==null&&o.count===exact.count&&o.organic===exact.organic&&o.hybrid===exact.hybrid;
        }).sort(function(a,b){return a.cents-b.cents || a.key.localeCompare(b.key);})[0];
        if(!match){r.missing.push(label+': '+(exact?'no comparable in-stock packet.':'no eligible in-stock packet.'));return;}
        var qty=quantity(s.qty);
        r.lines.push({name:s.name,qty:qty,pack:match});
        r.cents+=qty*match.cents;
      });
      if(r.missing.length){r.reason='Does not fill the whole list.';return r;}
      if(stale){r.reason='Shipping policy needs rechecking.';return r;}
      var tier=policy.tiers.find(function(t){return r.cents<=t[0];});
      if(!tier||tier[1]===null){r.reason='Shipping is calculated at checkout under $19.99.';return r;}
      r.shipping=tier[1];r.total=r.cents+r.shipping;
      return r;
    });
    rows.sort(function(a,b){return (a.total===null?Infinity:a.total)-(b.total===null?Infinity:b.total)||a.policy.name.localeCompare(b.policy.name);});
    return {needed:needed.length,rows:rows};
  }
  function mount(config) {
    var panel=config.panel, body=panel.querySelector('[data-shopping-body]'), summary=panel.querySelector('[data-shopping-summary]'), note=panel.querySelector('[data-shopping-note]');
    var countEl=panel.querySelector('[data-shopping-count]');
    var storage; try { storage=root.localStorage; } catch (_) {}
    var packRequest=0;
    var saved=read(storage), items=saved.items, storageOK=saved.ok, available=new Map(), feed=null, token=0, changes=new Map();
    function node(tag, value, parent) { var e=document.createElement(tag); if(value!==undefined)e.textContent=value; if(parent)parent.appendChild(e); return e; }
    function button(label, parent, fn) { var b=node('button',label,parent);b.type='button';b.addEventListener('click',fn);return b; }
    function money(c) { return '$'+(c/100).toFixed(2); }
    function date(v) { return new Date(v).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'America/Detroit'}); }
    var orderPanel=node('details');
    orderPanel.hidden=true;
    panel.insertBefore(orderPanel,body);
    var orderHeading=node('summary','Compare one retailer',orderPanel);
    orderHeading.style.cssText='font-weight:700;padding:.65rem 0;min-height:44px';
    node('p','See which store can fill the remaining list. Estimates are for standard shipping, before tax and discounts.',orderPanel);
    var region=node('label',undefined,orderPanel);
    var contiguous=node('input',undefined,region);
    contiguous.type='checkbox';
    region.appendChild(document.createTextNode(' Shipping to the contiguous U.S. (48 states and D.C.)'));
    var orderOutput=node('div',undefined,orderPanel);
    var orderStatus=node('p',undefined,orderOutput);
    orderStatus.setAttribute('role','status');
    var orderRows=node('div',undefined,orderOutput);
    orderRows.setAttribute('data-single-order-results','');
    contiguous.addEventListener('change',renderOrders);
    function renderOrders() {
      var any=items.some(function(s){return !s.ordered;});
      orderPanel.hidden=!any;
      orderRows.textContent='';
      if(!any || !contiguous.checked){orderStatus.textContent='';return;}
      var data=orderComparison(items,available,config.stores,Date.now());
      var ranked=data.rows.filter(function(r){return r.total!==null;});
      orderStatus.textContent=ranked.length?'Lowest estimate shown: '+ranked[0].policy.name+' · '+money(ranked[0].total):'No complete order with verified shipping for this list.';
      node('p','Standard packets only. Check stock and final charges at checkout.',orderRows);
      function group(title, rows) {
        if(!rows.length)return;
        node('h3',title,orderRows);
        rows.forEach(function(r){
          var detail=node('details',undefined,orderRows);
          var heading=node('summary',r.policy.name+(r.total===null?' · Not ranked':' · '+money(r.total)),detail);
          heading.style.cssText='padding:.65rem 0;min-height:44px';
          node('p',r.lines.length+' of '+data.needed+' varieties matched. '+(r.total===null?r.reason:'Seeds '+money(r.cents)+' + standard shipping '+money(r.shipping)+'.'),detail);
          var ul=node('ul',undefined,detail);
          r.lines.forEach(function(line){
            var p=line.pack,li=node('li',line.name+': '+line.qty+' × '+p.label+' ('+(p.count===null?'seed count not stated':p.count+' seeds per pack')+') · '+money(line.qty*p.cents)+' ',ul);
            var link=node('a','View packet',li);link.href=p.href;link.setAttribute('data-seed-retailer','');
          });
          r.missing.forEach(function(m){node('li',m,ul);});
          var src=node('a','Check '+r.policy.name+' shipping policy',detail);src.href=r.policy.source;
        });
      }
      group('Complete estimates',ranked);
      group('Not ranked',data.rows.filter(function(r){return r.total===null;}));
      var method=node('details',undefined,orderRows);
      node('summary','How these estimates work',method).style.cssText='padding:.65rem 0;min-height:44px';
      node('p','Covers tomato, pepper, cucumber, bean, lettuce, carrot, radish and squash packets. Picked packets require the same known seed count and organic/hybrid status at other stores. Without a pick, packet sizes can differ.',method);
      node('p','Shipping policies checked '+ORDER_CHECKED+'. Estimates do not add packets to hit a free-shipping threshold.',method);
    }
    function persist() { storageOK=write(storage,items); }
    function status() { note.textContent=storageOK?'Saved on this browser only. No account or sync.':'Browser storage is unavailable. Your list is temporary; it may be lost on reload.'; }
    function updateSummary() {
      var t=totals(items,available), ordered=items.filter(function(s){return s.ordered;}).length;
      summary.textContent='';
      if(countEl)countEl.textContent=items.length?'('+items.length+')':'';
      node('strong',items.length+' saved '+(items.length===1?'variety':'varieties')+' · '+ordered+' ordered',summary);
      if(items.length && !feed) node('p','Current prices unavailable until the feed loads. Last saved selections are shown below, if available.',summary);
      if(items.length && feed) {
        var planned=items.length-ordered;
        if(planned) node('p',(t.missing===planned?'No confirmed subtotal yet.':(t.missing?'Partial':'Selected')+' seed subtotal: '+money(t.cents))+' '+t.missing+' of '+planned+' unpriced or unavailable. Shipping, tax and discounts excluded.',summary);
        else node('p','All saved varieties marked ordered. No remaining planned purchases.',summary);
        var rises=0,falls=0,review=0,delta=0;
        items.forEach(function(s){if(s.ordered)return;var c=changes.get(id(s.crop,s.name));if(!c)return;if(c.kind==='price'){if(c.after>c.before)rises++;else falls++;delta+=(c.after-c.before)*s.qty;}else review++;});
        if(rises||falls||review)node('p',rises+' price increases, '+falls+' price decreases, '+review+' selections need review. '+(rises||falls?'Comparable selected packs: '+(delta<0?money(-delta)+' less':delta>0?money(delta)+' more':'no net change')+' at your current quantities.':'') ,summary);
        if(t.groups.length) {
          var ul=node('ul',undefined,summary);
          t.groups.forEach(function(g){node('li',g.retailer+': '+g.packs+' packs · '+money(g.cents),ul);});
        }
      }
      status();
      renderOrders();
    }
    function render() {
      panel.hidden=false;
      if(config.onChange)config.onChange(items);
      body.textContent='';
      updateSummary();
      if(!items.length){node('p','Search a variety and choose “Save variety” to start your shopping list.',body);return;}
      items.forEach(function(s, position) {
        var k=id(s.crop,s.name), row=available.get(k), card=node('article',undefined,body);card.className='shopping-item';
        node('h3',s.name+' · '+s.crop.replace(/-/g,' '),card);
        // Keep variety names out of links, analytics and calendar downloads.
        var season = node('a','Follow this variety through harvest',card);
        season.className = 'plant-saved';
        season.href = '/michigan-gardening/?from=seeds#garden-season';
        function rememberSeed() {
          try { sessionStorage.setItem('fvfSeedSelection', k); } catch (_) {}
        }
        season.addEventListener('click',rememberSeed);
        if (s.crop === 'tomato' || s.crop === 'pepper') {
          var crop = s.crop === 'tomato' ? 'tomatoes' : 'peppers';
          var plan = node('a','Plan when to start ' + crop + ' in Michigan',card);
          plan.className = 'plant-saved';
          plan.addEventListener('click',rememberSeed);
          plan.href = '/zone-6a-planting-calendar/?from=seed-finder&crop=' + crop + '#planner';
          plan.setAttribute('data-track-tool','planting-calendar');
          plan.setAttribute('data-placement','saved-seeds');
        }
        var controls=node('div',undefined,card);controls.className='shopping-controls';
        var compare=button('View seed',controls,function(){config.compare(s.crop,s.name,compare);});compare.setAttribute('aria-label','View seed: '+s.name+' ('+(s.crop.replace(/-/g,' '))+')');
        var remove=button('Remove',controls,function(){++packRequest;items=items.filter(function(x){return x!==s;});available.delete(k);changes.delete(k);persist();render();panel.querySelector('summary').focus();});remove.setAttribute('aria-label','Remove '+s.name);
        var qtyLabel=node('label','Packs ',card), qty=node('input',undefined,qtyLabel);qty.type='number';qty.min='1';qty.max='99';qty.step='1';qty.value=s.qty;qty.setAttribute('aria-label','Number of packs for '+s.name);
        qty.addEventListener('change',function(){s.qty=quantity(Number(qty.value));qty.value=s.qty;persist();updateSummary();});
        var orderedLabel=node('label',undefined,card), ordered=node('input',undefined,orderedLabel);ordered.type='checkbox';ordered.checked=s.ordered;orderedLabel.appendChild(document.createTextNode(' Ordered'));ordered.setAttribute('aria-label','Mark '+s.name+' ordered');
        ordered.addEventListener('change',function(){s.ordered=ordered.checked;persist();updateSummary();});
        var detail=node('p',undefined,card);detail.className='shopping-source';
        var linkBox=node('p',undefined,card);
        function showSelection(o) {
          linkBox.textContent='';
          if(o){var a=node('a','Visit '+o.retailer+' listing',linkBox);a.href=o.href;a.target='_blank';a.rel='noopener';a.setAttribute('data-seed-retailer','');}
          else if(s.snapshot){var a=node('a','Last selected retailer (verify listing)',linkBox);a.href=s.snapshot.href;a.target='_blank';a.rel='noopener';a.setAttribute('data-seed-retailer','');}
        }
        function last() {return s.snapshot?' Last saved: '+s.snapshot.retailer+', '+s.snapshot.label+', '+money(s.snapshot.cents)+' per pack on '+date(s.snapshot.at)+'.':'';}
        if(!row || row.state!=='ready'){
          detail.textContent=(row&&row.state==='unavailable'?'No comparable current data for this variety.':row&&row.state==='stale'?'Price feed is stale or undated; excluded from current totals.':!feed?'Current price feed unavailable.':'Checking saved variety prices…')+last();
          showSelection(null);return;
        }
        var label=node('label','Retailer and pack size ',card), select=node('select',undefined,label);select.setAttribute('aria-label','Retailer and pack size for '+s.name);
        var selectedPack=node('p',undefined,card);
        selectedPack.className='shopping-selected-pack';
        selectedPack.id='seed-shopping-selected-pack-'+position;
        selectedPack.setAttribute('data-shopping-selected-pack','');
        selectedPack.setAttribute('aria-live','polite');
        selectedPack.setAttribute('aria-atomic','true');
        select.setAttribute('aria-describedby',selectedPack.id);
        var none=node('option',s.choice?'Previous selection unavailable — choose again':'Choose a retailer and pack',select);none.value='';
        row.options.forEach(function(o){var opt=node('option',o.retailer+' · '+o.label+' · '+money(o.cents)+(o.count?' · '+o.count+' seeds':' · seed count not stated'),select);opt.value=o.key;});
        var chosen=row.options.find(function(o){return o.key===s.choice;});
        select.value=chosen?chosen.key:'';
        if(!row.options.length)select.disabled=true;
        function changeText() {
          var c=changes.get(k);if(!c)return '';
          if(c.kind==='price')return ' Previously '+money(c.before)+' on '+date(c.at)+'.';
          if(c.kind==='count')return ' Packet count changed from '+(c.before===null?'not stated':c.before)+' to '+(c.after===null?'not stated':c.after)+'. Review before choosing again.';
          return ' Previous selection is not confirmed in this harvest; it may be unavailable or under review.';
        }
        function describe(o) {
          selectedPack.textContent='';
          if(o){
            node('strong','Selected pack: ',selectedPack);
            node('span',o.retailer+' · '+o.label,selectedPack).className='shopping-pack-identity';
            node('span',(o.count===null?'Seed count not stated':o.count.toLocaleString('en-US')+' seeds')+' · '+money(o.cents)+' per pack',selectedPack).className='shopping-pack-facts';
          }
          detail.textContent=o?'Price read '+date(feed.generatedAt)+'. '+money(o.cents)+' per pack.'+changeText():(row.options.length?'Choose a listed pack to calculate cost.':'No available packs in participating stores this week.')+last()+changeText();
          showSelection(o);
        }
        describe(chosen);
        var historyButton,historyOutput,historyRequest=0;
        if(config.loadHistory && config.loadHistorical){
          var historyBox=node('div',undefined,card);
          historyButton=button('Recent packet price history',historyBox,function(){
            var selected=s.choice,version=token,request=++historyRequest;
            if(!selected)return;
            historyButton.disabled=true;
            historyOutput.textContent='';
            var output=node('p','Reading archived observations…',historyOutput);
            config.loadHistory().then(function(h){
              if(!h||h.schema!==1||h.currentObservedAt!==feed.generatedAt||!Array.isArray(h.snapshots))throw Error('History unavailable');
              var refs=h.snapshots.slice(-4).reverse();
              return Promise.all(refs.map(function(ref){
                return config.loadHistorical(ref.commit,s.crop).then(function(pair){return {ref:ref,value:historicalObservation(pair,ref,s.crop,s.name,selected)};}).catch(function(){return {ref:ref,value:null};});
              }));
            }).then(function(rows){
              if(version!==token||selected!==s.choice||request!==historyRequest)return;
              output.textContent=rows.length?'Up to four previous weekly observations (not checkout quotes).':'No previous observations archived yet.';
              var list=node('ul',undefined,historyOutput);
              rows.forEach(function(r){var v=r.value;node('li',date(r.ref.observedAt)+': '+(v?money(v.cents)+' per pack, '+(v.count===null?'count not stated':v.count+' seeds')+(v.available?'':' (sold out)')+(v.baseline?' — original unreviewed baseline':''):'Not confirmed; no price assumed'),list);});
            }).catch(function(){if(request!==historyRequest)return;output.textContent='Archived prices unavailable; no historical estimate.';historyButton.disabled=false;});
          });
          historyButton.disabled=!s.choice;
          historyOutput=node('div',undefined,historyBox);
        }
        select.addEventListener('change',function(){
          ++packRequest;
          var o=row.options.find(function(x){return x.key===select.value;});
          s.choice=o?o.key:'';s.snapshot=o?{cents:o.cents,at:feed.generatedAt,retailer:o.retailer,label:o.label,href:o.href}:null;
          changes.delete(k);if(historyButton){++historyRequest;historyOutput.textContent='';historyButton.disabled=!s.choice;}persist();describe(o);updateSummary();if(config.onChange)config.onChange(items);
        });
      });
    }
    function refresh(index) {
      feed=index||null;
      var mine=++token, requested=items.slice();
      if(!feed){available.clear();items.forEach(function(s){available.set(id(s.crop,s.name),{state:'unavailable'});});render();return;}
      if(!recentFeed(feed)){
        available.clear();items.forEach(function(s){available.set(id(s.crop,s.name),{state:'stale'});});render();return;
      }
      return Promise.all(requested.map(function(s){
        var k=id(s.crop,s.name);
        if(!feed.crops.some(function(c){return c.crop===s.crop;}))return Promise.resolve([k,{state:'unavailable'}]);
        return config.loadCrop(s.crop).then(function(d){
          var v=d&&d.crop===s.crop&&Array.isArray(d.varieties)&&d.varieties.find(function(x){return x.n===s.name;});
          return [k,v?{state:'ready',options:options(v,config.stores,config.held)}:{state:'unavailable'}];
        }).catch(function(){return [k,{state:'unavailable'}];});
      })).then(function(rows){
        if(mine!==token)return;
        available=new Map(rows);
        items.forEach(function(s){
          var k=id(s.crop,s.name), row=available.get(k), o=row&&row.options&&row.options.find(function(x){return x.key===s.choice;});
          var change=savedChange(s,row);if(change)changes.set(k,change);
          if(!o)return;
          s.snapshot={cents:o.cents,at:feed.generatedAt,retailer:o.retailer,label:o.label,href:o.href};
        });
        if(items.length)persist();render();
      });
    }
    panel.querySelector('[data-shopping-clear]').addEventListener('click',function(){
      if(!items.length||!root.confirm('Clear all saved seed varieties on this browser?'))return;
      ++token;++packRequest;items=[];available.clear();changes.clear();persist();render();
    });
    function savePack(crop, name, key, replacement) {
      // Revalidate the displayed option against the mounted feed and the current crop.
      // No HTML-provided price, count or URL is trusted for the stored choice.
      var source=feed, mine=++packRequest;
      if(!recentFeed(source)||!source.crops.some(function(c){return c.crop===crop;}))
        return Promise.resolve({status:'unavailable'});
      return config.loadCrop(crop).then(function(d){
        if(mine!==packRequest||source!==feed||!recentFeed(feed)||!d||d.crop!==crop||!Array.isArray(d.varieties)) return {status:'unavailable'};
        var variety=d.varieties.find(function(v){return v.n===name;});
        var ready=options(variety,config.stores,config.held);
        var selected=ready.find(function(o){return o.key===key&&o.count!==null;});
        if(!selected)return {status:'unavailable'};
        var item=items.find(function(s){return s.crop===crop&&s.name===name;});
        if(item&&item.choice===key) return {status:'saved',existing:true};
        if(item&&item.ordered)return {status:'ordered'};
        if(item&&item.choice&&item.choice!==replacement){
          var old=ready.find(function(o){return o.key===item.choice;});
          function packName(o) {
            var count=o.count===null?'':o.count.toLocaleString('en-US');
            var exact=!count||o.label.trim().toLowerCase()===count+' seeds'?o.label:count+'-seed '+o.label;
            return exact+' from '+o.retailer;
          }
          return {status:'replace',previous:item.choice,
            oldPack:old?packName(old):item.snapshot?item.snapshot.label+' from '+item.snapshot.retailer+' (last saved, not rechecked)':'the last saved pack',
            newPack:packName(selected)};
        }
        var added=!item;
        if(added){
          if(items.length>=LIMIT)return {status:'full'};
          item={crop:crop,name:name,qty:1,choice:'',ordered:false,snapshot:null};
          items.push(item);
        }
        item.choice=selected.key;
        item.snapshot={cents:selected.cents,at:source.generatedAt,retailer:selected.retailer,label:selected.label,href:selected.href};
        changes.delete(id(crop,name));
        ++token; // discard any earlier refresh of the just-updated notebook
        available.set(id(crop,name),{state:'ready',options:ready});
        persist();render();refresh(feed);
        return {status:'saved',added:added};
      }).catch(function(){return {status:'unavailable'};});
    }
    if(items.length)panel.open=true;
    render();
    return {savePack:savePack,selectedPack:function(crop,name){
      var savedItem=items.find(function(s){return s.crop===crop&&s.name===name;});
      return savedItem?savedItem.choice:'';
    },has:function(crop,name){return items.some(function(s){return s.crop===crop&&s.name===name;});},add:function(crop,name){
      if(!/^[a-z0-9-]{1,80}$/.test(crop)||typeof name!=='string'||!name.trim()||name.length>200)return false;
      if(!this.has(crop,name)){if(items.length>=LIMIT){note.textContent='Your list holds up to '+LIMIT+' varieties. Remove one to add another.';panel.open=true;return false;}items.push({crop:crop,name:name,qty:1,choice:'',ordered:false,snapshot:null});persist();}
      panel.open=true;render();refresh(feed);return true;
    },refresh:refresh};
  }
  root.SeedShopping={id:id,recentFeed:recentFeed,options:options,clean:clean,read:read,write:write,totals:totals,savedChange:savedChange,historicalObservation:historicalObservation,orderComparison:orderComparison,mount:mount};
})(typeof window==='undefined'?globalThis:window);
