(function () {
  'use strict';
  // Fills the "Under the center span" answer.
  // Reads the feed response the shared live map already fetched (shipwatch:update); adds no API request.
  const S = window.MackinacStraits;
  const by = id => document.getElementById(id);
  const title = by('span-now-title'), body = by('span-now-body');
  if (!S || !title || !body) return;
  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const age = m => m < 1 ? 'reported just now' : 'reported ' + m + ' min ago';
  const select = s => document.dispatchEvent(new CustomEvent('shipwatch:select', {detail: {mmsi: s.mmsi}}));
  const mapButton = s => { const b = node('button', 'Show on map', 'show-map'); b.type = 'button'; b.dataset.spanShip = s.mmsi; b.setAttribute('aria-label', 'Show on map: ' + s.name); b.addEventListener('click', () => select(s)); return b; };
  const where = s => s.miles < 0.1 ? 'at the bridge line' : s.miles.toFixed(1) + ' mi ' + s.side + ' of the bridge';

  function sentence(s) {
    if (s.status === 'under') return 'Reported near the center span, heading ' + s.heading + ' toward ' + s.toward + '.';
    if (s.status === 'approaching') return where(s) + ', heading ' + s.heading + ' toward the bridge and on to ' + s.toward + (s.speed != null ? ' at ' + s.speed.toFixed(1) + ' kn.' : '.');
    if (s.status === 'leaving') return where(s) + ', heading away from the bridge, ' + s.heading + ' for ' + s.toward + '.';
    if (s.status === 'stopped') return where(s) + ', reporting little or no speed.';
    if (s.status === 'position') return 'Last position ' + age(s.ageMinutes) + ': ' + where(s) + '. Current movement is unknown.';
    if (s.status === 'off-span') return 'Reported near the bridge line, outside the center-span channel window.';
    return where(s) + '; its course does not line up with the Straits, so its direction is unclear.';
  }

  function focusedShip(container, key) {
    const active = document.activeElement;
    return container.contains(active) ? active.dataset[key] : null;
  }
  function restoreFocus(container, mmsi, key, heading) {
    if (mmsi) ([...container.querySelectorAll('button')].find(b => b.dataset[key] === mmsi) || heading)?.focus({preventScroll:true});
  }

  function render({data, failed, blocked}) {
    if (!data && !blocked && !failed) return;
    const focused = focusedShip(body, 'spanShip');
    body.replaceChildren();
    if (blocked || (failed && !data)) {
      title.textContent = 'Live ship reports are unavailable right now';
      body.append(node('p', 'The feed did not return usable reports. That does not mean the Straits are empty. Use the Straits passage reports, or the viewing parks below.'));
      restoreFocus(body, focused, 'spanShip', title);
      return;
    }
    if (!data) return;
    const {all, under, approaching} = S.classify(data.vessels, Date.now());
    if (under.length) title.textContent = under.length === 1 ? under[0].name + ' reported near the center span' : under.length + ' ships reported near the center span';
    else if (approaching.length) title.textContent = approaching[0].name + ' is ' + approaching[0].miles.toFixed(1) + ' mi ' + approaching[0].side + ' of the bridge, heading for it';
    else if (all.length) title.textContent = 'No recent report shows a ship heading for the bridge';
    else title.textContent = 'No cargo ship reported in the Straits right now';
    const shown = [...under, ...approaching, ...all.filter(s => !under.includes(s) && !approaching.includes(s))].slice(0, 6);
    if (shown.length) {
      const ul = node('ul', null, 'span-ships');
      for (const s of shown) { const li = node('li'); li.append(node('strong', s.name), node('span', ' · ' + age(s.ageMinutes), 'meta'), node('p', sentence(s)), mapButton(s)); ul.append(li); }
      body.append(ul);
    } else body.append(node('p', 'Nothing between the western Lake Michigan approaches and northern Lake Huron reports as a cargo ship or tanker.'));
    body.append(node('p', (failed ? 'Refresh failed; showing the last reports received. ' : '') + 'AIS reports are observations, not continuous tracks. After 15 minutes only the last position is shown, up to 30 minutes. A missing report does not prove the Straits are empty.', 'fine'));
    restoreFocus(body, focused, 'spanShip', title);
  }

  document.addEventListener('shipwatch:update', e => { if (e.detail?.site === 'mackinac') render(e.detail); });
})();
