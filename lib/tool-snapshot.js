'use strict';
const snowCore = require('../public/assets/snow-totals-core');
const escape = value => String(value).replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[ch]);
const text = value => typeof value === 'string' && value.trim().length > 0;
const stamp = (value, zone = 'America/Detroit') => new Date(value).toLocaleString('en-US', {
  timeZone: zone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'
});
const central = value => stamp(value, 'America/Chicago');

// Reserve the full shared-cache interval before a source expires.
function usable(value, now, minutes, ttl) {
  const age = now - Date.parse(value);
  return text(value) && age >= 0 && age <= minutes * 60000 - ttl * 1000;
}

function duluth(html, data, now, ttl) {
  const current = data?.ok && usable(data.checkedAt, now, 15, ttl)
    && Array.isArray(data.candidates) && Array.isArray(data.mapVessels);
  let label = 'Duluth Ship Canal';
  let heading = 'Check the canal camera for the next ship';
  let detail = 'A fresh passage estimate is unavailable. Ships may still be moving through the harbor.';
  if (current) {
    const valid = (v, minutes) => usable(v?.seen, now, minutes, ttl) && Date.parse(v.seen) <= Date.parse(data.checkedAt);
    const candidates = data.candidates.filter(c => {
      if (!valid(c, 15) || !text(c.name) || !['arrival','departure'].includes(c.direction)) return false;
      const mid = Date.parse(c.window?.midpoint);
      return mid > now + ttl * 1000 && Date.parse(c.window.start) <= mid && mid <= Date.parse(c.window.end);
    }).sort((a,b) => Date.parse(a.window.midpoint) - Date.parse(b.window.midpoint));
    const ship = candidates.find(c => c.mmsi && c.mmsi === data.watchPick?.mmsi) || candidates[0];
    label = 'AIS checked ' + central(data.checkedAt);
    if (ship) {
      heading = escape(ship.name) + (ship.direction === 'arrival' ? ' inbound' : ' outbound');
      detail = 'Estimated bridge passage between ' + central(ship.window.start) + ' and ' + central(ship.window.end) +
        '. Position reported ' + central(ship.seen) + '. Check the camera before heading out. Ships can change course or use Superior Entry.';
    } else {
      const n = data.mapVessels.filter(v => valid(v, 30)).length;
      heading = 'No reliable bridge passage time yet';
      detail = (n ? n + (n === 1 ? ' nearby vessel has' : ' nearby vessels have') + ' reported within 30 minutes. ' :
        'Limited AIS coverage can miss traffic. ') + 'Check the canal camera and harbor forecast below.';
    }
    const credits = (Array.isArray(data.attribution) ? data.attribution : []).map(a=>a?.credit).filter(text).map(escape);
    if (credits.length) html = html.replace('<div id="sourceCredits" class="source-credits"></div>',
      () => '<div id="sourceCredits" class="source-credits">AIS credits · ' + credits.join(' · ') + '</div>');
  }
  return html.replace(/(<section id="watchPick"[^>]*>)[\s\S]*?<\/section>/, (_, tag) =>
    tag + '<div class="watch-kicker">' + label + '</div><h2>' + heading + '</h2><p>' + detail + '</p></section>')
    .replace('Checking ship reports…', current ? label : 'AIS check pending')
    .replace('#watchPick,#ship-board,', '#ship-board,')
    .replace('Live vessel reports need JavaScript.', 'Refresh for a new check. The interactive map needs JavaScript.');
}

function snow(html, data, now, ttl) {
  let summary = 'Current Michigan snowfall reports are unavailable. Snowfall amounts are unknown.';
  if (data?.ok && !data.snapshot && !data.errors?.includes('snow-refresh') && !data.errors?.includes('snow-reports')
      && usable(data.generatedAt, now, 120, ttl) && Array.isArray(data.reports)) {
    const checked = Date.parse(data.generatedAt);
    const valid = data.reports.filter(r => text(r?.place) && Number.isFinite(r.inches) && r.inches >= 0
      && text(r.reportedAt) && Date.parse(r.reportedAt) <= checked);
    const rows = snowCore.rowsFor(valid, '24h', checked);
    const top = rows[0];
    if (top) {
      summary = '<strong>' + escape(top.place) + ' · ' + top.inches + ' in.</strong> ' +
        (top.measured === true ? 'Measured' : 'Estimated') + ' report from ' + stamp(top.reportedAt) +
        '. Largest of ' + rows.length + (rows.length === 1 ? ' location' : ' locations') +
        ' in NWS reports received in the 24 hours through ' + stamp(checked) + '. Accumulation periods vary.';
    } else if (valid.length === data.reports.length) {
      summary = 'No Michigan snowfall reports in the NWS archive for the 24 hours through ' +
        stamp(checked) + '. Snow can fall without an observer report.';
    }
  }
  return html.replace('Loading the latest NWS snow reports for Michigan.', () => summary);
}

