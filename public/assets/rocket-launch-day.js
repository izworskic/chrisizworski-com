'use strict';
// Only minute/second targets belong on a visitor's local clock. Published
// date-only values are calendar labels, never instants at midnight.
(function (root) {
  const zones = {
    california: 'America/Los_Angeles', virginia: 'America/New_York',
    florida: 'America/New_York', texas: 'America/Chicago',
    alaska: 'America/Anchorage', hawaii: 'Pacific/Honolulu'
  };
  const precise = m => ['minute','second'].includes(m?.netPrecision) &&
    typeof m.net === 'string' && Number.isFinite(Date.parse(m.net));
  const suspended = m => ['hold','none'].includes(m?.scheduleConfidence?.level) ||
    /hold|scrub|cancel|failure|success|postponed/i.test(m?.status || '');
  function recent(data, now = Date.now()) {
    const age = now - Date.parse(typeof data?.scheduleCheckedAt === 'string' ? data.scheduleCheckedAt : '');
    return data?.scheduleFreshness === 'recent' && age >= -60000 && age <= 75*60000;
  }
  function localWindow(which, zone, now) {
    const format = new Intl.DateTimeFormat('en-US', {
      timeZone:zone, year:'numeric', month:'numeric', day:'numeric', hour:'numeric', hourCycle:'h23'
    });
    function parts(instant) {
      const p = Object.fromEntries(format.formatToParts(instant).map(v => [v.type,v.value]));
      return { day: Date.UTC(+p.year,+p.month-1,+p.day), hour:+p.hour };
    }
    // Compare local civil dates, even on a 23- or 25-hour day.
    const today = parts(now).day;
    return m => {
      if (!precise(m) || suspended(m) || m.sourceStale || Date.parse(m.net) <= now) return false;
      const { day,hour } = parts(Date.parse(m.net));
      if (which === 'tomorrow') return day === today + 86400000;
      if (which === 'tonight') return day === today && hour >= 18;
      return which === 'today' && day === today;
    };
  }
  function target(m, zone) {
    const ms = Date.parse(m?.net || '');
    if (!Number.isFinite(ms)) return 'Time to be announced';
    if (precise(m)) return new Intl.DateTimeFormat('en-US',{
      timeZone:zone, weekday:'short', month:'short', day:'numeric', hour:'numeric',
      minute:'2-digit', timeZoneName:'short'
    }).format(ms);
    const date = {timeZone:'UTC', year:'numeric'};
    if (['month','day','time-tbd','hour'].includes(m.netPrecision)) date.month='short';
    if (['day','time-tbd','hour'].includes(m.netPrecision)) date.day='numeric';
    if (m.netPrecision === 'hour') Object.assign(date,{timeZone:zone,hour:'numeric',timeZoneName:'short'});
    if (!['year','month','day','time-tbd','hour'].includes(m.netPrecision)) return 'Date to be announced';
    return (m.netPrecision === 'hour' ? 'Around ' : '') +
      new Intl.DateTimeFormat('en-US',date).format(ms) + (m.netPrecision === 'hour' ? '' : ' · Time TBD');
  }
  if (!root && typeof module !== 'undefined') {
    module.exports = {recent, precise, suspended, localWindow, target};
    return;
  }
  const doc = root.document;
  const brief = doc.querySelector('[data-launch-brief]');
  const region = brief?.dataset.launchBrief;
  let observation, selected, expired, timer;
  function show(data, mission, replaced = false) {
    if (!brief) return;
    clearTimeout(timer);
    observation = data;
    selected = mission;
    expired = replaced;
    const now = Date.now();
    const valid = data?.ok === true && (region === 'florida' ||
      (data.selectedRegion === region && (!mission || (mission.region === region &&
       mission.id === data.selectedLaunchId && data.regions?.find(r => r.id === region)?.launches?.some(l => l.id === mission.id)))));
    const fresh = valid && recent(data,now) && !mission?.sourceStale;
    const suspendedTarget = suspended(mission);
    const passed = fresh && precise(mission) && Date.parse(mission.net) <= now;
    const header = brief.querySelector('[data-day-heading]');
    const timing = brief.querySelector('[data-day-clock]');
    const detail = brief.querySelector('[data-day-detail]');
    header.textContent = replaced ? 'Linked flight missing · Calendar update' : 'Launch calendar';
    if (!fresh || !mission) {
      timing.textContent = !valid ? 'Schedule unavailable' : !fresh ? 'Schedule needs an update' :
        data.scheduleComplete === false ? 'No flight in this partial list' : 'No flight on this calendar';
      detail.textContent = fresh ? 'Other flights may still be planned. Check the official notices.' :
        'Check the range or operator for the latest time.';
      if (!fresh) return;
    } else {
      const zone = zones[region];
      header.textContent = (replaced ? 'Linked flight missing · ' : '') +
        (passed ? 'Target passed · Check outcome' : 'Listed target · May change');
      if (suspendedTarget) header.textContent = 'Target no longer reliable';
      timing.textContent = suspendedTarget ? mission.status || 'Check launch status' : target(mission,zone);
      detail.textContent = [mission.name, mission.pad].filter(Boolean).join(' · ');
    }
    const ageLimit = Date.parse(data.scheduleCheckedAt) + 75*60000 + 1;
    const next = mission && precise(mission) && !passed ? Math.min(ageLimit, Date.parse(mission.net)) : ageLimit;
    timer = setTimeout(() => show(data,mission,replaced), Math.max(1,next-now));
  }
  function reviseFlorida(mission) {
    if (region !== 'florida' || !selected || mission?.selectedLaunchId !== selected.id ||
        mission.freshness !== 'recent' || !(Date.parse(mission.checkedAt) > Date.parse(observation.scheduleCheckedAt))) return;
    if (mission.presentInUpcoming !== true || ['hold','scrub','overdue','terminal'].includes(mission.level)) {
      show(null,null);
      brief.querySelector('[data-day-clock]').textContent = 'Check the latest launch status';
      brief.querySelector('[data-day-detail]').textContent = mission.label || 'The earlier target may have changed.';
    } else if (mission.targetAt) {
      show({...observation,scheduleCheckedAt:mission.checkedAt},
        {...selected,net:mission.targetAt,netPrecision:mission.netPrecision},expired);
    }
  }
  function pending() {
    if (!brief) return;
    clearTimeout(timer);
    brief.querySelector('[data-day-heading]').textContent = 'Launch calendar';
    brief.querySelector('[data-day-clock]').textContent = 'Checking flight times…';
    brief.querySelector('[data-day-detail]').textContent = '';
  }
  root.RocketDay = {recent,localWindow,target,suspended,show,pending,reviseFlorida};
  if (!brief) return;
  const photo = doc.querySelector('.vg-hero-photo img, .sb-hero-photo img, .hero-photo img');
  if (photo) {
    const hide = () => photo.parentElement.classList.add('day-photo-failed');
    photo.addEventListener('error',hide,{once:true});
    if (photo.complete && !photo.naturalWidth) hide();
  }
  // Link to the existing place descriptions without JS. With the map ready,
  // select the same place through its own controller and bring it into view.
  brief.addEventListener('click',event => {
    const link = event.target.closest('a[data-day-place]');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const map = doc.querySelector('#vg-viewing-map, #sb-map, #w-map');
    if (!map?.querySelector('.leaflet-map-pane')) return;
    const place = link.dataset.dayPlace;
    if (region === 'california') doc.querySelector('[data-map-filter="all"][aria-pressed="false"]')?.click();
    const control = doc.querySelector('[data-map-place="'+place+'"],[data-choose="'+place+'"],[data-site-select="'+place+'"]');
    if (!control || control.disabled) return;
    event.preventDefault();
    control.click();
    map.focus({preventScroll:true});
    map.scrollIntoView({block:'center',behavior:'instant'});
  });
})(typeof window === 'undefined' ? null : window);
