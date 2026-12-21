(function () {
  'use strict';
  var sel = document.getElementById('tpSpot');
  if (!sel) return;
  var statusEl = document.getElementById('tpStatus');
  var result = document.getElementById('tpResult');
  var KEY = 'tidepoolFinder.lastSpot.v1';
  var seq = 0;

  function $(id) { return document.getElementById(id); }
  function text(id, v) { var el = $(id); if (el) el.textContent = v; }
  function status(msg) { statusEl.textContent = msg || ''; }
  function fmtHr(h) { var r = Math.floor(h) % 24; return r === 0 ? '12 a.m.' : r === 12 ? '12 p.m.' : r > 12 ? (r - 12) + ' p.m.' : r + ' a.m.'; }
  function fmtDate(ds) {
    var p = String(ds || '').split('-');
    if (p.length !== 3) return ds || '';
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12));
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function row(k, v) {
    var li = document.createElement('li');
    var a = document.createElement('span'); a.textContent = k;
    var b = document.createElement('span'); b.textContent = v;
    li.appendChild(a); li.appendChild(b);
    return li;
  }

  var refresh = $('tpRetry');
  var source = $('tpSource');
  var current = null, timer;
  var station = function () { return sel.selectedOptions[0].dataset.station; };
  function ft(n) { return (n>0?'+':'')+n.toFixed(2)+' ft'; }
  function localTime(time) {
    var parts=time.slice(11).split(':');
    return (+parts[0]%12||12)+':'+parts[1]+(+parts[0]<12?' AM':' PM');
  }
  function reading(value, time) {
    return Number.isFinite(value) && time ? ft(value)+' at '+localTime(time) : 'Unavailable';
  }
  function render(d) {
    var w = d.nextWindow, today = d.days[0], tomorrow = d.days[1];
    text('tpPlaceName',d.name+' ('+d.state+')');
    var headline;
    if (w) {
      var when = w.date===today.date?'today':'tomorrow';
      headline = w.ongoing ? 'Low water forecast until '+w.end+' today'
        : 'Low water '+when+'\n'+w.start+' to '+w.end;
    } else if (today.state==='unknown') headline = 'Today’s hourly forecast is incomplete';
    else if (today.state==='elapsed') headline = 'Today’s daylight lows have passed';
    else headline = 'No sustained daylight low today';
    $('tpVerdict').setAttribute('data-level',w?'prediction':'caution');
    text('tpVerdict',headline);
    var note = today.state==='unknown' && w ? 'Today’s hourly forecast is incomplete. ' : '';
    if (!w) note += tomorrow.state==='unknown' ? 'Tomorrow’s hours are unconfirmed. ' : 'No continuous low appears tomorrow. ';
    if (d.spotId==='acadia-bar-island') note += 'These are Bar Harbor tide predictions. Check Acadia’s notices before considering a crossing.';
    else note += 'These times follow the predicted tide. Waves and local conditions can keep rocks underwater.';
    text('tpNote',note);
    var facts = $('tpFacts');
    facts.replaceChildren();
    if (w && Number.isFinite(w.minPredFt)) facts.appendChild(row('Lowest hourly prediction',ft(w.minPredFt)+' · '+fmtDate(w.date)));
    facts.appendChild(row('Latest gauge reading',reading(d.observedFt,d.observedAt)));
    if (Number.isFinite(d.anomalyFt)) facts.appendChild(row('Difference at that hour',ft(d.anomalyFt)+' vs. prediction'));
    facts.appendChild(row('Local low tide filter',ft(d.exposeFt)+' MLLW or lower'));
    if (d.tideClass==='KING / SPRING TIDE') facts.appendChild(row('Tidal range','Possible king or spring tide'));
    if (d.waterTempF!=null) facts.appendChild(row('Water temperature',d.waterTempF.toFixed(1)+'°F at '+localTime(d.waterTempAt)));
    var hrsEl = $('tpHours');
    hrsEl.replaceChildren();
    d.curve.filter(function(p){return p.ms>=Date.now();}).slice(0,24).forEach(function(p){
      var li=document.createElement('li');
      li.className=!p.isDaylight?'dark':p.exposed?'open':'';
      [p.hour===0 || !hrsEl.childElementCount ? fmtDate(p.date)+' · '+fmtHr(p.hour) : fmtHr(p.hour),
        ft(p.predFt),!p.isDaylight?'dark':p.exposed?'low':'higher'].forEach(function(label,i) {
        var part=document.createElement(i===1?'b':'span');
        part.textContent=label;
        li.appendChild(part);
      });
      hrsEl.appendChild(li);
    });
    hrsEl.hidden=hrsEl.previousElementSibling.hidden=!hrsEl.childElementCount;
    hrsEl.scrollLeft=0;
    var tb=$('tpCal');
    tb.replaceChildren();
    $('tpCalWrap').hidden=!d.calendar.length;
    d.calendar.forEach(function(c){
      var tr=document.createElement('tr');
      [fmtDate(c.date),c.time,ft(c.predictedFt),c.predictedFt<0?'Minus':'Low'].forEach(function(val,i){
        var cell=document.createElement(i?'td':'th');
        if (!i) cell.scope='row';
        cell.textContent=val;
        tr.appendChild(cell);
      });
      tb.appendChild(tr);
    });
    text('tpMeta','NOAA station '+d.station+' · Local times. The last qualifying hour is not a crossing or turnaround time. ');
    if (d.authorityUrl && d.authorityUrl.startsWith('https://')) {
      var link=document.createElement('a');
      link.href=d.authorityUrl;
      link.textContent='Official site';
      $('tpMeta').appendChild(link);
    }
    result.hidden=false;
  }
  function hide(message) {
    clearTimeout(timer);
    current=null;
    result.hidden=true;
    status(message);
    refresh.textContent='Try again';
  }
  function expire() {
    if (!current) return;
    clearTimeout(timer);
    var left=current.expiresMs-Date.now();
    if (left<=0 || current.checkedMs>Date.now()+30000) {
      hide('This check has expired. Refresh for the remaining daylight hours.');
      refresh.textContent='Refresh tides';
    } else timer=setTimeout(expire,left);
  }
  function load(id) {
    var my=++seq;
    hide('Checking NOAA tide predictions…');
    refresh.hidden=false;
    refresh.setAttribute('aria-busy','true');
    refresh.textContent='Checking…';
    source.href='https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id='+station();
    fetch('/api/fieldstate-live?domain=tidepool&id='+encodeURIComponent(id)+'&v=2.3',{cache:'no-store'})
      .then(function(r){if(!r.ok) throw Error(); return r.json();})
      .then(function(d){
        if (my!==seq) return;
        var now=Date.now();
        if (d.version!=='tidepool-2.3' || d.spotId!==id || d.station!==station() ||
            !Number.isSafeInteger(d.checkedMs) || !Number.isSafeInteger(d.expiresMs) ||
            d.checkedMs>now+30000 || d.expiresMs<=now || d.expiresMs<=d.checkedMs ||
            d.expiresMs-d.checkedMs>600000 || (d.nextWindow && !(d.nextWindow.endMs>now))) {
          hide('These tide times could not be verified. Refresh or check NOAA.');
          return;
        }
        current=d;
        status('');
        render(d);
        expire();
        refresh.textContent='Refresh tides';
        try { localStorage.setItem(KEY,id); } catch(e) {}
      }).catch(function(){
        if(my===seq) hide('NOAA tide times are unavailable. Try again or check the station directly.');
      }).finally(function(){if(my===seq) refresh.removeAttribute('aria-busy');});
  }
  refresh.addEventListener('click',function(){if (!refresh.hasAttribute('aria-busy')) load(sel.value);});
  document.addEventListener('visibilitychange',expire);
  window.addEventListener('pageshow',expire);

  sel.addEventListener('change', function () {
    try { history.replaceState(null, '', '?spot=' + encodeURIComponent(sel.value)); } catch (e) {}
    load(sel.value);
  });

  document.querySelectorAll('[data-tp-pick]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var id = a.getAttribute('data-tp-pick');
      sel.value = id;
      try { history.replaceState(null, '', '?spot=' + encodeURIComponent(id)); } catch (e) {}
      load(id);
    });
  });

  var qSpot = new URLSearchParams(location.search).get('spot');
  var saved = '';
  try { saved = localStorage.getItem(KEY) || ''; } catch (e) {}
  var initial = qSpot && Array.from(sel.options).some(function (o) { return o.value === qSpot; }) ? qSpot
    : saved && Array.from(sel.options).some(function (o) { return o.value === saved; }) ? saved
      : sel.value;
  sel.value = initial;
  load(initial);
})();
