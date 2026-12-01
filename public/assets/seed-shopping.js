/* Seed shopping notebook. No account, tracking or server writes. */
(function (root) {
  'use strict';
  var KEY = 'ciz:seed-finder:shopping:v1', LIMIT = 40;
  function text(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function url(v) { try { var u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch (_) { return ''; } }
  function id(crop, name) { return JSON.stringify([crop, name]); }
  function quantity(v) { return Number.isInteger(v) && v >= 1 && v <= 99 ? v : 1; }
  function price(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100000 ? Math.round(v * 100) : null; }
  function optionKey(store, href, label, count) { return JSON.stringify([store, href, label, count]); }
  function options(variety, stores) {
    var out = [], seen = new Set();
    (variety && Array.isArray(variety.o) ? variety.o : []).forEach(function (o) {
      if (!o || o.a === 0 || !stores[o.s] || !stores[o.s].ok || !Array.isArray(o.z)) return;
      var href = url(o.u);
      if (!href) return;
      o.z.forEach(function (z) {
        if (!Array.isArray(z) || z[3] === 0 || price(z[1]) === null || typeof z[0] !== 'string') return;
        var count = Number.isInteger(z[2]) && z[2] > 0 ? z[2] : null;
        var k = optionKey(o.s, href, z[0], count);
        if (seen.has(k)) return;
        seen.add(k);
        out.push({ key:k, store:o.s, retailer:text(stores[o.s].name || o.s, 120), href:href, label:text(z[0], 150), count:count, cents:price(z[1]) });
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
  function mount(config) {
    var panel=config.panel, body=panel.querySelector('[data-shopping-body]'), summary=panel.querySelector('[data-shopping-summary]'), note=panel.querySelector('[data-shopping-note]');
    var countEl=panel.querySelector('[data-shopping-count]');
    var storage; try { storage=root.localStorage; } catch (_) {}
    var saved=read(storage), items=saved.items, storageOK=saved.ok, available=new Map(), feed=null, token=0, changes=new Map();
    function node(tag, value, parent) { var e=document.createElement(tag); if(value!==undefined)e.textContent=value; if(parent)parent.appendChild(e); return e; }
    function button(label, parent, fn) { var b=node('button',label,parent);b.type='button';b.addEventListener('click',fn);return b; }
    function money(c) { return '$'+(c/100).toFixed(2); }
    function date(v) { return new Date(v).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'America/Detroit'}); }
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
        if(t.groups.length) {
          var ul=node('ul',undefined,summary);
          t.groups.forEach(function(g){node('li',g.retailer+': '+g.packs+' packs · '+money(g.cents),ul);});
        }
      }
      status();
    }
    function render() {
      panel.hidden=false;
      if(config.onChange)config.onChange(items);
      body.textContent='';
      updateSummary();
      if(!items.length){node('p','Search a variety and choose “Save variety” to start your shopping list.',body);return;}
      items.forEach(function(s) {
        var k=id(s.crop,s.name), row=available.get(k), card=node('article',undefined,body);card.className='shopping-item';
        node('h3',s.name+' · '+s.crop.replace(/-/g,' '),card);
        var controls=node('div',undefined,card);controls.className='shopping-controls';
        var compare=button('Compare listings',controls,function(){config.compare(s.name);});compare.setAttribute('aria-label','Compare listings for '+s.name);
        var remove=button('Remove',controls,function(){items=items.filter(function(x){return x!==s;});available.delete(k);changes.delete(k);persist();render();panel.querySelector('summary').focus();});remove.setAttribute('aria-label','Remove '+s.name);
        var qtyLabel=node('label','Packs ',card), qty=node('input',undefined,qtyLabel);qty.type='number';qty.min='1';qty.max='99';qty.step='1';qty.value=s.qty;qty.setAttribute('aria-label','Number of packs for '+s.name);
        qty.addEventListener('change',function(){s.qty=quantity(Number(qty.value));qty.value=s.qty;persist();updateSummary();});
        var orderedLabel=node('label',undefined,card), ordered=node('input',undefined,orderedLabel);ordered.type='checkbox';ordered.checked=s.ordered;orderedLabel.appendChild(document.createTextNode(' Ordered'));ordered.setAttribute('aria-label','Mark '+s.name+' ordered');
        ordered.addEventListener('change',function(){s.ordered=ordered.checked;persist();updateSummary();});
        var detail=node('p',undefined,card);detail.className='shopping-source';
        var linkBox=node('p',undefined,card);
        function showSelection(o) {
          linkBox.textContent='';
          if(o){var a=node('a','Visit '+o.retailer+' listing',linkBox);a.href=o.href;a.target='_blank';a.rel='noopener';}
          else if(s.snapshot){var a=node('a','Last selected retailer (verify listing)',linkBox);a.href=s.snapshot.href;a.target='_blank';a.rel='noopener';}
        }
        function last() {return s.snapshot?' Last saved: '+s.snapshot.retailer+', '+s.snapshot.label+', '+money(s.snapshot.cents)+' per pack on '+date(s.snapshot.at)+'.':'';}
        if(!row || row.state!=='ready'){
          detail.textContent=(row&&row.state==='unavailable'?'No comparable current data for this variety.':row&&row.state==='stale'?'Price feed is stale or undated; excluded from current totals.':!feed?'Current price feed unavailable.':'Checking saved variety prices…')+last();
          showSelection(null);return;
        }
        var label=node('label','Retailer and pack size ',card), select=node('select',undefined,label);select.setAttribute('aria-label','Retailer and pack size for '+s.name);
        var none=node('option',s.choice?'Previous selection unavailable — choose again':'Choose a retailer and pack',select);none.value='';
        row.options.forEach(function(o){var opt=node('option',o.retailer+' · '+o.label+' · '+money(o.cents)+(o.count?' · '+o.count+' seeds':' · seed count not stated'),select);opt.value=o.key;});
        var chosen=row.options.find(function(o){return o.key===s.choice;});
        select.value=chosen?chosen.key:'';
        if(!row.options.length)select.disabled=true;
        function describe(o) {
          detail.textContent=o?'Price read '+date(feed.generatedAt)+'. '+money(o.cents)+' per pack.'+(changes.get(k)||''):(row.options.length?'Choose a listed pack to calculate cost.':'No available packs in participating stores this week.')+last();
          showSelection(o);
        }
        describe(chosen);
        select.addEventListener('change',function(){
          var o=row.options.find(function(x){return x.key===select.value;});
          s.choice=o?o.key:'';s.snapshot=o?{cents:o.cents,at:feed.generatedAt,retailer:o.retailer,label:o.label,href:o.href}:null;
          changes.delete(k);persist();describe(o);updateSummary();
        });
      });
    }
    function refresh(index) {
      feed=index||null;
      var mine=++token, requested=items.slice();
      if(!feed){available.clear();items.forEach(function(s){available.set(id(s.crop,s.name),{state:'unavailable'});});render();return;}
      var time=Date.parse(feed.generatedAt), age=Date.now()-time;
      if(!Number.isFinite(time)||age< -3600000||age>14*86400000){
        available.clear();items.forEach(function(s){available.set(id(s.crop,s.name),{state:'stale'});});render();return;
      }
      return Promise.all(requested.map(function(s){
        var k=id(s.crop,s.name);
        if(!feed.crops.some(function(c){return c.crop===s.crop;}))return Promise.resolve([k,{state:'unavailable'}]);
        return config.loadCrop(s.crop).then(function(d){
          var v=d&&d.crop===s.crop&&Array.isArray(d.varieties)&&d.varieties.find(function(x){return x.n===s.name;});
          return [k,v?{state:'ready',options:options(v,config.stores)}:{state:'unavailable'}];
        }).catch(function(){return [k,{state:'unavailable'}];});
      })).then(function(rows){
        if(mine!==token)return;
        available=new Map(rows);
        items.forEach(function(s){
          var k=id(s.crop,s.name), row=available.get(k), o=row&&row.options&&row.options.find(function(x){return x.key===s.choice;});
          if(!o)return;
          if(s.snapshot&&s.snapshot.cents!==o.cents)changes.set(k,' Previously '+money(s.snapshot.cents)+' on '+date(s.snapshot.at)+'.');
          s.snapshot={cents:o.cents,at:feed.generatedAt,retailer:o.retailer,label:o.label,href:o.href};
        });
        if(items.length)persist();render();
      });
    }
    panel.querySelector('[data-shopping-clear]').addEventListener('click',function(){
      if(!items.length||!root.confirm('Clear all saved seed varieties on this browser?'))return;
      ++token;items=[];available.clear();changes.clear();persist();render();
    });
    if(items.length)panel.open=true;
    render();
    return {has:function(crop,name){return items.some(function(s){return s.crop===crop&&s.name===name;});},add:function(crop,name){
      if(!/^[a-z0-9-]{1,80}$/.test(crop)||typeof name!=='string'||!name.trim()||name.length>200)return false;
      if(!this.has(crop,name)){if(items.length>=LIMIT){note.textContent='Your list holds up to '+LIMIT+' varieties. Remove one to add another.';panel.open=true;return false;}items.push({crop:crop,name:name,qty:1,choice:'',ordered:false,snapshot:null});persist();}
      panel.open=true;render();refresh(feed);return true;
    },refresh:refresh};
  }
  root.SeedShopping={id:id,options:options,clean:clean,read:read,write:write,totals:totals,mount:mount};
})(typeof window==='undefined'?globalThis:window);
