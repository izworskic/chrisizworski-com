(() => {
  'use strict';

  const helper = window.SooWatchlist;
  const host = document.getElementById('soo-watchlist');
  if (!host || !helper) return;

  const memory = window.CizMemory
    ? window.CizMemory.createSavedList({
        key: 'ciz:soo-locks:ships:v1',
        maxItems: 8,
        maxIdLength: 64,
        normalizeId: helper.normalizeShipName,
      })
    : null;

  if (!memory) return;

  const form = document.getElementById('sooWatchForm');
  const input = document.getElementById('sooWatchInput');
  const tagsBox = document.getElementById('sooWatchSaved');
  const quickBox = document.getElementById('sooWatchQuick');
  const matchBox = document.getElementById('sooWatchMatch');
  const clearBtn = document.getElementById('sooWatchClear');

  function getLiveLines() {
    const lines = [];
    const ul = document.getElementById('sooVesselList');
    if (ul) {
      for (const li of ul.querySelectorAll('li')) {
        const txt = li.textContent?.trim();
        if (txt && !/^Waiting for vessel reports/i.test(txt)) lines.push(txt);
      }
    }
    const nextHeading = document.getElementById('soo-next-ship-heading');
    if (nextHeading && nextHeading.textContent) lines.push(nextHeading.textContent.trim());
    const nextNow = document.getElementById('sooNextNow');
    if (nextNow && !nextNow.hidden && nextNow.textContent) lines.push(nextNow.textContent.trim());
    return lines;
  }

  function renderMatches() {
    if (!matchBox) return;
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
      matchBox.textContent = `Watched ship active near the Soo now: ${matches.map((m) => m.ship).join(', ')}. Check the AIS list below for position and speed.`;
    } else {
      matchBox.style.background = '#f4f8f8';
      matchBox.style.borderColor = '#dbe7ea';
      matchBox.style.color = '#3f4a47';
      matchBox.textContent = `Watching ${saved.length} ship${saved.length === 1 ? '' : 's'} on this device. None of your saved ships appear in the current St. Marys River AIS reports right now.`;
    }
  }

  function renderSaved() {
    const saved = memory.read();
    if (tagsBox) {
      tagsBox.replaceChildren();
      for (const item of saved) {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#eef5f0;border:1px solid #bfd4c4;border-radius:999px;padding:4px 10px;font-size:12.5px;color:#173c2c;font-weight:bold;';
        chip.textContent = item.id;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.setAttribute('aria-label', `Remove ${item.id}`);
        rm.textContent = '×';
        rm.style.cssText = 'border:0;background:none;color:#173c2c;font-weight:bold;font-size:15px;cursor:pointer;padding:0 2px;line-height:1;';
        rm.addEventListener('click', () => {
          memory.forget(item.id);
          renderAll();
        });
        chip.appendChild(rm);
        tagsBox.appendChild(chip);
      }
    }
    if (clearBtn) clearBtn.hidden = saved.length === 0;
    if (quickBox) {
      for (const btn of quickBox.querySelectorAll('button[data-ship]')) {
        const name = btn.dataset.ship;
        const active = memory.has(name);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.style.background = active ? '#2c5f2d' : '#fff';
        btn.style.color = active ? '#fff' : '#173c2c';
      }
    }
    renderMatches();
  }

  function renderAll() {
    renderSaved();
  }

  if (quickBox) {
    quickBox.replaceChildren();
    for (const name of helper.POPULAR_FREIGHTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.ship = name;
      btn.textContent = `+ ${name}`;
      btn.style.cssText = 'border:1px solid #bfd4c4;background:#fff;color:#173c2c;border-radius:4px;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer;';
      btn.addEventListener('click', () => {
        if (memory.has(name)) memory.forget(name);
        else memory.save(name, new Date().toISOString());
        renderAll();
      });
      quickBox.appendChild(btn);
    }
  }

  if (form && input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const cleaned = helper.normalizeShipName(input.value);
      if (!cleaned) return;
      memory.save(cleaned, new Date().toISOString());
      input.value = '';
      renderAll();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      memory.clear();
      renderAll();
    });
  }

  const vesselList = document.getElementById('sooVesselList');
  if (vesselList && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => renderMatches());
    obs.observe(vesselList, { childList: true, subtree: true, characterData: true });
  }

  renderAll();
})();
