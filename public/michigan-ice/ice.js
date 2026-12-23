/* Michigan Ice Report live decision engine.
   Observed regional ice, lake-wide trends, thermal history, and forecast forcing
   are deliberately kept separate. No state is ever a safety rating. */
(function () {
  'use strict';

  var waters = JSON.parse(document.getElementById('ice-waters')?.textContent || '{}');
  var lakeNames = {huron:'Lake Huron',stclair:'Lake St. Clair',michigan:'Lake Michigan'};
  // The seasonal station board has one entry per page. Per-water reports
  // on a shared page still have independent stations and forecast points.
  var optionsByWater = Object.keys(waters).map(function(slug){
    var w=waters[slug];
    return {slug:slug, short:w.name, nws:w.airport, lake:w.lake, lakeName:lakeNames[w.lake]||null,
      bayOnly:w.page!==slug, url:w.url};
  });
  var REGIONS = optionsByWater.filter(function(r){return !r.bayOnly;});
  if (waters['burt-lake']) REGIONS.push({slug:'burt-mullett', short:'Burt and Mullett',
    nws:waters['burt-lake'].airport, lake:null, lakeName:null});
  function selectBay(slug,task) {
    window.__selectedIceBay = {slug:slug, task:task};
    document.dispatchEvent(new CustomEvent('ice-bay-selected', {detail:window.__selectedIceBay}));
  }

  function cToF(c) { return c * 9 / 5 + 32; }
  function msToMph(ms) { return ms * 2.23694; }
  function cardinal(deg) {
    if (deg === null || deg === undefined) return '';
    var p = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
      'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return p[Math.round(deg / 22.5) % 16];
  }
  function set(id, txt) {
    var el = document.getElementById(id);
    if (el) el.textContent = txt;
  }
  function fmt(n, dp) {
    if (n === null || n === undefined || isNaN(n)) return 'n/a';
    return Number(n).toFixed(dp === undefined ? 0 : dp);
  }
  function signed(n, dp) {
    if (n === null || n === undefined || isNaN(n)) return 'n/a';
    return (Number(n) >= 0 ? '+' : '') + Number(n).toFixed(dp === undefined ? 0 : dp);
  }
  function inIceSeason(d) {
    // Great Lakes season changes with Michigan's midnight, not the
    // viewer's browser timezone (especially important on October 31).
    var m = Number(new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Detroit', month: 'numeric'
    }).format(d));
    return m >= 11 || m <= 3;
  }
  function dateText(v) {
    if (!v) return 'time unavailable';
    var d = new Date(v);
    if (isNaN(d.getTime())) return 'time unavailable';
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',timeZone:'America/Detroit',timeZoneName:'short' });
  }

  function stageFor(afdd, d, tempF) {
    if (afdd === null || afdd === undefined) return { label: inIceSeason(d) ? 'No thermal data' : 'Off season', cls: '' };
    if (!inIceSeason(d)) return { label: 'Off season', cls: '' };
    if (tempF !== null && tempF !== undefined && tempF > 40 && afdd > 50) return { label: 'Air above 40°F', cls: 'thaw' };
    if (afdd < 25) return { label: 'Little cold accumulated', cls: '' };
    if (afdd < 150) return { label: 'Early cold accumulation', cls: '' };
    if (afdd < 350) return { label: 'Cold accumulating', cls: 'cold' };
    if (afdd < 700) return { label: 'Sustained cold', cls: 'cold' };
    return { label: 'Deep cold', cls: 'cold' };
  }

  function fetchServer() {
    return fetch('/api/ice').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function fetchNow(region) {
    var u = '/api/ice-now' + (region ? '?region=' + encodeURIComponent(region) : '');
    return fetch(u,typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(14000)}:{}).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function fetchObs(region) {
    return fetch('https://api.weather.gov/stations/' + region.nws + '/observations/latest',
      { headers: { Accept: 'application/geo+json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.properties) return { region: region, ok: false };
        var o = j.properties;
        if ((o.station && String(o.station).split('/').pop() !== region.nws) ||
            (o.stationId && o.stationId !== region.nws)) return { region: region, ok: false };
        var t = o.temperature && o.temperature.value;
        var ws = o.windSpeed && o.windSpeed.value;
        var wd = o.windDirection && o.windDirection.value;
        return {
          region: region, ok: true,
          celsius: Number.isFinite(t) && o.temperature.unitCode === 'wmoUnit:degC',
          tempF: (t === null || t === undefined) ? null : cToF(t),
          windMph: !Number.isFinite(ws)||ws<0 ? null :
            o.windSpeed.unitCode==='wmoUnit:km_h-1'?ws*0.621371:
            o.windSpeed.unitCode==='wmoUnit:m_s-1'?msToMph(ws):null,
          windDir: (wd === null || wd === undefined) ? null : wd,
          obsTime: o.timestamp ? new Date(o.timestamp) : null
        };
      })
      .catch(function () { return { region: region, ok: false }; });
  }

  function coldMap(server, now) {
    var out = {};
    if (!server || !server.ok || !Array.isArray(server.cold)) return out;
    if (now === undefined) now = Date.now();
    if (!inIceSeason(new Date(now))) return out;
    // A cached response from before Michigan midnight cannot fill today's board.
    var today = detroitDay(now);
    var yesterday = new Date(Date.parse(today+'T12:00:00Z') - 86400000).toISOString().slice(0,10);
    var season = (Number(today.slice(0,4)) - (today.slice(5,7) < '11' ? 1 : 0)) + '-11-01';
    if (yesterday < season) return out;
    server.cold.forEach(function (c) {
      var region = c && REGIONS.find(function (r) { return r.slug === c.slug; });
      if (!region || c.station !== region.nws || c.latestDate !== yesterday ||
          (c.seasonStart && c.seasonStart !== season) || !Number.isFinite(c.afdd) || c.afdd < 0) return;
      out[c.slug] = c.normalYears === 10 && Number.isFinite(c.normal) && c.normal >= 0
        ? c : Object.assign({},c,{normal:null});
    });
    return out;
  }
  function obsMap(obs) {
    var out = {};
    (obs || []).forEach(function (o) { if (o && o.region) out[o.region.slug] = o; });
    return out;
  }
  function regional(nowData, slug) {
    var row = nowData && nowData.ok && nowData.iceSeason && nowData.observed &&
      nowData.observed.regions && nowData.observed.regions[slug];
    if (!row || row.slug !== slug || row.scope !== 'local-bay') return null;
    var profile=waters[slug];
    if (row.sampleSet && profile && row.sampleSet!==profile.sampleSet) return null;
    if (row.pointClasses && (!Array.isArray(row.pointClasses)||row.pointClasses.length!==row.samplesExpected||
      row.pointClasses.filter(Boolean).length!==row.samplesMatched)) return null;
    return row;
  }
  // Recheck the original source clock when a cached response reaches the browser.
  function iceSourceRecent(timestamp, now) {
    var age = (now === undefined ? Date.now() : now) - Date.parse(timestamp);
    return Number.isFinite(age) && age >= -2 * 3600000 && age <= 48 * 3600000;
  }
  function usableRegional(r) {
    return !!(r && r.supported===true && r.available===true && r.stale===false &&
      typeof r.rangeLabel === 'string' && r.rangeLabel.trim() && Number.isInteger(r.samplesMatched) &&
      Number.isInteger(r.samplesExpected) && r.samplesMatched > 0 && r.samplesMatched <= r.samplesExpected &&
      iceSourceRecent(r.validAt) && Date.now()-Date.parse(r.validAt)<48*3600000 && Date.parse(r.validAt) <= Date.now());
  }
  // These are fixed locations on one chart, never a survey of the whole water.
  function offshoreReading(c) {
    var n=c.samplesMatched, missing=c.samplesExpected-n;
    var spots=n+' offshore '+(n===1?'spot':'spots');
    var clear=c.rangeLabel==='ice-free water';
    var title=clear?'The chart showed no ice at '+(missing?spots:'the '+spots+' we checked')+'.':
      c.rangeLabel.includes(' to ')?'Ice cover varied across '+spots+'.':
      'The chart showed '+c.rangeLabel+' at '+spots+'.';
    var gaps=Array.isArray(c.sectors)?c.sectors.filter(function(s){
      return s&&s.matched<s.total&&typeof s.name==='string';
    }).map(function(s){return s.name;}):[];
    var gap=missing?missing+' more '+(missing===1?'spot':'spots')+' had no reading'+
      (gaps.length?' ('+gaps.join(' and ')+')':'')+'.':'';
    var detail=gap||(clear?'Ice may still be present near shore.':'');
    if(c.rangeLabel.includes(' to ')) detail=(c.rangeLabel+'. '+detail).trim();
    return {title:title,detail:detail};
  }
  function usableLakeWide(nowData) {
    var l = nowData && nowData.observed ? nowData.observed.lakeWide : null;
    return l && l.current && !l.stale && iceSourceRecent(l.observedAt) ? l : null;
  }

  // The daily comparison follows Detroit midnight, not the browser's zone.
  function detroitDay(now) {
    return new Intl.DateTimeFormat('en-CA', {timeZone:'America/Detroit',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
  }
  function observedDay(timestamp) {
    // NOAA GLERL daily files use UTC calendar-date labels.
    return typeof timestamp === 'string' && Number.isFinite(Date.parse(timestamp)) ? timestamp.slice(0,10) : null;
  }
  function staleRegional(r) {
    return !!(r && r.supported && (r.stale || (r.available && !iceSourceRecent(r.validAt))));
  }
  function weatherRecent(o,now) {
    // The existing bridge NWS observation boundary is 90 minutes.
    var age=now-(o && o.obsTime instanceof Date ? o.obsTime.getTime() : NaN);
    return !!(o && o.ok && Number.isFinite(age) && age>=0 && age<=90*60000);
  }
  function forecastRecent(f,now) {
    // This fixed 72-hour forecast aggregate is not a rolling observation.
    // Keep it only while its published start remains within the existing
    // ice-now 30-minute fresh + two-hour stale cache envelope.
    var start=Date.parse(f && f.startsAt), issued=Date.parse(f && f.issuedAt);
    return !!(f && Number.isFinite(start) && Number.isFinite(issued) &&
      issued<=now && now-issued<=6*3600000 && start<=now+3600000 && now-start<=150*60000);
  }
  function currentWeather(o,now) {
    return weatherRecent(o,now) ? o : o ? {...o,ok:false} : null;
  }
  function currentNowData(data,now) {
    if(!data)return data;
    return {...data,forecast:forecastRecent(data.forecast,now)?data.forecast:null};
  }
  function evidenceSignature(server,data,obs,now) {
    var h=server && server.history, change=h && h.observedChange;
    var age=change && change.observedAt ? now-Date.parse(change.observedAt+'T00:00:00Z') : NaN;
    return JSON.stringify([
      detroitDay(now),inIceSeason(new Date(now)),!!usableLakeWide(data),
      Object.entries(data?.observed?.regions||{}).map(function(entry){return [entry[0],usableRegional(entry[1])];}),
      (obs||[]).map(function(o){return weatherRecent(o,now);}),
      forecastRecent(data?.forecast,now),Number.isFinite(age)&&age>=0&&age<=48*3600000
    ]);
  }
  // No network activity: re-render only on evidence/season/date transitions.
  function watchEvidence(server,data,obs,render) {
    var signature=null,timer=null;
    function check() {
      var now=Date.now(), next=evidenceSignature(server,data,obs,now);
      if(next!==signature){
        signature=next;
        render(server,currentNowData(data,now),(obs||[]).map(function(o){return currentWeather(o,now);}));
      }
      if(timer!==null)clearTimeout(timer);
      timer=setTimeout(check,60000);
    }
    document.addEventListener('visibilitychange',function(){if(!document.hidden)check();});
    window.addEventListener('pageshow',check);
    window.addEventListener('focus',check);
    check();
  }
  function publishNowData(data) {
    window.__michiganIceNow=data;window.__michiganIceNowReady=true;
    window.dispatchEvent(new CustomEvent('michigan-ice-data',{detail:data}));
  }

  function paintTrack(container, afdd, normal) {
    if (!container) return;
    var fill = container.querySelector('.acc-fill');
    var mark = container.querySelector('.acc-normal');
    var nowEl = container.querySelector('[data-f="accnow"]');
    var normEl = container.querySelector('[data-f="accnorm"]');
    var a = (afdd === null || afdd === undefined) ? 0 : afdd;
    var n = (normal === null || normal === undefined) ? 0 : normal;
    var scale = Math.max(n * 2, a * 1.15, 100);
    if (fill) fill.style.width = Math.min(100, (a / scale) * 100) + '%';
    if (mark) mark.style.left = Math.min(100, (n / scale) * 100) + '%';
    if (nowEl) nowEl.textContent = (afdd === null || afdd === undefined) ? 'no data' : a + ' F days';
    if (normEl) normEl.textContent = (normal === null || normal === undefined) ? 'normal n/a' : 'normal ' + n;
  }

  function installNowStyles() {
    if (document.getElementById('ice-now-styles')) return;
    var style = document.createElement('style');
    style.id = 'ice-now-styles';
    style.textContent = [
      '.ice-now{margin:14px 0 0;border:1px solid #9fc3cc;border-left:5px solid #16606b;border-radius:13px;background:rgba(255,255,255,.82);padding:14px 16px}',
      '.ice-now__top{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}',
      '.ice-now__kicker{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:.13em;text-transform:uppercase;color:#5c7280}',
      '.ice-now__headline{font-family:"Fraunces",Georgia,serif;font-size:22px;line-height:1.18;margin:3px 0 2px}',
      '.ice-now__stamp{font-size:11px;color:#5c7280}',
      '.ice-now__grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}',
      '.ice-now__cell{border:1px solid #d3e1e5;border-radius:9px;padding:9px 10px;background:rgba(247,251,252,.82)}',
      '.ice-now__label{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:#5c7280}',
      '.ice-now__value{font-size:15px;font-weight:700;line-height:1.25;margin-top:2px}',
      '.ice-now__why{font-size:12px;color:#3f5764;line-height:1.4;margin-top:4px}',
      '.ice-now__limit{font-size:11.5px;color:#5c7280;margin:10px 0 0}',
      '.ice-now__stale{border-left-color:#b4472b}',
      '@media(max-width:620px){.ice-now__grid{grid-template-columns:1fr}.ice-now{padding:12px 13px}.ice-now__headline{font-size:20px}}'
    ].join('');
    document.head.appendChild(style);
  }

  function ensureNowPanel() {
    installNowStyles();
    var panel = document.getElementById('ice-now');
    if (panel) return panel;
    panel = document.createElement('section');
    panel.id = 'ice-now';
    panel.className = 'ice-now';
    panel.setAttribute('aria-live', 'polite');
    panel.innerHTML = '<div class="ice-now__top"><div><div class="ice-now__kicker">ICE NOW</div>' +
      '<div class="ice-now__headline" id="ice-now-headline">Loading the latest authoritative observations…</div></div>' +
      '<div class="ice-now__stamp" id="ice-now-stamp"></div></div>' +
      '<div class="ice-now__grid" id="ice-now-grid"></div>' +
      '<p class="ice-now__limit" id="ice-now-limit">Observed concentration, thermal history, and forecast weather are separate signals. None measures recreational ice thickness.</p>';
    var h1 = document.querySelector('h1.page-title, h1');
    var picker = document.getElementById('water-picker');
    var bay = document.getElementById('bay-report');
    if (bay) bay.after(panel);
    else if (picker) picker.after(panel);
    else if (h1 && h1.parentNode) h1.parentNode.insertBefore(panel, h1.nextSibling);
    return panel;
  }

  function addNowCell(grid, label, value, why) {
    var cell = document.createElement('div');
    cell.className = 'ice-now__cell';
    var l = document.createElement('div'); l.className = 'ice-now__label'; l.textContent = label;
    var v = document.createElement('div'); v.className = 'ice-now__value'; v.textContent = value;
    var w = document.createElement('div'); w.className = 'ice-now__why'; w.textContent = why;
    cell.appendChild(l); cell.appendChild(v); cell.appendChild(w); grid.appendChild(cell);
  }

  function fastestCold(coldBySlug) {
    var best = null;
    REGIONS.forEach(function (r) {
      var c = coldBySlug[r.slug];
      if (!c || !Number.isFinite(c.change72h)) return;
      if (!best || c.change72h > best.change72h) best = { name: r.short, change72h: c.change72h };
    });
    return best;
  }

  function renderNowIndex(server, nowData) {
    var panel = ensureNowPanel();
    var grid = document.getElementById('ice-now-grid');
    var headline = document.getElementById('ice-now-headline');
    var stamp = document.getElementById('ice-now-stamp');
    var limit = document.getElementById('ice-now-limit');
    if (!grid || !headline) return;
    grid.textContent = '';
    panel.classList.remove('ice-now__stale');
    stamp.textContent = '';
    var now = new Date();
    var cold = coldMap(server);
    var oldFastest=document.getElementById('ice-now-fastest');
    if(oldFastest)oldFastest.remove();

    if (!inIceSeason(now)) {
      headline.textContent = 'Off season — no stale spring ice chart is being presented as current.';
      addNowCell(grid, 'Live ice season', 'November–March', 'Daily regional ice analysis becomes decision-useful once freeze-up begins.');
      addNowCell(grid, 'Current status', 'Off season', 'The monitor remains indexed and ready, but it does not imply September ice exists.');
      addNowCell(grid, 'Next signal', 'Cold accumulation', 'AFDD restarts with the winter season and is compared with a ten-year station normal.');
      stamp.textContent = 'Season state checked ' + dateText(new Date().toISOString());
      limit.textContent = 'This is an intentional stale-data state: old winter observations are withheld instead of being relabeled as live.';
      return;
    }

    var lake = usableLakeWide(nowData);
    var sag = regional(nowData, 'saginaw-bay');
    var fc = nowData && nowData.forecast && nowData.forecast.region === 'saginaw-bay' ? nowData.forecast.next72h : null;
    var fastest = fastestCold(cold);

    if (lake) {
      headline.textContent = 'Great Lakes ice: ' + fmt(lake.current.total, 1) + '% ' +
        (observedDay(lake.observedAt)===detroitDay(Date.now()) ? 'today' : 'observed '+observedDay(lake.observedAt)) +
        ', ' + signed(lake.change72h?.total, 1) + ' points over the observed 72 hours.';
      addNowCell(grid, 'Observed · Great Lakes', fmt(lake.current.total, 1) + '% cover',
        'NOAA GLERL; ' + signed(lake.change24h?.total, 1) + ' pt/24h · ' + signed(lake.change7d?.total, 1) + ' pt/7d.');
    } else {
      headline.textContent = 'The lake-wide ice observation is unavailable or stale.';
      addNowCell(grid, 'Observed · Great Lakes', 'Unavailable', 'A stale upstream value is not promoted as current.');
      panel.classList.add('ice-now__stale');
    }

    if (usableRegional(sag)) {
      var reading=offshoreReading(sag);
      addNowCell(grid, 'Saginaw Bay', reading.title,
        (reading.detail?reading.detail+' ':'')+'U.S. National Ice Center · '+dateText(sag.validAt));
    } else if (staleRegional(sag)) {
      addNowCell(grid, 'Observed · Saginaw Bay', 'Stale / withheld', 'The regional chart is older than the live threshold.');
    } else {
      addNowCell(grid, 'Observed · Saginaw Bay', 'Unavailable', 'No usable regional concentration classification is available right now.');
    }

    if (fc) {
      addNowCell(grid, 'Saginaw Bay · 72h forecast', fc.forcing,
        fc.freezeHours + ' forecast hours at/below 32°F · max wind ' + fc.maxWindMph + ' mph.');
    } else {
      addNowCell(grid, 'Saginaw Bay · 72h forecast', 'Unavailable', 'No current National Weather Service outlook for the bay.');
    }

    var prior = document.getElementById('ice-now-fastest');
    if (prior) prior.remove();
    if (fastest) {
      var extra = document.createElement('div');
      extra.id = 'ice-now-fastest';
      extra.className = 'ice-now__stamp';
      extra.style.marginTop = '9px';
      extra.textContent = 'Strongest 72-hour cold accumulation among tracked stations: ' + fastest.name +
        ' (' + signed(fastest.change72h) + ' F-degree-days). This is a thermal signal, not observed ice growth.';
      grid.parentNode.insertBefore(extra, limit);
    }
    stamp.textContent = lake ? 'NOAA GLERL · Daily file for ' + observedDay(lake.observedAt) + ' UTC' : 'Observation time unavailable';
    limit.textContent = 'Observed concentration is not thickness. Forecast weather describes forcing, not cracks, sheet movement, local thickness, or safety.';
  }

  function relabelIndexStats() {
    var row = document.querySelector('.stat-row');
    if (!row) return;
    var stats = row.querySelectorAll('.stat');
    if (stats[1]) {
      var l1 = stats[1].querySelector('.lbl'), s1 = stats[1].querySelector('.sub');
      if (l1) l1.textContent = 'Cold vs normal';
      if (s1) s1.textContent = 'tracked stations above 10y normal';
    }
    if (stats[2]) {
      var l2 = stats[2].querySelector('.lbl'), s2 = stats[2].querySelector('.sub');
      if (l2) l2.textContent = 'Great Lakes ice';
      if (s2) s2.textContent = 'all lakes combined';
    }
    if (stats[3]) {
      var l3 = stats[3].querySelector('.lbl');
      if (l3) l3.textContent = 'Huron vs 54 year avg';
    }
  }

  function renderIndex(server, nowData, obs) {
    renderNowIndex(server, nowData);
    relabelIndexStats();
    var now = new Date();
    var cold = coldMap(server);
    var om = obsMap(obs);

    set('s-stage', inIceSeason(now) ? 'Ice season' : 'Off season');
    set('season-stage', inIceSeason(now) ? 'Ice season' : 'Off season');

    var comparable = 0, above = 0;
    REGIONS.forEach(function (r) {
      var c = cold[r.slug];
      if (c && c.afdd !== null && c.afdd !== undefined && c.normal !== null && c.normal !== undefined) {
        comparable += 1;
        if (c.afdd > c.normal) above += 1;
      }
    });
    set('s-afdd', inIceSeason(now) && comparable ? above + '/' + comparable : '—');

    var lake = usableLakeWide(nowData);
    set('s-cover', inIceSeason(now) && lake ? fmt(lake.current.total, 1) + '%' : (inIceSeason(now) ? 'n/a' : '—'));
    set('s-cover-sub', inIceSeason(now) ? 'all Great Lakes combined' : 'off season');

    var hur = server && server.climatology ? server.climatology.huron : null;
    if (inIceSeason(now) && hur && lake && lake.current.huron !== null && lake.current.huron !== undefined) {
      set('s-vsnorm', signed(lake.current.huron - hur.mean, 1) + ' pts');
    } else set('s-vsnorm', '—');

    REGIONS.forEach(function (r) {
      var c = cold[r.slug] || {};
      paintTrack(document.getElementById('acc-' + r.slug), c.afdd, c.normal);
    });
    var accStamp = document.getElementById('acc-stamp');
    if (accStamp) {
      accStamp.textContent = !inIceSeason(now)
        ? 'Off season. Accumulated cold begins rebuilding with the winter season; old winter totals are not carried forward as a live condition.'
        : 'Accumulated freezing degree days come from daily ACIS station records. The marker is the ten-year station normal for this date; the 72-hour change is used only as a thermal-growth signal.';
    }

    var table = document.getElementById('board');
    if (table) {
      var th = table.closest('table') && table.closest('table').querySelectorAll('th');
      if (th && th[4]) th[4].textContent = 'Observed regional ice';
    }

    REGIONS.forEach(function (r) {
      var row = document.getElementById('row-' + r.slug);
      if (!row) return;
      var c = cold[r.slug] || {};
      var o = om[r.slug] || { ok: false };
      var s = stageFor(c.afdd, now, o.ok ? o.tempF : null);
      var ro = regional(nowData, r.slug);
      var observedText = r.lake ? 'unavailable' : 'no remote obs';
      if (!inIceSeason(now)) observedText = 'off season';
      else if (usableRegional(ro)) observedText = ro.rangeLabel;
      else if (staleRegional(ro)) observedText = 'stale';
      var vals = {
        afdd: (c.afdd === null || c.afdd === undefined) ? 'n/a' : c.afdd + (c.change72h === null || c.change72h === undefined ? '' : ' (' + signed(c.change72h) + '/72h)'),
        temp: o.ok && o.tempF !== null ? fmt(o.tempF) : 'n/a',
        wind: o.ok && o.windMph !== null ? fmt(o.windMph) + ' ' + cardinal(o.windDir) : 'n/a',
        cover: observedText,
        stage: s.label
      };
      var cells = row.querySelectorAll('[data-f]');
      for (var i = 0; i < cells.length; i++) {
        var f = cells[i].getAttribute('data-f');
        if (f === 'stage') cells[i].innerHTML = '<span class="badge ' + s.cls + '">' + s.label + '</span>';
        else if (vals[f] !== undefined) cells[i].textContent = vals[f];
      }
    });

    var bs = document.getElementById('board-stamp');
    if (bs) {
      bs.textContent = 'Regional Great Lakes values are sampled from the daily NOAA/NWS USNIC concentration analysis and expose source freshness. Inland waters have no comparable remote ice observation. Season cold is AFDD; current air and wind are nearby NWS station observations. None is a safety rating.';
    }

    var readEl = document.getElementById('the-read');
    if (readEl) {
      var parts = [];
      if (!inIceSeason(now)) {
        parts.push('Off season. The live ice monitor intentionally withholds old winter observations rather than presenting them as current.');
      } else {
        if (lake) parts.push('Combined Great Lakes ice cover is ' + fmt(lake.current.total, 1) + '%, changing ' + signed(lake.change72h?.total, 1) + ' points over 72 hours.');
        var fastest = fastestCold(cold);
        if (fastest) parts.push('The strongest 72-hour cold accumulation among the six tracked stations is ' + fastest.name + ' at ' + signed(fastest.change72h) + ' F-degree-days; that describes thermal forcing, not measured ice growth.');
        var sag = regional(nowData, 'saginaw-bay');
        if (usableRegional(sag)) {
          var report=offshoreReading(sag);
          parts.push(('Saginaw Bay · '+report.title+' '+report.detail).trim());
        }
        var fc = nowData && nowData.forecast && nowData.forecast.region === 'saginaw-bay' && nowData.forecast.next72h;
        if (fc) parts.push('For Saginaw Bay, the published 72-hour forecast shows ' + fc.forcing + ' with ' + fc.freezeHours + ' forecast hours at or below 32°F and a maximum forecast wind near ' + fc.maxWindMph + ' mph.');
      }
      parts.push('Observed concentration, accumulated cold, and forecast weather are different signals; none measures the ice where a person plans to stand.');
      readEl.textContent = parts.join(' ');
    }
    var rst = document.getElementById('read-stamp');
    if (rst) {
      rst.textContent = 'Lake-wide ice: NOAA GLERL (daily file ' + (lake ? observedDay(lake.observedAt) + ' UTC' : 'unavailable') + '). Regional ice: NOAA/NWS USNIC. Thermal history: ACIS. Forecast: NWS. Stale values are withheld from the live read.';
    }
  }

  function relabelRegionCover(region) {
    var el = document.getElementById('r-cover');
    if (!el) return;
    var stat = el.closest('.stat');
    if (!stat) return;
    var lbl = stat.querySelector('.lbl');
    var sub = stat.querySelector('.sub');
    if (lbl) lbl.textContent = 'Regional ice observation';
    if (sub) sub.textContent = region.lake ? 'USNIC chart; not thickness' : 'not remotely observed';
  }

  function renderNowRegion(region, server, nowData, c) {
    var panel = ensureNowPanel();
    var grid = document.getElementById('ice-now-grid');
    var headline = document.getElementById('ice-now-headline');
    var stamp = document.getElementById('ice-now-stamp');
    var limit = document.getElementById('ice-now-limit');
    if (!grid || !headline) return;
    grid.textContent = '';
    panel.classList.remove('ice-now__stale');
    stamp.textContent = '';
    var now = new Date();

    if (!inIceSeason(now)) {
      headline.textContent = region.short + ': off season — old winter observations are withheld.';
      addNowCell(grid, 'Observed ice', 'Off season', region.lake ? 'Regional USNIC ice concentration will appear during the live winter window.' : 'No comparable remote ice-analysis product exists for this inland lake.');
      addNowCell(grid, 'Thermal history', 'Resumes in winter', 'AFDD is rebuilt from daily station temperatures and compared with a ten-year normal.');
      addNowCell(grid, 'Forecast forcing', 'Not interpreted for ice', 'Warm-season weather is not converted into a winter ice signal.');
      stamp.textContent = 'Season state checked ' + dateText(new Date().toISOString());
      limit.textContent = 'No stale spring value is being relabeled as current.';
      return;
    }

    var ro = region.lake && regional(nowData, region.slug);
    var water = window.__selectedIceBay?.slug || region.slug;
    var fc = nowData?.forecast?.region === water ? nowData.forecast.next72h : null;
    if(water!==region.slug && waters[water]) region={...region,short:waters[water].name};
    if (usableRegional(ro)) {
      var reading=offshoreReading(ro);
      headline.textContent = region.short+' · '+reading.title;
      addNowCell(grid, 'Offshore ice cover', ro.rangeLabel, 'The chart covered '+ro.samplesMatched+' of '+
        ro.samplesExpected+' spots. Conditions at your launch can differ. Chart confidence · '+ro.confidence+'.');
      stamp.textContent = 'Regional analysis valid ' + dateText(ro.validAt);
    } else if (region.lake && staleRegional(ro)) {
      headline.textContent = region.short + ': the regional ice analysis is stale, so it is withheld.';
      addNowCell(grid, 'Observed ice', 'Stale / withheld', 'A fresh fetch time does not make an old source observation current.');
      panel.classList.add('ice-now__stale');
    } else if (region.lake) {
      headline.textContent = region.short + ': no usable regional ice observation is available right now.';
      addNowCell(grid, 'Observed ice', 'Unavailable', 'This is not interpreted as ice-free water.');
    } else {
      headline.textContent = region.short + ': no comparable remote ice observation exists for this inland water.';
      addNowCell(grid, 'Observed ice', 'Not remotely observed', 'The product does not substitute a Great Lakes number for an inland lake.');
    }

    if (c && c.afdd !== null && c.afdd !== undefined) {
      addNowCell(grid, 'Thermal history · '+c.station, c.afdd + ' F-degree-days',
        (c.change72h === null || c.change72h === undefined ? '72-hour change unavailable.' : signed(c.change72h) + ' F-degree-days over 72h') +
        (c.normal === null || c.normal === undefined ? '.' : ' · 10y normal ' + c.normal + '.'));
    } else addNowCell(grid, 'Thermal history', 'Unavailable', 'The nearby ACIS station record could not be retrieved.');

    if (fc) {
      addNowCell(grid, 'Forecast · dated 72h window', fc.forcing,
        fc.freezeHours + 'h at/below 32°F · ' + fc.minTempF + '–' + fc.maxTempF + '°F · max wind ' + fc.maxWindMph + ' mph.');
    } else addNowCell(grid, 'Forecast · dated 72h window', 'Unavailable', 'The NWS forecast signal could not be retrieved.');

    limit.textContent = 'Observed regional concentration is not thickness. Thermal history and forecast weather can explain direction of pressure on the ice system, but they cannot establish local cracks, quality, current, thickness, or safety.';
  }

  function renderRegion(slug, server, nowData, o) {
    var now = new Date();
    var region = REGIONS.filter(function (r) { return r.slug === slug; })[0];
    if (!region) return;
    var cold = coldMap(server);
    var c = cold[slug] || null;
    var afdd = c ? c.afdd : null;
    var normal = c ? c.normal : null;
    var s = stageFor(afdd, now, o && o.ok ? o.tempF : null);
    var ro = region.lake && regional(nowData, slug);

    renderNowRegion(region, server, nowData, c);
    relabelRegionCover(region);

    set('s-stage', s.label);
    set('season-stage', s.label);
    set('r-afdd', afdd === null || afdd === undefined ? 'n/a' : afdd);
    if (normal === null || normal === undefined || afdd === null || afdd === undefined) set('r-vsnorm', 'n/a');
    else set('r-vsnorm', signed(afdd - normal));
    if (o && o.ok) {
      set('r-temp', o.tempF !== null ? fmt(o.tempF) : 'n/a');
      set('r-wind', o.windMph !== null ? fmt(o.windMph) : 'n/a');
      set('r-wind-sub', o.windDir !== null ? 'out of the ' + cardinal(o.windDir) : 'mph');
    } else {
      set('r-temp', 'n/a'); set('r-wind', 'n/a');
    }

    if (!inIceSeason(now)) set('r-cover', 'off season');
    else if (usableRegional(ro)) set('r-cover', ro.rangeLabel);
    else if (!region.lake) set('r-cover', 'no remote obs');
    else if (staleRegional(ro)) set('r-cover', 'stale');
    else set('r-cover', 'unavailable');

    paintTrack(document.getElementById('acc-region'), afdd, normal);

    var parts = [];
    if (!inIceSeason(now)) {
      parts.push('Off season. Old winter observations are withheld rather than presented as current.');
    } else {
      if (usableRegional(ro)) parts.push('Observed: the daily USNIC regional concentration analysis spans ' + ro.rangeLabel + ', valid ' + dateText(ro.validAt) + '.');
      else if (!region.lake) parts.push('Observed: no comparable remote ice-analysis product exists for this inland water, so no lake-wide proxy is substituted.');
      else if (staleRegional(ro)) parts.push('Observed: the latest regional chart is stale and has been withheld from the live read.');
      else parts.push('Observed: a usable regional ice concentration is unavailable right now; that is not evidence of ice-free water.');

      if (afdd !== null && afdd !== undefined) {
        var thermal = 'Thermal history: ' + afdd + ' accumulated freezing degree days';
        if (normal !== null && normal !== undefined) thermal += ' versus a ten-year station normal of ' + normal;
        if (c.change72h !== null && c.change72h !== undefined) thermal += ', changing ' + signed(c.change72h) + ' F-degree-days over 72 hours';
        parts.push(thermal + '.');
      }

      var water = window.__selectedIceBay?.slug || slug;
      var fc = nowData?.forecast?.region === water && nowData.forecast.next72h;
      if (fc) parts.push((waters[water]?.name || region.short) + ' forecast: in the published 72-hour window, ' + fc.forcing + '; ' + fc.freezeHours + ' hours are forecast at or below 32°F, with maximum wind near ' + fc.maxWindMph + ' mph.');
      if (o && o.ok && o.windMph !== null) parts.push('Wind at '+region.nws+' is ' + fmt(o.windMph) + ' mph ' + cardinal(o.windDir) + '.');
    }
    parts.push('Interpretation: these signals can screen whether the trip deserves more local verification; they do not measure local ice thickness, quality, cracks, current, sheet movement, or safety.');
    set('r-read', parts.join(' '));

    var stamp = 'Thermal history from ' + (c ? c.station : 'the nearby station') + ' daily ACIS records.';
    if (usableRegional(ro)) stamp += ' Regional ice chart valid ' + dateText(ro.validAt) + '.';
    if (o && o.ok && o.obsTime) stamp += ' Weather observed ' + dateText(o.obsTime.toISOString()) + '.';
    set('r-stamp', stamp);
  }

  var HISTORY_LAKES = [
    ['superior','Lake Superior'], ['michigan','Lake Michigan'],
    ['huron','Lake Huron'], ['erie','Lake Erie'],
    ['ontario','Lake Ontario'], ['total','Five-lake total']
  ];

  function historyNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(1) + '%' : 'Not measured';
  }

  function historyNode(tag, text, cls) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function seasonChart(history, key) {
    var svg = document.getElementById('hist-chart');
    var table = document.getElementById('hist-chart-data');
    if (!svg || !table) return;
    var rows = (history.series && history.series[key]) || [];
    svg.replaceChildren();
    table.replaceChildren();
    if (!rows.length) {
      svg.appendChild(svgText(32, 45, 'The NOAA daily comparison is unavailable for this lake.', 16));
      table.appendChild(historyTableRow(['No recorded daily comparison', '', '', '', '', '']));
      return;
    }
    var NS = 'http://www.w3.org/2000/svg';
    function elt(tag, attrs) {
      var e = document.createElementNS(NS, tag);
      Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      svg.appendChild(e); return e;
    }
    function xpos(i) { return 54 + 866 * i / Math.max(1, rows.length - 1); }
    function ypos(n) { return 260 - 2.15 * n; }
    function valid(n) { return typeof n === 'number' && Number.isFinite(n); }
    function line(series, stroke, width) {
      var path = '', started = false;
      series.forEach(function (row, i) {
        var value = row;
        if (!valid(value)) { started = false; return; }
        path += (started ? ' L' : ' M') + xpos(i).toFixed(1) + ' ' + ypos(value).toFixed(1);
        started = true;
      });
      elt('path', { d: path.trim(), fill: 'none', stroke: stroke,
        'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    }

    [0,25,50,75,100].forEach(function (v) {
      elt('line', { x1: 54, x2: 920, y1: ypos(v), y2: ypos(v),
        stroke: '#d5e1e8', 'stroke-width': 1 });
      var label = elt('text', { x: 42, y: ypos(v) + 4, 'text-anchor': 'end',
        fill: '#345365', 'font-size': 12 });
      label.textContent = v + '%';
    });
    var eligible = rows.map(function (r, i) { return { i: i, min: r.min, max: r.max }; })
      .filter(function (r) { return valid(r.min) && valid(r.max); });
    if (eligible.length > 1) {
      var polygon = eligible.map(function (r) {
        return xpos(r.i).toFixed(1) + ',' + ypos(r.max).toFixed(1);
      }).concat(eligible.slice().reverse().map(function (r) {
        return xpos(r.i).toFixed(1) + ',' + ypos(r.min).toFixed(1);
      })).join(' ');
      elt('polygon', { points: polygon, fill: '#c3dbe5', opacity: 0.9 });
    }
    line(rows.map(function (r) { return r.mean; }), '#c17d35', 2.5);
    line(rows.map(function (r) { return r.current; }), '#154d72', 3.5);
    rows.forEach(function (r, i) {
      if (valid(r.current)) elt('circle', { cx: xpos(i), cy: ypos(r.current),
        r: 2.7, fill: '#154d72' });
    });
    [0, Math.floor((rows.length - 1) / 3), Math.floor(2 * (rows.length - 1) / 3),
      rows.length - 1].forEach(function (i) {
      var label = elt('text', { x: xpos(i), y: 285,
        'text-anchor': i === 0 ? 'start' : (i === rows.length - 1 ? 'end' : 'middle'),
        fill: '#345365', 'font-size': 12 });
      label.textContent = rows[i].date;
    });
    var selected = HISTORY_LAKES.filter(function (lake) { return lake[0] === key; })[0];
    svg.setAttribute('aria-label', (selected ? selected[1] : key) + ', ' + history.seasonLabel +
      ': measured daily percent against the NOAA GLERL calendar-day mean and historical range');
    rows.forEach(function (r) {
      table.appendChild(historyTableRow([
        r.date, historyNumber(r.current), historyNumber(r.mean),
        historyNumber(r.min), historyNumber(r.max), String(r.yearsOfRecord)
      ]));
    });
  }

  function svgText(x, y, text, size) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    e.setAttribute('x', x); e.setAttribute('y', y);
    e.setAttribute('font-size', size); e.setAttribute('fill', '#345365');
    e.textContent = text; return e;
  }

  function historyTableRow(cells) {
    var tr = document.createElement('tr');
    cells.forEach(function (text, i) {
      tr.appendChild(historyNode(i ? 'td' : 'th', text));
    });
    return tr;
  }

  function historyRangeCell(row) {
    var cell = historyNode('td');
    if (!row || row.min === null || row.max === null) {
      cell.textContent = 'No measured range'; return cell;
    }
    var track = historyNode('div', undefined, 'ice-range');
    var span = historyNode('span', undefined, 'ice-fill');
    span.style.left = Math.max(0, Math.min(100, row.min)) + '%';
    span.style.width = Math.max(0, Math.min(100, row.max - row.min)) + '%';
    track.appendChild(span);
    var mean = historyNode('span', undefined, 'ice-mean');
    mean.style.left = Math.max(0, Math.min(100, row.mean)) + '%';
    mean.title = 'Long-term mean ' + historyNumber(row.mean);
    track.appendChild(mean);
    if (row.current !== null) {
      var marker = historyNode('span', undefined, 'ice-today');
      marker.style.left = Math.max(0, Math.min(100, row.current)) + '%';
      marker.title = 'Observed ' + historyNumber(row.current);
      track.appendChild(marker);
    }
    cell.appendChild(track);
    var legend = historyNode('div', undefined, 'ice-range-legend');
    legend.appendChild(historyNode('span', 'Min ' + historyNumber(row.min) +
      ' (' + row.minYear + ')'));
    legend.appendChild(historyNode('span', 'Mean ' + historyNumber(row.mean)));
    legend.appendChild(historyNode('span', 'Max ' + historyNumber(row.max) +
      ' (' + row.maxYear + ')'));
    cell.appendChild(legend);
    return cell;
  }

  function renderObservedChange(history) {
    var board = document.getElementById('hist-board');
    if (!board) return;
    var host = document.getElementById('hist-observed-change');
    if (!host) {
      host = historyNode('section'); host.id = 'hist-observed-change';
      host.setAttribute('aria-labelledby', 'hist-change-heading');
      var section = board.closest('section');
      if (!section) return;
      section.after(host);
    }
    host.replaceChildren();
    var heading = historyNode('h2', 'Where the ice is changing');
    heading.id = 'hist-change-heading'; host.appendChild(heading);
    var change = history && history.observedChange;
    var age = change && change.observedAt ? Date.now() - Date.parse(change.observedAt + 'T00:00:00Z') : NaN;
    if (!change || change.state !== 'observed' || !Number.isFinite(age) || age < 0 || age > 48 * 3600000) {
      host.appendChild(historyNode('p', change && change.state === 'off-season' ? 'The seasonal observation record is not active.' : 'Recent NOAA ice observations are unavailable. No change is inferred.'));
      return;
    }
    var labels = Object.fromEntries(HISTORY_LAKES);
    var signed = function (n) { return (n > 0 ? '+' : '') + n.toFixed(1) + ' pp'; };
    host.appendChild(historyNode('p', 'Latest NOAA observation: ' + change.observedAt + '. Changes are measured between exact calendar dates, in percentage points. They are not forecasts.'));
    if (change.fastestGrowth) host.appendChild(historyNode('p', 'Largest measured seven-day increase: ' + change.fastestGrowth.keys.map(function (k) { return labels[k]; }).join(', ') + ', ' + signed(change.fastestGrowth.percentagePoints) + '.'));
    if (change.fastestRetreat) host.appendChild(historyNode('p', 'Largest measured seven-day decrease: ' + change.fastestRetreat.keys.map(function (k) { return labels[k]; }).join(', ') + ', ' + signed(change.fastestRetreat.percentagePoints) + '.'));
    var wrapper=historyNode('div', undefined, 'tbl-wrap');
    var table=historyNode('table', undefined, 'ice-record-board');
    table.appendChild(historyNode('caption', 'Measured lake-wide ice cover and change'));
    var head=historyNode('thead'), hr=historyNode('tr');
    ['Lake or basin','Ice cover','1 day','3 days','7 days','Historical median'].forEach(function (s) { var th=historyNode('th',s); th.setAttribute('scope','col');hr.appendChild(th); });
    head.appendChild(hr);table.appendChild(head);
    var tbody=historyNode('tbody');
    change.lakes.forEach(function (r) {
      var tr=historyTableRow([labels[r.key], historyNumber(r.cover)].concat([1,3,7].map(function (days) { var pair=r.changes[days]; return pair ? signed(pair.percentagePoints) : 'Not measured'; }), [r.reference ? historyNumber(r.reference.median) + ' (' + r.reference.yearsOfRecord + ' winters)' : 'Not available']));
      tr.firstChild.setAttribute('scope','row'); tbody.appendChild(tr);
    });
    table.appendChild(tbody);wrapper.appendChild(table);host.appendChild(wrapper);
    host.appendChild(historyNode('p','Lake-wide coverage cannot establish safe ice thickness or local conditions. Wind can move and break ice; air temperatures alone cannot predict local safety. See the official NOAA and Michigan DNR sources below.','note'));
  }

  function renderHistory(server) {
    var history = server && server.history;
    var el = document.getElementById('hist-detail');
    var board = document.getElementById('hist-board');
    var season = document.getElementById('hist-offseason');
    var stamp = document.getElementById('hist-stamp');
    if (!el || !board) return;
    renderObservedChange(history);
    board.replaceChildren();
    if (!history || !history.lakes) {
      el.textContent = 'NOAA GLERL is not reachable right now. No current ice percentage is inferred.';
      board.appendChild(historyTableRow(['Historical comparison unavailable', '', '']));
      if (stamp) stamp.textContent = 'Source: NOAA GLERL daily ice climatology.';
      return;
    }
    var today = detroitDay(Date.now());
    // A prior-day cached record can still be explored as history, but not as today.
    var currentDay = history.observedDate === today;
    var off = !!history.offSeason;
    if (season) {
      season.hidden = !off;
      if (off) season.textContent = 'The record has no rows for today during the off season. ' +
        'The board shows the previous ice year\'s measured peak instead, where available.';
    }
    el.textContent = off
      ? 'Off season: last measured ice-year peaks, not ice cover today.'
      : 'Daily ice coverage for ' + history.observedDate +
        (currentDay ? '. Unmeasured values are left blank, never reported as 0%.' : '. Older cached record, not today. Current values are withheld.');
    HISTORY_LAKES.forEach(function (lake) {
      var key = lake[0], row = history.lakes[key];
      var tr = document.createElement('tr');
      var name = historyNode('th', lake[1]);
      name.setAttribute('scope', 'row'); tr.appendChild(name);
      var current = historyNode('td');
      if (off) {
        var peak = history.peaks && history.peaks[key];
        current.appendChild(historyNode('strong', peak ? historyNumber(peak.value) : 'Not measured',
          'ice-number'));
        current.appendChild(historyNode('small', peak ? ('Peak in ice year ' + history.iceYear +
          ' on ' + peak.date) : 'No recorded peak for the previous ice year'));
      } else {
        current.appendChild(historyNode('strong', row && currentDay ? historyNumber(row.current) : 'Not measured',
          'ice-number'));
        var detail;
        if (currentDay && row && row.current !== null && row.rank !== null)
          detail = 'More ice than ' + row.lowerCount + ' of ' + row.yearsOfRecord +
            ' measured winters (rank ' + row.rank + ' of ' + row.yearsOfRecord + ' ascending)';
        else detail = 'No current-day NOAA measurement; the record does not imply 0%.';
        current.appendChild(historyNode('small', detail));
        if (row && row.lastYearValue !== null)
          current.appendChild(historyNode('small',
            'Same date last ice year: ' + historyNumber(row.lastYearValue)));
        if (row && row.seasonPeak)
          current.appendChild(historyNode('small',
            'Season-to-date peak: ' + historyNumber(row.seasonPeak.value) + ' on ' +
              row.seasonPeak.date));
      }
      tr.appendChild(current);
      tr.appendChild(historyRangeCell(off || !currentDay ? null : row));
      board.appendChild(tr);
    });
    if (stamp) stamp.textContent = 'NOAA GLERL; ' + history.yearsAvailable +
      ' ice years available across the archive. Comparison counts include only actual measurements on each date. ' +
      'Current values require an observation dated today.';
    var selector = document.getElementById('hist-lake-selector');
    if (selector) {
      selector.onchange = function () { seasonChart(history, selector.value); };
      seasonChart(history, selector.value);
    } else seasonChart(history, 'total');
  }

  // This report shares the board and selected water responses. Never fill a
  // missing local observation with the parent lake, a forecast or a saved value.
  function waterReading(region, chartData, coldData, obs, now, daily) {
    var lines = [], chartSeen = false;
    function add(title, note) { lines.push([title, note]); }
    function stamp(value) {
      return new Date(value).toLocaleString('en-US', { timeZone:'America/Detroit', month:'short',
        day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short' });
    }
    if (!inIceSeason(new Date(now))) {
      add('Outside the November–March season', 'Winter chart readings and cold totals are paused.');
      return {lines:lines, dated:false, chart:false};
    }
    var chart = regional(chartData,region.slug);
    if (!region.lake) {
      add('No regional ice chart for this inland water.', 'The nearby station measures air temperature. Ice cover is unknown.');
    } else if (chartData === undefined) {
      add('Checking the regional chart…', 'The water report is available below.');
    } else if (usableRegional(chart)) {
      var report=offshoreReading(chart);
      add(report.title,(report.detail?report.detail+'\n':'')+'U.S. National Ice Center · '+stamp(chart.validAt));
      chartSeen = true;
    } else {
      var expired = chart && Date.parse(chart.validAt) <= now - 48*3600000;
      add('Local ice cover unknown', expired ? 'The last ice chart is too old to use.'
        : 'No recent chart reading is available here.');
    }
    var cold = coldMap(coldData,now)[region.slug];
    var hasAir = weatherRecent(obs,now) && obs.region.slug === region.slug && obs.celsius && Number.isFinite(obs.tempF);
    var air = hasAir ? Math.round(obs.tempF) + '°F air · NWS ' + region.nws + ' · ' + stamp(obs.obsTime) : '';
    if (cold) {
      var comparison = '';
      if (cold.normal !== null) {
        var diff = cold.afdd - cold.normal;
        comparison = diff ? ' · ' + Math.abs(diff) + (diff > 0 ? ' above' : ' below') + ' the 10-year average' : ' · at the 10-year average';
      }
      var day = new Date(cold.latestDate+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
      var trend = Number.isFinite(cold.change72h) ? (cold.change72h === 0 ? 'No change' :
        (cold.change72h > 0 ? 'Up ' : 'Down ') + Math.abs(cold.change72h) + ' °F-days') + ' in 3 days · ' : '';
      add('Cold index · ' + cold.afdd + ' °F-days' + comparison,
        trend + 'ACIS ' + cold.station + ' through ' + day + (air ? ' · ' + air : ''));
    } else if (hasAir) {
      add(Math.round(obs.tempF) + '°F air temperature', 'NWS ' + region.nws + ' · ' + stamp(obs.obsTime));
    } else if (daily && daily.date===new Date(Date.parse(detroitDay(now)+'T12:00:00Z')-86400000).toISOString().slice(0,10)) {
      add('Yesterday’s air · '+daily.low+'–'+daily.high+'°F',daily.station+' · ACIS · '+daily.date);
    } else {
      daily=null;
      add(coldData === undefined || obs === undefined ? 'Checking station weather…' : 'Current air reading unavailable',
        'Nearby station · ' + region.nws);
    }
    return {lines:lines, dated:!!(chartSeen || cold || hasAir || daily), chart:chartSeen};
  }

  function setupWaterPicker(chartTask,coldTask,weatherTasks) {
    var picker = document.getElementById('water-picker');
    if (!picker) return;
    set('season-stage', inIceSeason(new Date()) ? 'Ice season' : 'Off season');
    var key = 'ciz:michigan-ice:water:v1';
    var detail = document.getElementById('water-detail'), reading = document.getElementById('water-reading');
    var reset=document.getElementById('water-reset');
    var full = document.getElementById('water-full'), save = document.getElementById('water-save');
    var feedback = document.getElementById('water-feedback'), mapLink = document.getElementById('water-map');
    var selected, saved, charts, cold, weather = {}, buttons = [], previous, pendingEvent, pendingChart;
    var extras = {}, daily = {}, options = optionsByWater;
    var bySlug = function (slug) { return options.find(function (r) { return r.slug === slug; }); };
    function remembered() {
      try { return bySlug(localStorage.getItem(key)); } catch (_) { return null; }
    }
    function count(event) {
      // Fixed aggregate events only. A view, a click and a dated result are separate.
      try {
        if (typeof window.gtag === 'function') window.gtag('event',event,{
          page_location:location.origin+'/michigan-ice/',page_referrer:'',transport_type:'beacon'
        });
        if (typeof window.va === 'function') window.va('event',{name:event});
      } catch (_) { /* A blocked measurement must never prevent a local check. */ }
    }
    function packet(r) { return r.bayOnly || Object.hasOwn(extras,r.slug) ? extras[r.slug] : charts; }
    // A refreshed local file supersedes the original selector reading.
    document.addEventListener('ice-water-update',function(event){
      var update=event.detail;
      if(!selected||update.slug!==selected.slug)return;
      if(update.kind==='weather'){
        daily[selected.slug]=update.daily;
        render();
        return;
      }
      if(!selected.lake)return;
      var c=regional(update.packet,selected.slug);
      extras[selected.slug]=!update.chart&&usableRegional(c)?null:update.packet;
      render();
    });
    function visibleResult() {
      if (!(pendingEvent || pendingChart) || document.hidden || reading.dataset.dated !== 'yes') return;
      var bounds = reading.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight || bounds.height <= 0) return;
      var current = waterReading(selected,packet(selected),cold,weather[selected.slug],Date.now(),daily[selected.slug]);
      if (pendingEvent && current.dated) {
        count(pendingEvent);
        pendingEvent = null;
      }
      // Weather may arrive first. Count the chart separately when it becomes visible,
      // without crediting the same pick twice or counting a restored preference.
      if (pendingChart && current.chart) {
        count('ice_chart_seen');
        pendingChart = false;
      }
    }
    if (window.IntersectionObserver) {
      new IntersectionObserver(visibleResult,{threshold:1}).observe(reading);
    } else window.addEventListener('scroll',visibleResult,{passive:true});
    function showMapOption() {
      var list = document.getElementById('ice-ex-region');
      mapLink.hidden = !(selected && selected.lake && list && list.querySelector('option[value="'+selected.slug+'"]'));
    }
    function saveLabel() {
      save.querySelector('span').textContent = saved === selected ? 'Saved' : 'Save';
      var action = saved === selected ? 'Saved · remove' : saved ? 'Save instead of '+saved.short : 'Save';
      save.setAttribute('aria-label',action + ' · ' + selected.short + ' on this device');
      save.setAttribute('aria-pressed',String(selected === saved));
    }
    // Preview only the waters already in the shared response. A point
    // count describes sampling coverage, never a percent of a lake.
    function overview(){
      var scan=document.getElementById('water-scan');
      if(!scan)return;
      reset.hidden=!selected;
      scan.hidden=!!selected||!inIceSeason(new Date());
      if(scan.hidden)return;
      var rows=document.getElementById('scan-rows');
      var group=REGIONS.filter(function(r){return r.lake;});
      var chartRows=group.map(function(r){
        var c=regional(packet(r),r.slug);
        if(packet(r)===undefined)return [r.short,'Checking…',''];
        if(!usableRegional(c))return [r.short,'Unknown','No recent chart'];
        var date=new Date(c.validAt).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Detroit'});
        var state=c.rangeLabel==='ice-free water'?'No ice shown':c.rangeLabel.includes(' to ')?'Mixed cover':c.rangeLabel;
        return [r.short,state,c.samplesMatched+' of '+c.samplesExpected+' · '+date];
      });
      var key=JSON.stringify(chartRows);
      if(rows.dataset.state===key)return;
      rows.dataset.state=key;
      document.getElementById('scan-note').textContent='Counts show how many offshore spots the U.S. National Ice Center chart covered. Ice near shore can differ.';
      rows.replaceChildren();
      chartRows.forEach(function(values,index){
        var row=document.createElement('button');
        row.type='button';
        row.addEventListener('click',function(){
          var button=buttons.find(function(b){return b.dataset.water===group[index].slug;});
          button.focus({preventScroll:true});
          button.click();
        });
        values.forEach(function(text,i){
          var cell=document.createElement(['b','span','small'][i]);
          cell.textContent=text;row.append(cell);
        });
        rows.append(row);
      });
    }
    function render() {
      overview();
      var check=document.getElementById('water-check');
      var inactive=!selected||!inIceSeason(new Date())||!document.getElementById('br-check');
      check.hidden=inactive;
      document.getElementById('water-radar').hidden=inactive;
      document.getElementById('water-sky').hidden=inactive;
      if(inactive)document.getElementById('water-wind').hidden=true;
      if (charts !== undefined) buttons.forEach(function (btn) {
        var region = bySlug(btn.dataset.water);
        if (!region.lake) return;
        if (region.bayOnly && packet(region) === undefined) return;
        var chart = regional(packet(region),region.slug);
        var label = !inIceSeason(new Date()) ? 'Off season' : usableRegional(chart) ?
          'Chart · ' + new Date(chart.validAt).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Detroit'}) :
          'No recent chart';
        var note = btn.querySelector('small');
        if (note.textContent !== label) note.textContent = label;
      });
      if (!selected) return;
      var view = waterReading(selected,packet(selected),cold,weather[selected.slug],Date.now(),daily[selected.slug]);
      var signature = JSON.stringify([selected.slug,view]);
      if (signature !== previous) {
        var title = document.createElement('h3');
        title.textContent = selected.short;
        reading.replaceChildren(title);
        view.lines.forEach(function (line) {
          var row = document.createElement('p'), label = document.createElement('strong'), note = document.createElement('small');
          label.textContent = line[0];
          note.textContent = line[1];
          row.append(label,note);
          reading.append(row);
        });
        reading.dataset.dated = view.dated ? 'yes' : 'no';
        previous = signature;
      }
      if ((view.dated && pendingEvent) || (view.chart && pendingChart)) requestAnimationFrame(visibleResult);
    }
    function choose(r,origin) {
      selected = r;
      var manual = origin === 'pick';
      pendingEvent = manual ? 'ice_water_check' : origin === 'saved' ? 'ice_water_revisit' : null;
      pendingChart = manual && !!r.lake;
      if (manual) {
        count('ice_water_pick');
        // A shared link should continue to represent what the visitor selected.
        var url=new URL(location.href);
        if(url.searchParams.has('ice-region')){
          url.searchParams.set('ice-region',r.slug);
          history.replaceState(history.state,'',url);
        }
      }
      if (pendingChart) count('ice_chart_pick');
      buttons.forEach(function (btn) { btn.setAttribute('aria-pressed',String(btn.dataset.water === r.slug)); });
      if (r.bayOnly) {
        var task=fetchNow(r.slug);
        extras[r.slug]=undefined;
        task.then(function(data){if (selected === r && window.__selectedIceBay.task === task) {extras[r.slug]=data;render();}});
        fetchObs(r).then(function(o){weather[r.slug]=o;render();});
        selectBay(r.slug,task);
      } else if(r.slug==='saginaw-bay'){
        // The shared file may be cached with a failed NWS request. Retry
        // once on selection, without losing a good chart if NWS is down.
        var local=chartTask.then(function(shared){
          if(selected!==r||!inIceSeason(new Date()))return shared;
          var age=Date.now()-Date.parse(shared?.generatedAt);
          if(!(age>=0&&age<3*3600000)&&shared?.generatedAt)return fetchNow(r.slug);
          if(shared?.forecast?.region===r.slug&&forecastRecent(shared.forecast,Date.now()))return shared;
          return fetchNow(r.slug).then(function(fallback){
            var recent=regional(fallback,r.slug),original=regional(shared,r.slug);
            if(!usableRegional(original))return fallback||shared;
            if(usableRegional(recent)&&Date.parse(recent.validAt)>Date.parse(original.validAt))return fallback;
            return fallback?.forecast?.region===r.slug?{...shared,forecast:fallback.forecast}:shared;
          });
        });
        selectBay(r.slug,local);
      } else selectBay(r.slug,null);
      full.href = waters[r.slug].page ? r.url : '#bay-report';
      full.setAttribute('aria-label','Full report for '+r.short);
      detail.hidden = false;
      feedback.textContent = origin === 'saved' ? 'Your saved water on this device.' : '';
      saveLabel();
      showMapOption();
      render();
      // Move only on a deliberate selection. Never steal scroll on a late
      // network response, an automatic restore or a link into the map.
      if (manual && picker.getBoundingClientRect().bottom > window.innerHeight) {
        picker.scrollIntoView({block:'end',behavior:'instant'});
      }
    }
    reset.addEventListener('click',function(){
      var active=buttons.find(function(b){return b.dataset.water===selected?.slug;});
      selected=null;previous=null;pendingEvent=null;pendingChart=false;
      buttons.forEach(function(b){b.setAttribute('aria-pressed','false');});
      detail.hidden=true;
      selectBay(null,null);
      var url=new URL(location.href);
      url.searchParams.delete('ice-region');
      if(['#bay-report','#br-check','#br-radar','#br-sky'].includes(url.hash))url.hash='';
      history.replaceState(history.state,'',url);
      render();
      active?.focus({preventScroll:true});
    });
    save.addEventListener('click',function () {
      var remove = saved === selected;
      try {
        if (remove) localStorage.removeItem(key);
        else localStorage.setItem(key,selected.slug);
        saved = remembered();
        saveLabel();
        feedback.textContent = remove ? 'Saved water removed.' : selected.short+' will open on your next visit here.';
      } catch (_) { feedback.textContent = 'This browser could not change your saved water.'; }
    });
    document.addEventListener('ice-map-controls-ready',showMapOption);
    document.addEventListener('ice-local-ready',render);
    mapLink.addEventListener('click',function () {
      var select = document.getElementById('ice-ex-region');
      if (!select || !selected.lake) return;
      if (select.value !== selected.slug) {
        select.value = selected.slug;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
      select.focus({preventScroll:true});
      select.scrollIntoView({block:'start'});
    });
    picker.querySelectorAll('a[data-water]').forEach(function (link) {
      var region = bySlug(link.dataset.water);
      if (!region) return;
      var button = document.createElement('button');
      button.type = 'button';
      button.dataset.water = region.slug;
      button.setAttribute('aria-controls','water-detail');
      button.setAttribute('aria-pressed','false');
      button.append(...link.childNodes);
      button.addEventListener('click',function () { choose(region,'pick'); });
      link.replaceWith(button);
      buttons.push(button);
    });
    saved = remembered();
    var query = new URLSearchParams(location.search);
    if (query.has('ice-region')) {
      var requested = bySlug(query.get('ice-region'));
      if (requested) choose(requested,'link');

    } else if (saved) choose(saved,'saved');
    try {
      if (!selected && (query.get('ice-region')==='burt-mullett' || localStorage.getItem(key)==='burt-mullett')) {
        var notice=document.createElement('p');
        notice.className='note';
        notice.textContent='Burt and Mullett now have separate reports. Choose a lake and save it to update your selection.';
        picker.querySelector('.water-options').after(notice);
        picker.addEventListener('click',function(){notice.remove();},{once:true});
      }
    } catch (_) { /* Storage is optional. */ }
    chartTask.then(function (value) { charts = value; render(); });
    coldTask.then(function (value) { cold = value; render(); });
    weatherTasks.forEach(function (task,i) {
      task.then(function (value) { weather[REGIONS[i].slug] = value; render(); });
    });
    // Never retain the observation itself. Re-evaluate source age in open or restored tabs.
    window.setInterval(function () { if (!document.hidden) render(); },60000);
    window.addEventListener('pageshow',function () {
      saved = remembered();
      if (selected) saveLabel();
      render();
    });
    window.addEventListener('focus',render);
    document.addEventListener('visibilitychange',function () { if (!document.hidden) render(); });
  }

  function boot() {
    var regionEl = document.getElementById('region-live');
    var isIndex = !!document.getElementById('board');
    var isHistory = !!document.getElementById('hist-detail');

    if (regionEl) {
      var slug = regionEl.getAttribute('data-region');
      var reg = REGIONS.filter(function (r) { return r.slug === slug; })[0];
      var choices=Object.keys(waters).filter(function(id){return waters[id].page===slug;});
      var requested=new URLSearchParams(location.search).get('ice-region');
      var water=choices.includes(requested)?requested:choices[0];
      var regionalTask=fetchNow(water||slug);
      if (water) selectBay(water,regionalTask);
      document.querySelectorAll('[data-lake]').forEach(function(link){
        if(link.dataset.lake===water)link.setAttribute('aria-current','page');
      });
      Promise.all([fetchServer(), regionalTask, reg ? fetchObs(reg) : Promise.resolve(null)])
        .then(function (res) {
          watchEvidence(res[0],res[1],[res[2]],function(server,data,obs){renderRegion(slug,server,data,obs[0]);});
          publishNowData(res[1]);
        });
      return;
    }

    if (isIndex) {
      var coldTask = fetchServer(), chartTask = fetchNow(), weatherTasks = REGIONS.map(fetchObs);
      setupWaterPicker(chartTask,coldTask,weatherTasks);
      chartTask.then(publishNowData);
      Promise.all([coldTask, chartTask, Promise.all(weatherTasks)])
        .then(function (res) {
          watchEvidence(res[0],res[1],res[2],renderIndex);
        });
      return;
    }

    if (isHistory) { fetchServer().then(function(server){watchEvidence(server,null,[],renderHistory);}); return; }

    fetchServer().then(function (server) {
      var now = new Date();
      var c = coldMap(server)['saginaw-bay'];
      var s = stageFor(c ? c.afdd : null, now, null);
      set('season-stage', s.label);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

// An independent progressive enhancement. Base report and safety copy work without it.
(function () {
  var region = document.getElementById('region-live');
  var waters = JSON.parse(document.getElementById('ice-waters')?.textContent || '{}');
  if (!document.getElementById('board') && !waters[region?.dataset.region]?.lake) return;
  // Carry the generator's content-based bundle version into the enhancement.
  // Otherwise an old freeze-up.js can survive a fresh ice.js in the device cache.
  var script = document.currentScript;
  var version = script && new URL(script.src, location.href).searchParams.get('v');
  var s = document.createElement('script');
  s.src = '/michigan-ice/freeze-up.js' + (version ? '?v=' + encodeURIComponent(version) : '');
  s.defer = true;
  document.head.appendChild(s);
})();