function skyway(html, data, now, ttl) {
  const status = data?.officialStatus;
  const sources = data?.sourceHealth;
  const fresh = key => sources?.[key]?.state === 'ok' && usable(sources[key].retrievedAt, now, 3, ttl);
  const both = fresh('alerts') && fresh('traffic');
  const key = status?.source === 'FL511 alerts' ? 'alerts' : status?.source === 'FL511 traffic events' ? 'traffic' : null;
  const generated = usable(data?.generatedAt, now, 3, ttl);
  const signal = generated && key && fresh(key) && text(status?.officialText);
  let word = 'VERIFY', tone = 'unknown', heading = 'Check FL511 for the latest Skyway status';
  let copy = 'Current official evidence is incomplete. Wind readings alone cannot establish a closure.';
  let evidence = 'Check FL511 directly before traveling.';
  let checked = 'Current status unavailable';
  if (signal && ['CLOSED','IMPACTED'].includes(status.state)) {
    word = status.state;
    tone = word === 'CLOSED' ? 'danger' : 'warn';
    heading = word === 'CLOSED' ? 'FL511 reports a Sunshine Skyway closure' : 'FL511 reports a Skyway traffic impact';
    copy = 'Follow FL511, road signs and law enforcement.' + (both ? '' : ' A second official feed is unavailable.');
    evidence = escape(status.officialText);
    checked = 'Source checked ' + stamp(sources[key].retrievedAt);
  } else if (generated && both && status?.state === 'NO_CLOSURE_SIGNAL_FOUND') {
    word = 'NO CLOSURE SIGNAL';
    tone = 'ok';
    heading = 'No explicit Skyway closure found in the two FL511 feeds';
    copy = 'Conditions can change quickly. Verify your route with FL511 before leaving.';
    evidence = 'A missing closure notice does not confirm that you can cross.';
    checked = 'Earlier source check ' + stamp(Math.min(Date.parse(sources.alerts.retrievedAt), Date.parse(sources.traffic.retrievedAt)));
  }
  const values = {statusWord:word, statusHeading:heading, statusCopy:copy, operationalSignal:
    tone === 'unknown' ? 'Unknown' : tone === 'ok' ? 'No closure notice' : status.source,
    officialText:evidence, freshness:checked};
  return html.replace('class="status-panel unknown loading"', 'class="status-panel ' + tone + '"')
    .replace(/(id="(statusWord|statusHeading|statusCopy|operationalSignal|officialText|freshness)">)[^<]*/g,
      (_,tag,id) => tag + values[id]);
}

const routes = {
  duluth: {path:'duluth-canal-park', api:'duluth-canal', render:duluth, ttl:30},
  snow: {path:'michigan-snow-totals', api:'michigan-snow-totals', render:snow, ttl:120},
  skyway: {path:'sunshine-skyway-bridge', api:'sunshine-skyway?direction=northbound&vehicle=car&axles=2&payment=sunpass', render:skyway, ttl:30}
};

function createHandler(read, fetcher = fetch, clock = Date.now) {
  return async function handler(req, res) {
    if (!['GET','HEAD'].includes(req.method)) {
      res.setHeader('Allow','GET, HEAD');
      return res.status(405).end();
    }
    const tool = req.query?.tool;
    if (typeof tool !== 'string' || !Object.hasOwn(routes, tool)) return res.status(404).end();
    const route = routes[tool];
    const html = read(route.path);
    let data = null, body = html;
    try {
      const response = await fetcher('https://chrisizworski.com/api/' + route.api, {
        signal:AbortSignal.timeout(1000), redirect:'error', headers:{Accept:'application/json'}
      });
      if (response.ok) data = await response.json();
    } catch { /* Retain the browser's normal live refresh on slow or failed sources. */ }
    try {
      body = route.render(html, data, clock(), route.ttl);
    } catch {
      body = route.render(html, null, clock(), route.ttl);
      data = null;
    }
    res.setHeader('Content-Type','text/html; charset=utf-8');
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=' + (data ? route.ttl : 15) + ', must-revalidate');
    return res.status(200).send(req.method === 'HEAD' ? '' : body);
  };
}
module.exports = {routes, createHandler};
