/* One selected packet or planting. The field journal owns actual observations.
   Plan dates use the same cautious station and spring rules as My Garden. */
(function () {
  'use strict';
  const get = id => document.getElementById(id);
  const E = window.PlantNow, K = window.GardenKit, h = K.h;
  const crops = new Map(E.CROPS.map(c => [c.id, c]));
  // Do not equate the broad seed categories "bean", "corn" or "onion" with
  // snap beans, sweet corn or onion sets. Unmatched packets still get a journal.
  const aliases = new Map(Object.entries({
    tomato:'tomatoes', pepper:'peppers', cucumber:'cucumbers', pea:'peas',
    carrot:'carrots', beet:'beets', radish:'radishes', turnip:'turnips',
    sunflower:'sunflowers', zinnia:'zinnias', marigold:'marigolds',
    'sweet-pea':'sweet-peas', nasturtium:'nasturtiums', snapdragon:'snapdragons',
    petunia:'petunias', 'morning-glory':'morning-glories'
  }));
  const hosts = new Map(Object.entries({
    tomatoes:'tomatoes', squash:'squash', zucchini:'squash', 'winter-squash':'squash',
    cucumbers:'cucumbers', melon:'cucumbers', beans:'beans', lettuce:'lettuce',
    eggplant:'eggplant', potatoes:'potatoes', 'sweet-corn':'corn',
    broccoli:'brassicas', cabbage:'brassicas', kale:'brassicas'
  }));
  const photos = {
    seeds:'garden-notebook/seed-packets.webp', plant:'garden-notebook/seedlings.webp',
    tend:'garden-notebook/garden-beds.webp', harvest:'garden/chris-izworski-fresh-harvested-tomatoes.jpg'
  };
  const date = iso => new Intl.DateTimeFormat('en-US', { month:'short', day:'numeric', year:'numeric', timeZone:'UTC' }).format(new Date(iso+'T12:00Z'));
  const plus = (iso, days) => new Date(Date.parse(iso+'T00:00Z') + days*86400000).toISOString().slice(0,10);
  const text = s => h('p', null, s);
  function saved(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function button(label, action) {
    const b = h('button', {type:'button'}, label);
    b.addEventListener('click', action);
    return b;
  }
  const link = (label, href) => h('a', {href}, label);
  const focusKey = 'fvfSeasonFocusV1';
  function mount({today, query, apply}) {
    const book = get('sp-book'), picker = get('sp-crop'), placeInput = get('sp-place');
    const nav = Array.from(book.querySelectorAll('[data-step]'));
    const status = get('sp-status'), actions = get('sp-actions'), extra = get('sp-extra');
    const month = Number(today.iso.slice(5,7)), winter = month === 12 || month <= 2;
    const origin = query.get('from'), incoming = origin === 'seeds' || origin === 'calendar';
    const target = origin==='calendar' ? query.get('seasonCrop') : null;
    const last = saved(focusKey);
    for (const img of document.querySelectorAll('#garden-season img')) {
      const frame = img.id==='sp-photo' ? img : (img.parentElement || img);
      const check = () => {frame.hidden=img.complete && !img.naturalWidth;};
      img.addEventListener('error',check);
      img.addEventListener('load',check);
      check();
    }
    let step = origin === 'calendar' ? 'plant' : origin === 'seeds' || winter ? 'seeds' :
      month < 6 ? 'plant' : month < 9 ? 'tend' : 'harvest';
    let place, journal, rows = [], selection, initial = true, incomingKey;
    if (incoming) {
      try { incomingKey = sessionStorage.getItem('fvfSeedSelection'); sessionStorage.removeItem('fvfSeedSelection'); } catch {}
    }
    function remember() {
      try { localStorage.setItem(focusKey, selection.key); }
      catch { status.textContent = 'Browser storage unavailable. Your choice lasts for this page only.'; }
    }
    function buildPicker(preferred) {
      const shop = window.SeedShopping;
      let list;
      try { list = shop?.read(localStorage); } catch {}
      const seeds = (list?.items || []).map(item => {
        const crop = item.crop === 'onion' ? null : crops.get(aliases.get(item.crop) || item.crop);
        return {key:'seed:'+shop.id(item.crop,item.name), label:item.name+' · '+item.crop.replace(/-/g,' '), crop, item};
      });
      const beds = (journal?.plantings || []).slice().reverse().map(p => {
        // A label can suggest guidance only. All reads and writes use the planting ID.
        const crop = seeds.find(s => s.label === p.crop)?.crop || E.CROPS.find(c => c.name === p.crop);
        return {key:'bed:'+p.id, label:p.crop+' · '+p.bed+' · '+date(p.date), crop, bed:p};
      });
      let mine = [];
      try { const ids=JSON.parse(saved('michiganGardenCropsV1')); if (Array.isArray(ids)) mine=ids; } catch {}
      const all = E.CROPS.map(crop => ({key:'crop:'+crop.id, label:crop.name, crop})).sort((a,b) => a.label.localeCompare(b.label));
      const groups = [['My saved seeds', seeds], ['Field journal', beds], ['My garden', all.filter(r => mine.includes(r.crop.id))],
        ['Plan a crop', all.filter(r => !mine.includes(r.crop.id))]];
      rows = [];
      picker.replaceChildren();
      for (const [label, choices] of groups) {
        if (!choices.length) continue;
        picker.append(h('optgroup', {label}, choices.map(row => h('option', {value:String(rows.push(row)-1)}, row.label))));
      }
      const find = key => rows.find(r => r.key === key);
      const handoff = seeds.find(s => s.key === 'seed:'+incomingKey && (origin !== 'calendar' || s.crop?.id === target));
      const requested = target && (seeds.find(s => s.crop?.id === target) || find('crop:'+target));
      const current = beds.find(r => !r.bed.productivity?.complete && r.bed.date.slice(0,4) === today.iso.slice(0,4));
      selection = find(preferred) || (initial && incoming && handoff) || (initial && target && requested) ||
        (initial && !incoming && find(last)) || (!winter && !incoming && current) ||
        seeds[0] || groups[2][1][0] || beds[0] || find('crop:tomatoes');
      picker.value = String(rows.indexOf(selection));
      if (initial && incoming && (handoff || requested)) remember();
      if (initial && incoming && !handoff) status.textContent = 'Choose your variety above. Only seeds saved in this browser are listed.';
      if (!list?.ok) status.textContent = 'Saved seeds unavailable. You can still explore crop guidance.';
      initial = false;
      paint();
    }
    function show(next) {
      step = next;
      paint();
      nav.find(b => b.getAttribute('data-step') === step)?.focus();
    }
    nav.forEach(b => b.addEventListener('click', () => show(b.getAttribute('data-step'))));
    picker.addEventListener('change', () => {
      selection = rows[Number(picker.value)];
      status.textContent = '';
      remember();
      paint();
    });
    function locationOpen(open) {
      get('sp-location').hidden = !open;
      get('sp-error').textContent = '';
      get('sp-change').setAttribute('aria-expanded', String(open));
      if (open) { placeInput.value = place.zip || place.label; placeInput.focus(); placeInput.select(); }
      else get('sp-change').focus();
    }
    get('sp-change').addEventListener('click', () => locationOpen(get('sp-location').hidden));
    get('sp-location').addEventListener('submit', event => {
      event.preventDefault();
      if (!apply(placeInput.value.trim())) {
        get('sp-error').textContent = 'Choose a Michigan town or ZIP. Dates below still use '+place.station.n+'.';
        return;
      }
      locationOpen(false);
    });
    // Only the visitor's explicit packet count is stored. No guessed maturity
    // or reported planting is written from a calendar reference.
    function packetKey() { return 'fvfPacketDaysV1:'+selection.key; }
    function packetForm(outdoor, fall) {
      const key = packetKey();
      let previous = saved(key);
      const direct = outdoor.kind === 'sow';
      const field = h('input',{id:'sp-days',type:'number',min:1,max:365,step:1,inputmode:'numeric',placeholder:'e.g. 75'});
      const result = h('p',{role:'status',class:'sp-result'});
      const form = h('form',{class:'sp-packet'},h('label',{for:'sp-days'},'Packet days from '+(direct?'sowing':'transplant'),field),
        h('button',{type:'submit'},'Check timing'),result);
      function check(save) {
        const n = Number(field.value);
        if (field.value && (!Number.isInteger(n) || n < 1 || n > 365)) return;
        if (n) {
          const when = plus(outdoor.fromISO, n);
          const gap = fall && Math.round((Date.parse(fall)-Date.parse(when))/86400000);
          const context = !fall ? 'No typical fall frost date for this station.' :
            gap === 0 ? 'That matches the typical first fall frost.' :
            Math.abs(gap)+' day'+(Math.abs(gap)===1?'':'s')+' '+(gap>0?'before':'after')+' the typical first fall frost ('+date(fall)+').';
          result.textContent = 'If you '+(direct?'sow':'transplant')+' on '+date(outdoor.fromISO)+', day '+n+' falls on '+date(when)+'. '+context+' Actual harvest can vary.';
        } else result.textContent = 'Only use days counted from '+(direct?'outdoor sowing.':'transplanting.');
        if (!save) return;
        try {
          if (localStorage.getItem(key)!==previous) { result.textContent += ' Another tab changed these days. Reload to see them.'; return; }
          if (n) localStorage.setItem(key, String(n)); else localStorage.removeItem(key);
          previous = n ? String(n) : null;
          result.textContent += n ? ' Days saved in this browser.' : ' Saved days cleared.';
        } catch { result.textContent += ' Could not save in this browser.'; }
      }
      if (/^\d{1,3}$/.test(previous) && +previous>0 && +previous<=365) field.value=previous;
      field.addEventListener('input', () => { result.textContent=''; });
      form.addEventListener('submit', event => { event.preventDefault(); check(true); });
      check(false);
      extra.append(form);
    }
    // A tray start is distinct from a transplant. Never use it as the field
    // journal date or as day one for packet days counted from transplant.
    function trayDate(year) {
      const value = saved('fvfTrayV1:'+year+':'+selection.key);
      return /^\d{4}-\d{2}-\d{2}$/.test(value) && value.startsWith(year+'-') && value<=E.detroitToday().iso &&
        Number.isFinite(Date.parse(value)) && plus(value,0)===value ? value : null;
    }
    function tray(year) {
      const key = 'fvfTrayV1:'+year+':'+selection.key;
      const max = E.detroitToday().iso;
      let previous = saved(key);
      if (max.slice(0,4)<year) return;
      const field = h('input',{type:'date',id:'sp-sown',min:year+'-01-01',max});
      field.value=trayDate(year) || '';
      const summary = h('summary',null,field.value?'Started indoors '+date(field.value):'Already started indoors?');
      const result = h('p',{role:'status'},'Record the actual tray date here. Record the outdoor planting separately.');
      const form = h('form',{class:'sp-packet'},h('label',{for:'sp-sown'},'Indoor sowing date',field),h('button',{type:'submit'},'Save date'),result);
      form.addEventListener('submit',event=>{
        event.preventDefault();
        if (field.value && !field.checkValidity()) {result.textContent='Choose an actual sowing date for '+year+'.';return;}
        try {
          if (localStorage.getItem(key)!==previous) {result.textContent='Another tab changed this date. Reload to see it.';return;}
          if (field.value) localStorage.setItem(key,field.value); else localStorage.removeItem(key);
          previous=field.value || null;
          summary.textContent=previous?'Started indoors '+date(previous):'Already started indoors?';
          result.textContent=previous?'Tray date saved in this browser. Record the outdoor planting separately.':'Tray date cleared.';
        } catch {result.textContent='Could not save the tray date in this browser.';}
      });
      extra.append(h('details',{class:'sp-tray'},summary,form));
    }
    function paint() {
      if (!place || !selection) return;
      const {crop, item, bed, label} = selection, st = place.station;
      const plan = crop && E.gardenPlan(st,[crop.id],{dateISO:today.iso});
      const dates = plan?.timeline || [], indoor = dates.find(w => w.kind === 'indoor');
      const outside = dates.find(w => ['sow','transplant'].includes(w.kind));
      const frost = E.frostOf(st), springYear = outside?.fromISO.slice(0,4);
      const fall = frost.fallText && springYear ? K.toISO(frost.fall,springYear) : null;
      const answer = get('sp-answer');
      const loc = place.zip || place.label;
      const shopWord = item?.crop || [...aliases].find(([,id]) => id===crop?.id)?.[0] || crop?.id;
      const finder = link('Find seeds', '/seed-finder/'+(shopWord?'?q='+encodeURIComponent(shopWord.replace(/-/g,' ')):''));
      const heading = title => h('h2', null, title);
      const note = s => h('p',{class:'sp-note'},s);
      const period = w => K.range(K.fromISO(w.fromISO),K.fromISO(w.toISO));
      const local = st.n+' frost station';
      const basis = 'About 1 in 4 springs still freeze on or after '+st.p25+' at '+st.n+'.';
      const observed = bed && window.GardenProductivity?.summarize(bed,journal.entries);
      const soil = link('Check local soil', '/michigan-soil-temperature/?place='+encodeURIComponent(loc)+
        (crop?.kind==='soil40'?'&for=40':crop?.kind==='warmSow'?'&for=60':'')+'#soil-tool');
      const plant = button('Record a planting', () => {
        if (!journal) { status.textContent='The journal is unavailable. Reload to try again.'; return; }
        const days = Number(saved(packetKey()));
        journal.prepare(bed?.crop || label, st.s, outside && Number.isInteger(days) && days>=1 && days<=365 ? days : null,
          indoor && !bed ? trayDate(String(today.iso.slice(0,4))) : null);
      });
      get('sp-change').textContent = loc+' ▾';
      get('sp-change').setAttribute('aria-label','Change town or ZIP, currently '+loc);
      const src = '/assets/'+photos[step];
      if (get('sp-photo').getAttribute('src')!==src) get('sp-photo').src = src;
      nav.forEach(b => b.setAttribute('aria-pressed',String(b.getAttribute('data-step')===step)));
      answer.replaceChildren(); actions.replaceChildren(); extra.replaceChildren();
      if (step==='seeds' || step==='plant') {
        const choosing = step==='seeds';
        answer.append(h('p',{class:'sp-kicker'},item ? (item.ordered?'Ordered':'Saved in Seed Finder')+' · '+local : local));
        if (outside) {
          const first = indoor || outside;
          const past = first.toISO && first.toISO < today.iso;
          const title = today.iso > outside.fromISO ? 'Spring reference' :
            indoor && !past ? 'Start indoors' : indoor?'Check transplant conditions':'Check sowing conditions';
          const when = indoor && !past ? period(indoor) : K.fmt(K.fromISO(outside.fromISO));
          answer.append(heading([title+' ',h('span',{class:'sp-when'},when+', '+springYear)]));
          if (today.iso>outside.fromISO) answer.append(text('That date has passed. Check today’s conditions before planting.'));
          if (!choosing) {
            const names = {indoor:'Start indoors',harden:'Harden off',transplant:'Check before transplanting',sow:'Check before sowing'};
            answer.append(h('dl', {class:'sp-dates'},dates.map(w => h('div',null,h('dt',null,names[w.kind]),
              h('dd',null,w.toISO?period(w):K.fmt(K.fromISO(w.fromISO)))))));
          }
          answer.append(text(basis+' '+(indoor?'Check your packet and forecast before planting out.':'Wait for soil above 60°F and check the forecast.')));
          if (choosing && !bed) packetForm(outside,fall);
        } else {
          const current = plan?.crops?.[0]?.current;
          answer.append(heading(current?.title || 'Plan from your seed packet'),
            text(current?.detail || 'No verified local sowing date for this seed. Check how the packet counts days to maturity.'));
        }
        if (choosing) {
          actions.append(item || bed ? button('See planting steps',()=>show('plant')) : finder,
            item || bed ? finder : button('See planting steps',()=>show('plant')));
          if (bed && observed) extra.append(note('Previous planting · '+bed.bed+' · '+date(bed.date)+'. '+yieldText(observed)));
        } else {
          actions.append(plant, soil);
          if (indoor && !bed) tray(springYear);
          if (outside && ['tomatoes','peppers'].includes(crop.id)) {
            const reminders = link('Get calendar reminders','/zone-6a-planting-calendar/?from=seed-finder&mode=cautious&city='+st.s+'&crop='+crop.id+'#planner');
            reminders.addEventListener('click', () => {
              try {
                if (item) sessionStorage.setItem('fvfSeedSelection',window.SeedShopping.id(item.crop,item.name));
                else sessionStorage.removeItem('fvfSeedSelection');
              } catch {}
            });
            extra.append(reminders);
          }
          if (crop?.kind==='transplant') extra.append(note('Soil readings give local context. The warm-seed threshold is for direct sowing.'));
        }
      } else {
        const harvest = step==='harvest';
        if (bed) {
          answer.append(h('p',{class:'sp-kicker'},bed.bed+' · Planted '+date(bed.date)));
          if (harvest && observed) {
            answer.append(heading(yieldText(observed)),text(observed.firstHarvestDays===null ?
              'Mark the first picking, or enter the weight of today’s harvest.' :
              'First recorded harvest on '+date(plus(bed.date,observed.firstHarvestDays))+', '+observed.firstHarvestDays+' days after planting.'));

          } else {
            const latest = journal.entries.filter(e => e.plantingId===bed.id).map(e=>e.date).sort().at(-1);
            answer.append(heading(bed.productivity?.complete?'Season complete':'How does it look today?'),
              text(latest?'Last journal entry on '+date(latest)+'.':'Check the leaves and feel the soil. Record what you see in this bed.'));
          }
          if (bed.packetDays) answer.append(note('Day '+bed.packetDays+' from planting falls on '+date(plus(bed.date,bed.packetDays))+'. Use only if the packet counts from this stage. Actual harvest can vary.'));
          if (bed.productivity?.complete) actions.append(button('Review harvest',()=>journal.open(bed.id,'productivity')),plant);
          else if (harvest) actions.append(button('Log a harvest',()=>journal.open(bed.id,'harvest-weight')),
            button('Review yield',()=>journal.open(bed.id,'productivity')));
          else actions.append(button('Record a note',()=>journal.open(bed.id,'note')),button('Check watering',()=>journal.open(bed.id,'water')));
        } else {
          answer.append(heading(harvest?'What did you pick?':'Which bed did you plant?'),
            text('Record the planting date and bed for '+label+' first. '+(journal?.plantings.length?'You can also select a planting under Field journal above.':'Each planting gets its own harvest record.')));
          actions.append(plant,button('See planting steps',()=>show('plant')));
        }
        if (harvest) {
          extra.append(link('Save seeds for next year','/heirloom-seed-saving-guide/'));
          if (bed) extra.append(button('Plan the next crop',()=>journal.open(bed.id,'succession')));
        } else {
          const host = hosts.get(crop?.id);
          if (host && (place.zip || place.label==='Bay City')) {
            extra.append(link('Inspect for pests','/michigan-garden-pest-watch/?crop='+host+(place.zip?'&zip='+place.zip:'')));
          } else if (host) extra.append(button('Enter ZIP for a local pest check',()=>locationOpen(true)));
          extra.append(soil);
        }
      }
      book.hidden = false;
    }
    function yieldText(row) {
      if (!row.recordedHarvestDays) return 'No weighed harvest yet';
      const weight = row.usableG < 454 ? row.usableG+' g' : Number(row.usableLb.toFixed(2))+' lb';
      return weight+' usable over '+row.recordedHarvestDays+' picking '+(row.recordedHarvestDays===1?'day':'days');
    }
    function refresh() { buildPicker(selection?.key); }
    window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
    window.addEventListener('storage', e => {
      if (e.key==='ciz:seed-finder:shopping:v1') refresh();
      if (e.key==='fvfFieldJournalV1') status.textContent='Journal changed in another tab. Reload before editing.';
    });
    document.querySelectorAll('.sp-back').forEach(a=>a.addEventListener('click',()=>{
      get('garden-season').scrollIntoView({block:'start'});
      picker.focus({preventScroll:true});
    }));
    get('gardenAdd').addEventListener('click',() => setTimeout(refresh,0));
    get('gardenPlan').addEventListener('click',refresh);
    window.GardenSeason.journal = (snapshot, newId) => {
      const restore = !journal && !incoming && !target && last?.startsWith('bed:') ? last : null;
      const preferActive = !journal && !incoming && !target && !last && !winter;
      journal = snapshot;
      if (newId) step='tend';
      buildPicker(newId ? 'bed:'+newId : preferActive ? null : restore || selection?.key);
      if (newId) remember();
    };
    buildPicker();
    return {location(next) {place=next;paint();}};
  }
  window.GardenSeason = {mount};
})();
