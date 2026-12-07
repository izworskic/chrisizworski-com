(() => {
  'use strict';
  const segments = [
    { id:'bay', name:'Bay City → Standish', codes:['MIC017','MIZ048','MIC011','MIZ042'] },
    { id:'west', name:'West Branch → Roscommon', codes:['MIC129','MIZ035','MIC143','MIZ034'] },
    { id:'north', name:'Grayling → Gaylord', codes:['MIC039','MIZ028','MIC137','MIZ022'] },
    { id:'straits', name:'Indian River → Mackinaw City', codes:['MIC031','MIZ017','MIC047','MIZ016'] }
  ];
  const weatherEvents = new Set([
    'Blizzard Warning','Winter Storm Warning','Winter Storm Watch','Winter Weather Advisory',
    'Ice Storm Warning','Snow Squall Warning','Lake Effect Snow Warning','Lake Effect Snow Advisory',
    'Lake Effect Snow Watch','Freezing Rain Advisory','Freezing Fog Advisory','Heavy Snow Warning',
    'Extreme Cold Warning','Extreme Cold Watch','Cold Weather Advisory','Wind Chill Warning',
    'Wind Chill Watch','Wind Chill Advisory','High Wind Warning','High Wind Watch',
    'Wind Advisory','Dense Fog Advisory'
  ]);
  const expiry = 5 * 60_000;
  const weatherUrl = 'https://api.weather.gov/alerts/active?area=MI';
  const bridgeUrl = '/api/mackinac';
  const clean = s => typeof s === 'string' ? s.trim() : '';
  const time = s => typeof s === 'string' ? Date.parse(s) : NaN;
  const validCode = s => typeof s === 'string' && /^MI[CZ]\d{3}$/.test(s);
  const inScope = new Set(segments.flatMap(x => x.codes));

  function readWeather(raw, now) {
    if (raw?.type !== 'FeatureCollection' || !Array.isArray(raw.features) ||
        raw.pagination?.next || raw.features.length >= 500) return null;
    const reports = new Map();
    const uncertain = new Set();
    for (const feature of raw.features) {
      const p = feature?.properties;
      if (!p || typeof p.event !== 'string') return null;
      if (!weatherEvents.has(p.event) || p.status === 'Test' || p.status === 'Exercise' ||
          p.status === 'Draft' || p.messageType === 'Cancel') continue;
      const ugc = p.geocode?.UGC;
      const links = Array.isArray(p.affectedZones) ? p.affectedZones.flatMap(url => {
        const m = typeof url === 'string' && /^https:\/\/api\.weather\.gov\/zones\/(?:forecast|county)\/(MI[CZ]\d{3})$/.exec(url);
        return m ? [m[1]] : [];
      }) : [];
      const rawCodes = Array.isArray(ugc) ? ugc.filter(s => typeof s === 'string' && /^[A-Z]{2}[CZ]\d{3}$/.test(s)) : [];
      const codes = [...new Set([...rawCodes.filter(validCode), ...links])];
      const matching = codes.filter(code => inScope.has(code));
      if (!matching.length) {
        // A selected Michigan-feed alert with no usable codes might belong here.
        if (!rawCodes.length && !links.length) return null;
        continue;
      }
      const sent = time(p.sent);
      const expires = time(p.expires);
      const ends = time(p.ends);
      const cutoff = Number.isFinite(ends) ? Math.min(ends, expires) : expires;
      const id = clean(p.id) || clean(feature.id);
      if (p.status !== 'Actual' || !id || !Number.isFinite(sent) || !Number.isFinite(expires) ||
          sent > now + 60_000 || cutoff <= sent) {
        matching.forEach(c => uncertain.add(c));
        continue;
      }
      if (cutoff <= now) continue;
      const report = { event:p.event, sent, cutoff, headline:clean(p.headline).slice(0,220),
        severity:clean(p.severity), codes:matching };
      const prior = reports.get(id);
      if (!prior || prior.sent < sent) reports.set(id, report);
      else if (prior.sent === sent) prior.codes = [...new Set([...prior.codes,...report.codes])];
    }
    const severityOrder = ['Extreme','Severe','Moderate','Minor','Unknown'];
    function priority(x) {const z = severityOrder.indexOf(x.severity);return z < 0 ? severityOrder.length : z;}
    const items = [...reports.values()].sort((a,b) => priority(a)-priority(b) || b.sent-a.sent);
    return segments.map(seg => ({ id:seg.id, partial:seg.codes.some(c => uncertain.has(c)),
      alerts:items.filter(r => r.codes.some(x => seg.codes.includes(x))) }));
  }

  // Only a verified Bridge Authority check inside its window counts (the /mackinac-bridge-live/ rule).
  // An unconfirmed answer's dated reference report is never shown as the current report.
  function readBridge(raw, now) {
    const f = time(raw?.fetched_at);
    const p = raw?.official;
    const v = p?.verification;
    const checked = time(v?.checked_at);
    const stated = time(v?.fresh_until);
    const until = Number.isFinite(stated) ? Math.min(stated, checked + 6 * 60_000) : checked + 6 * 60_000;
    if (!Number.isFinite(f) || f > now + 60_000 || now - f >= expiry || p?.available !== true ||
        v?.state !== 'verified' || !Number.isFinite(checked) || !Number.isFinite(until) ||
        checked > now + 60_000 || now > until ||
        !['open','advisory','escort','partial','closed'].includes(p.level) || !clean(p.title) ||
        !clean(p.message) || !clean(p.updated_text)) return null;
    return { title:clean(p.title).slice(0,160), message:clean(p.message).slice(0,1400),
      issued:clean(p.updated_text).slice(0,180), fetched:f, checked, until };
  }

  function displayDeadline(weather, bridge, now) {
    let earliest = now + expiry;
    if (bridge) earliest = Math.min(earliest, bridge.fetched + expiry, bridge.until);
    for (const report of weather || []) {
      for (const item of report.alerts.slice(0,4)) earliest = Math.min(earliest,item.cutoff);
    }
    return earliest;
  }

  function formatStamp(n) {
    return new Intl.DateTimeFormat('en-US', {
      timeZone:'America/Detroit', month:'short', day:'numeric', hour:'numeric', minute:'2-digit',
      timeZoneName:'short'
    }).format(n);
  }

  async function json(url, signal) {
    const response = await fetch(url, { cache:'no-store', headers:{ accept:url === weatherUrl ? 'application/geo+json' : 'application/json' }, signal });
    if (!response.ok) throw new Error('Source unavailable');
    return response.json();
  }

  function mount(root) {
    const status = root.querySelector('[data-drive-status]');
    const bridge = root.querySelector('[data-drive-bridge]');
    const button = root.querySelector('[data-drive-refresh]');
    let deadline = null, timer = null, active = false;
    const once = new Set();
    function measure(event) {
      if (once.has(event) || typeof window.gtag !== 'function') return;
      try { window.gtag('event',event,{transport_type:'beacon'}); once.add(event); } catch {}
    }
    if (!status || !bridge || !button) return;
    const places = Object.fromEntries(segments.map(s => [s.id, root.querySelector('[data-drive-segment="' + s.id + '"]')]));
    if (Object.values(places).some(x => !x)) return;
    function add(box, tag, str) {
      const el = document.createElement(tag);
      el.textContent = str;
      box.append(el);
    }
    function reset(message) {
      status.textContent = message;
      Object.values(places).forEach(el => { el.textContent = 'Open the official map to check before leaving.'; });
      bridge.textContent = 'Open the Bridge Authority report for vehicle restrictions.';
    }
    function stale() {
      if (deadline === null) return;
      clearTimeout(timer);
      const remaining = deadline - Date.now();
      if (remaining > 0) { timer = setTimeout(stale, remaining); return; }
      deadline = null;
      reset('This check expired. Refresh or use the official links.');
    }
    button.hidden = false;
    button.addEventListener('click', async () => {
      if (active) return;
      active = true;
      measure('i75_winter_drive_check');
      button.disabled = true;
      deadline = null;
      clearTimeout(timer);
      reset('Checking National Weather Service alerts and the latest Bridge Authority report…');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14000);
      try {
        const [wx, mba] = await Promise.allSettled([
          json(weatherUrl,controller.signal),json(bridgeUrl,controller.signal)
        ]);
        const now = Date.now();
        const w = wx.status === 'fulfilled' ? readWeather(wx.value,now) : null;
        const b = mba.status === 'fulfilled' ? readBridge(mba.value,now) : null;
        for (const s of segments) {
          const box = places[s.id];
          box.replaceChildren();
          const report = w?.find(row => row.id === s.id);
          if (!report) { add(box,'p','NWS alert coverage unavailable. Check the official weather map.'); continue; }
          if (report.partial) add(box,'p','Some alert details could not be verified. Check the official weather map.');
          if (!report.alerts.length && !report.partial) add(box,'p','No matching NWS alerts listed.');
          for (const item of report.alerts.slice(0,4)) {
            add(box,'strong',item.event);
            add(box,'p',(item.headline ? item.headline + ' · ' : '') + 'Issued ' + formatStamp(item.sent) +
              ' · bulletin valid through ' + formatStamp(item.cutoff));
          }
          if (report.alerts.length > 4) add(box,'p','More alerts are available on the official weather map.');
        }
        bridge.replaceChildren();
        if (!b) { add(bridge,'p','A current official bridge report could not be verified. Open the Bridge Authority before crossing.'); }
        else {
          add(bridge,'strong',b.title);
          add(bridge,'p',b.message);
          add(bridge,'p','Authority report time: ' + b.issued + ' · verified with the Authority at ' + formatStamp(b.checked));
        }
        status.textContent = w || b ? 'Checked ' + formatStamp(now) + '. MDOT road conditions are not checked here.' :
          'Live weather and bridge evidence is unavailable. Use the official links.';
        if (w || b) {
          measure(w && b ? 'i75_winter_drive_report' : 'i75_winter_drive_partial');
          deadline = displayDeadline(w,b,now);
          stale();
        }
      } finally {
        clearTimeout(timeout);
        active = false;
        button.disabled = false;
      }
    });
    document.addEventListener('visibilitychange',stale);
    window.addEventListener('pageshow',stale);
  }

  if (typeof module === 'object' && module.exports) module.exports = { readWeather, readBridge, displayDeadline, segments, expiry };
  if (typeof document === 'object') {
    const root = document.getElementById('i75-winter-drive');
    if (root) mount(root);
  }
})();
