(function () {
  'use strict';
  // Fills the "Under the center span" answer and places ships on the Straits strip.
  // Reads the feed response the shared live map already fetched (shipwatch:update); adds no API request.
  const S = window.MackinacStraits;
  const by = id => document.getElementById(id);
  const title = by('span-now-title'), body = by('span-now-body'), lane = by('strip-ships'), list = by('strip-list');
  if (!S || !title || !body || !lane) return;
  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const age = m => m < 1 ? 'reported just now' : 'reported ' + m + ' min ago';
  const select = s => document.dispatchEvent(new CustomEvent('shipwatch:select', {detail: {mmsi: s.mmsi}}));
  const mapButton = s => { const b = node('button', 'Show on map', 'show-map'); b.type = 'button'; b.addEventListener('click', () => select(s)); return b; };
  const where = s => s.miles < 0.1 ? 'at the bridge line' : s.miles.toFixed(1) + ' mi ' + s.side + ' of the bridge';

  function sentence(s) {
    if (s.status === 'under') return 'At the center span now, heading ' + s.heading + ' for ' + s.toward + '.';
    if (s.status === 'approaching') return where(s) + ', heading ' + s.heading + ' toward the bridge and on to ' + s.toward + (s.speed != null ? ' at ' + s.speed.toFixed(1) + ' kn.' : '.');
    if (s.status === 'leaving') return where(s) + ', already past the bridge and heading ' + s.heading + ' for ' + s.toward + '.';
    if (s.status === 'stopped') return where(s) + ', reporting little or no speed.';
    return where(s) + '; its course does not line up with the Straits, so its direction is unclear.';
  }

  function drawStrip(ships) {
    lane.replaceChildren();
    const near = ships.filter(s => s.miles <= S.STRIP_MILES || s.status === 'approaching');
    near.forEach((s, i) => {
      const cls = s.status === 'under' || s.status === 'approaching' ? 'coming' : 'other';
      const b = node('button', null, 'strip-ship ' + cls + (s.miles > S.STRIP_MILES ? ' beyond' : ''));
      b.type = 'button';
      b.style.left = S.stripPercent(s.milesEast).toFixed(2) + '%';
      b.style.top = (18 + (i % 3) * 26) + '%';
      b.setAttribute('aria-label', s.name + ': ' + sentence(s) + ' Show on map.');
      b.append(node('span', s.heading === 'east' ? '→' : s.heading === 'west' ? '←' : '●', 'arrow'), node('span', s.name, 'label'));
      b.addEventListener('click', () => select(s));
      lane.append(b);
    });
    if (!list) return;
    list.replaceChildren();
    for (const s of near) {
      const li = node('li', null, s.status === 'under' || s.status === 'approaching' ? 'coming' : 'other');
      li.append(node('strong', s.name), node('span', ' · ' + where(s) + (s.heading === 'east' || s.heading === 'west' ? ' · heading ' + s.heading : ''), 'meta'));
      list.append(li);
    }
  }

  function render({data, failed, blocked}) {
    body.replaceChildren();
    if (blocked || (failed && !data)) {
      title.textContent = 'Live ship reports are unavailable right now';
      body.append(node('p', 'The feed did not return usable reports. That does not mean the Straits are empty. Use the Straits passage reports, or the viewing parks below.'));
      drawStrip([]); return;
    }
    if (!data) return;
    const {all, under, approaching} = S.classify(data.vessels, Date.now());
    drawStrip(all);
    if (under.length) title.textContent = under.length === 1 ? under[0].name + ' is under the center span' : under.length + ' ships at the center span';
    else if (approaching.length) title.textContent = approaching[0].name + ' is ' + approaching[0].miles.toFixed(1) + ' mi ' + approaching[0].side + ' of the bridge, heading for it';
    else if (all.length) title.textContent = 'No ship heading for the bridge right now';
    else title.textContent = 'No cargo ship reported in the Straits right now';
    const shown = [...under, ...approaching, ...all.filter(s => !under.includes(s) && !approaching.includes(s))].slice(0, 6);
    if (shown.length) {
      const ul = node('ul', null, 'span-ships');
      for (const s of shown) { const li = node('li'); li.append(node('strong', s.name), node('span', ' · ' + age(s.ageMinutes), 'meta'), node('p', sentence(s)), mapButton(s)); ul.append(li); }
      body.append(ul);
    } else body.append(node('p', 'Nothing between the western Lake Michigan approaches and northern Lake Huron reports as a cargo ship or tanker.'));
    body.append(node('p', (failed ? 'Refresh failed; showing the last reports received. ' : '') + 'AIS reports can be up to 30 minutes old. A missing report does not prove the Straits are empty.', 'fine'));
  }

  document.addEventListener('shipwatch:update', e => { if (e.detail?.site === 'mackinac') render(e.detail); });
})();
