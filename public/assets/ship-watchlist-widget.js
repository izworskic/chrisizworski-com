(() => {
  'use strict';

  const helper = window.SooWatchlist;
  const Mem = window.CizMemory;
  const hosts = [...document.querySelectorAll('[data-ship-watchlist]')];
  if (!hosts.length || !helper || !Mem) return;

  const memory = Mem.createSavedList({
    key: 'ciz:soo-locks:ships:v1',
    maxItems: 8,
    maxIdLength: 64,
    normalizeId: helper.normalizeShipName,
  });

  function mount(host) {
    const targetSel = host.dataset.watchTarget || '#vesselList';
    const placeLabel = host.dataset.watchPlace || 'this corridor';
    const titleId = `ship-watchlist-${Math.random().toString(36).slice(2, 8)}`;

    host.innerHTML = '';
    host.style.cssText = 'background:#ffffff;border:1px solid #cbdad0;border-left:4px solid #165d71;border-radius:6px;padding:16px 18px;margin:18px 0;color:#1b2c26;';

    const kicker = document.createElement('p');
    kicker.textContent = `Device-only watch list · synced across Soo, Welland & Great Lakes`;
    kicker.style.cssText = 'margin:0 0 4px;font-size:11.5px;text-transform:uppercase;letter-spacing:.08em;font-weight:700;color:#165d71;';

    const heading = document.createElement('h3');
    heading.id = titleId;
    heading.textContent = 'My Ship Watch List (up to 8 freighters)';
    heading.style.cssText = 'margin:0 0 6px;font-size:18px;color:#173c2c;';
    host.setAttribute('aria-labelledby', titleId);

    const intro = document.createElement('p');
    intro.textContent = `Save up to eight Great Lakes or Seaway ships on this device. Your saved ships automatically cross-check live AIS reports in ${placeLabel} — no account or push alerts required.`;
    intro.style.cssText = 'margin:0 0 10px;font-size:13.5px;color:#3f4a47;';

    const form = document.createElement('form');
    form.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:8px 0;';

    const inputId = `${titleId}-input`;
    const label = document.createElement('label');
    label.htmlFor = inputId;
    label.textContent = 'Ship name';
    label.style.cssText = 'position:absolute;left:-9999px;';

    const input = document.createElement('input');
    input.id = inputId;
    input.type = 'text';
    input.maxLength = 64;
    input.placeholder = 'Enter ship name (e.g., Paul R. Tregurtha)';
    input.style.cssText = 'flex:1 1 220px;padding:8px 10px;border:1px solid #b5c6b8;border-radius:4px;font:inherit;font-size:14px;background:#fff;color:#1b2c26;';

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.textContent = 'Watch ship';
    submitBtn.style.cssText = 'background:#165d71;color:#fff;border:1px solid #165d71;border-radius:4px;padding:8px 14px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = 'Clear watch list';
    clearBtn.hidden = true;
    clearBtn.style.cssText = 'background:#fff;color:#165d71;border:1px solid #165d71;border-radius:4px;padding:8px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;';

    form.append(label, input, submitBtn, clearBtn);

    const quickBox = document.createElement('div');
    quickBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;';

    const savedBox = document.createElement('div');
    savedBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;';

    const matchBox = document.createElement('p');
    matchBox.setAttribute('role', 'status');
    matchBox.setAttribute('aria-live', 'polite');
    matchBox.hidden = true;
    matchBox.style.cssText = 'border:1px solid #dbe7ea;border-radius:4px;padding:9px 12px;margin:10px 0 0;font-size:13.5px;';

    host.append(kicker, heading, intro, form, quickBox, savedBox, matchBox);

    function getLiveLines() {
      const target = document.querySelector(targetSel);
      if (!target) return [];
      const lines = [];
      const items = target.querySelectorAll('li, article, tr, p');
      if (items.length) {
        for (const el of items) {
          const txt = el.textContent?.trim();
          if (txt && !/^(Waiting|Requesting|No recent reports)/i.test(txt)) lines.push(txt);
        }
      } else if (target.textContent?.trim()) {
        lines.push(target.textContent.trim());
      }
      return lines;
    }

    function renderMatches() {
      const saved = memory.read();
      if (!saved.length) {
        matchBox.hidden = true;
        matchBox.textContent = '';
        return;
      }
      const matches = helper.matchWatchedShips(saved, getLiveLines());
      matchBox.hidden = false;
      if (matches.length) {
        matchBox.style.background = '#e7f4ec';
        matchBox.style.borderColor = '#9ec7ad';
        matchBox.style.color = '#173c2c';
        matchBox.textContent = `Watched ship reporting in ${placeLabel}: ${matches.map((m) => m.ship).join(', ')}.`;
      } else {
        matchBox.style.background = '#f4f8f8';
        matchBox.style.borderColor = '#dbe7ea';
        matchBox.style.color = '#3f4a47';
        matchBox.textContent = `Watching ${saved.length} ship${saved.length === 1 ? '' : 's'} on this device. None of your saved ships appear in the current ${placeLabel} AIS reports right now.`;
      }
    }

    function renderAll() {
      const saved = memory.read();
      savedBox.replaceChildren();
      for (const item of saved) {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#eef5f0;border:1px solid #bfd4c4;border-radius:999px;padding:4px 10px;font-size:12.5px;color:#173c2c;font-weight:700;';
        chip.textContent = item.id;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.setAttribute('aria-label', `Remove ${item.id}`);
        rm.textContent = '×';
        rm.style.cssText = 'border:0;background:none;color:#173c2c;font-weight:700;font-size:15px;cursor:pointer;padding:0 2px;line-height:1;';
        rm.addEventListener('click', () => {
          memory.forget(item.id);
          renderAll();
        });
        chip.appendChild(rm);
        savedBox.appendChild(chip);
      }
      clearBtn.hidden = saved.length === 0;
      for (const btn of quickBox.querySelectorAll('button[data-ship]')) {
        const name = btn.dataset.ship;
        const active = memory.has(name);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.style.background = active ? '#165d71' : '#fff';
        btn.style.color = active ? '#fff' : '#165d71';
      }
      renderMatches();
    }

    for (const name of helper.POPULAR_FREIGHTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.ship = name;
      btn.textContent = `+ ${name}`;
      btn.style.cssText = 'border:1px solid #b5c9cf;background:#fff;color:#165d71;border-radius:4px;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer;';
      btn.addEventListener('click', () => {
        if (memory.has(name)) memory.forget(name);
        else memory.save(name, new Date().toISOString());
        renderAll();
      });
      quickBox.appendChild(btn);
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const cleaned = helper.normalizeShipName(input.value);
      if (!cleaned) return;
      memory.save(cleaned, new Date().toISOString());
      input.value = '';
      renderAll();
    });

    clearBtn.addEventListener('click', () => {
      memory.clear();
      renderAll();
    });

    const targetEl = document.querySelector(targetSel);
    if (targetEl && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => renderMatches());
      obs.observe(targetEl, { childList: true, subtree: true, characterData: true });
    }

    memory.subscribe(() => renderAll());
    renderAll();
  }

  hosts.forEach(mount);
})();
