(() => {
  'use strict';
  const key = name => String(name || '').toUpperCase().replace(/[.\s-]/g, '');
  const matches = (name, rows) => rows.filter(v => key(name) && key(v.name) === key(name));

  function mount(feed) {
    const byId = id => document.getElementById(id);
    const panel = byId('my-ships');
    const helper = window.SooWatchlist;
    if (!panel || !helper || !window.CizMemory) return;
    const memory = window.CizMemory.createSavedList({
      key: 'ciz:soo-locks:ships:v1', maxItems: 8, maxIdLength: 64,
      normalizeId: helper.normalizeShipName
    });
    const list = byId('fleet-list'), input = byId('fleet-name');
    const selected = byId('watch-selected'), feedback = byId('watch-feedback');
    const clear = byId('fleet-clear'), message = byId('fleet-feedback');
    let selection = '', previous, temporary = false;
    // Keep control identity local. Reports can disappear or reorder during a refresh.
    const actionKey = new WeakMap();
    const expiredMessage = 'That report has expired.';

    function element(tag, text) {
      const item = document.createElement(tag);
      item.textContent = text;
      return item;
    }
    function button(label, action) {
      const item = element('button', label);
      item.type = 'button';
      item.addEventListener('click', action);
      return item;
    }
    function write(items) {
      const result = memory.write(items);
      temporary = !result.ok;
      render();
      return temporary ? 'Storage unavailable. Changes apply only to this tab.' : '';
    }
    function add(name) {
      const id = helper.normalizeShipName(name);
      if (!key(id) || !/[A-Z0-9]/.test(id)) return 'Enter a full ship name.';
      const saved = memory.read();
      if (saved.some(item => key(item.id) === key(id))) return 'Already on your list.';
      if (saved.length >= 8) return 'List full. Remove a ship before adding another.';
      return write(memory.add(saved, id, new Date().toISOString())) || 'Saved on this device.';
    }
    function select(name) {
      if (!selected) return;
      if (selection !== name) feedback.textContent = '';
      selection = name;
      selected.hidden = !key(name);
      const active = memory.read().some(item => key(item.id) === key(name));
      selected.textContent = active ? 'Remove from my ships' : 'Watch this ship';
      selected.setAttribute('aria-pressed', String(active));
    }
    function reportLine(row, vessel) {
      const stamp = new Date(vessel.seen).toLocaleTimeString('en-US', {
        hour:'numeric', minute:'2-digit', timeZone:'America/Detroit', timeZoneName:'short'
      });
      row.append(element('small', 'Reported ' + stamp + ' · MMSI ' + vessel.mmsi));
      const locate = button(feed.locateLabel || 'Find on tracker', () => {
        const fresh = (feed.fresh() || []).find(v => String(v.mmsi) === String(vessel.mmsi) && key(v.name) === key(vessel.name));
        if (fresh) feed.locate(fresh);
        else { render(); message.textContent = expiredMessage; }
      });
      locate.setAttribute('aria-label', 'Show report for ' + vessel.name + ', MMSI ' + vessel.mmsi);
      const reportKey = key(vessel.name) + ':' + vessel.mmsi;
      actionKey.set(locate, 'locate:' + reportKey);
      row.append(locate);
      for (const area of feed.areas?.(vessel) || []) {
        const source = document.querySelector('[data-shore="' + area.key + '"]');
        if (!source) continue;
        const link = element('a', area.label + ' watch · within ~' + area.miles + ' mi');
        link.href = source.getAttribute('href');
        if (area.key === 'soo' && source.getAttribute('href') === '/soo-locks/') {
          link.href = '/soo-locks/#soo-watchlist';
          link.textContent = 'Check my ships at the Soo · within ~' + area.miles + ' mi';
        }
        actionKey.set(link, 'watch:' + area.key + ':' + reportKey);
        link.dataset.trackTool = source.dataset.trackTool;
        link.dataset.placement = 'tracker-saved-watch';
        row.append(link);
      }
    }
    function render() {
      const saved = memory.read(), fresh = feed.fresh();
      const lines = saved.map(item => ({name:item.id, hits:matches(item.id, fresh || [])}));
      const total = lines.filter(line => line.hits.length).length;
      const status = feed.failed() ? (fresh ? 'Refresh failed · retained reports only' : 'Reports unavailable')
        : !fresh ? 'Checking reports…' : total + ' of ' + saved.length + ' matched';
      const single = lines.length === 1 && lines[0].hits.length === 1 && !feed.failed();
      const summary = single ? lines[0].name + ' · ' + (feed.summaryTime
        ? new Date(lines[0].hits[0].seen).toLocaleTimeString('en-US', {
          hour:'numeric', minute:'2-digit', timeZone:'America/Detroit', timeZoneName:'short'
        }) : 'recent report') : status;
      byId('fleet-count').textContent = saved.length ? summary : 'Start a watch list';
      byId('fleet-state').textContent = (temporary ? 'Tab only. ' : '') +
        (saved.length && fresh ? feed.note || 'Reports under 30 minutes old. Nearby watches use approximate areas, not predicted stops.' : '');
      clear.hidden = !saved.length;
      select(selection);
      feed.onChange?.(name => saved.some(item => key(item.id) === key(name)));
      // Do not rebuild focused controls on unrelated map searches or polling.
      const signature = JSON.stringify([status,lines]);
      if (signature === previous) return;
      previous = signature;
      if (message.textContent === expiredMessage) message.textContent = '';
      const restore = actionKey.get(document.activeElement);
      list.replaceChildren();
      for (const {name,hits} of lines) {
        const row = document.createElement('li');
        const remove = button('Remove', () => {
          message.textContent = write(memory.remove(memory.read(), name)) || 'Removed from this device.';
        });
        remove.setAttribute('aria-label','Remove ' + name);
        actionKey.set(remove, 'remove:' + name);
        row.append(element('strong',name), remove);
        if (!hits.length) row.append(element('small', feed.failed() ? 'No new check available' : fresh ? 'No recent name match' : 'Checking…'));
        if (hits.length > 1) row.append(element('small','Multiple matches. Check each MMSI.'));
        for (const vessel of hits) reportLine(row,vessel);
        // An archived winter record is useful even when the AIS report expires.
        if (byId('ship-winter-link')) {
          const winter = element('a', 'Winter records');
          winter.href = '/great-lakes-freighter-winter-layup/#' + new URLSearchParams({ship:name});
          winter.setAttribute('aria-label', 'Winter records for ' + name);
          actionKey.set(winter, 'winter:' + name);
          row.append(winter);
        }
        list.append(row);
      }
      if (restore) {
        const sameAction = [...list.querySelectorAll('button, a')].find(item => actionKey.get(item) === restore);
        (sameAction || input).focus({preventScroll:true});
      }
    }

    selected?.addEventListener('click', () => {
      const saved = memory.read(), item = saved.find(v => key(v.id) === key(selection));
      feedback.textContent = item ? write(memory.remove(saved,item.id)) || 'Removed.' : add(selection);
    });
    byId('fleet-form').addEventListener('submit', event => {
      event.preventDefault();
      message.textContent = add(input.value);
      if (memory.read().some(item => key(item.id) === key(input.value))) input.value = '';
    });
    for (const name of helper.POPULAR_FREIGHTERS) byId('fleet-names').append(new Option(name,name));
    clear.addEventListener('click', () => {
      message.textContent = write([]) || 'Watch list cleared.';
      input.focus();
    });
    memory.subscribe(() => { temporary = false; if (feedback) feedback.textContent = ''; message.textContent = ''; render(); });
    render();
    panel.hidden = false;
    function openSaved() {
      if (location.hash !== '#' + (feed.anchor || panel.id)) return;
      panel.open = true;
      panel.scrollIntoView({block:'start'});
    }
    window.addEventListener('hashchange', openSaved);
    openSaved();
    return {
      render, select,
      toggle(name) {
        const saved = memory.read(), item = saved.find(v => key(v.id) === key(name));
        message.textContent = item ? write(memory.remove(saved,item.id)) || 'Removed.' : add(name);
      }
    };
  }
  if (typeof module === 'object' && module.exports) module.exports = {matches};
  else window.FreighterWatch = {mount};
})();
