((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CrossingBookmarks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const STORAGE_KEY = 'ciz:crossings:saved:v1';

  const CROSSING_CATALOG = [
    { id: 'golden-gate-bridge-tolls', name: 'Golden Gate Bridge (CA)', href: '/golden-gate-bridge-tolls/' },
    { id: 'bay-area-bridge-tolls', name: 'SF Bay Area 7 Spans (CA)', href: '/bay-area-bridge-tolls/' },
    { id: 'i70-mountain-corridor', name: 'I-70 Eisenhower Tunnel & Vail Pass (CO)', href: '/i70-mountain-corridor/' },
    { id: 'donner-pass-i80-conditions', name: 'I-80 Donner Pass & Tahoe (CA)', href: '/donner-pass-i80-conditions/' },
    { id: 'florida-sunpass-tolls', name: 'Florida SunPass & Turnpike (FL)', href: '/florida-sunpass-tolls/' },
    { id: 'texas-toll-tag-calculator', name: 'Texas EZ TAG, TollTag & ZipCash (TX)', href: '/texas-toll-tag-calculator/' },
    { id: 'pennsylvania-turnpike-tolls', name: 'PA Turnpike E-ZPass vs Plate (PA)', href: '/pennsylvania-turnpike-tolls/' },
    { id: 'nj-turnpike-parkway-tolls', name: 'NJ Turnpike & Parkway (NJ)', href: '/nj-turnpike-parkway-tolls/' },
    { id: 'ohio-indiana-turnpike-tolls', name: 'Ohio Turnpike & Indiana Toll Road (OH/IN)', href: '/ohio-indiana-turnpike-tolls/' },
    { id: 'illinois-ipass-toll-calculator', name: 'Illinois I-PASS & Chicago Skyway (IL)', href: '/illinois-ipass-toll-calculator/' },
    { id: 'snoqualmie-pass-i90-conditions', name: 'Snoqualmie & Stevens Pass (WA)', href: '/snoqualmie-pass-i90-conditions/' },
    { id: 'lake-pontchartrain-causeway', name: 'Lake Pontchartrain Causeway (LA)', href: '/lake-pontchartrain-causeway/' },
    { id: 'chesapeake-bay-bridge-maryland', name: 'Maryland Bay Bridge (US-50)', href: '/chesapeake-bay-bridge-maryland/' },
    { id: 'chesapeake-bay-bridge-tunnel', name: 'Chesapeake Bay Bridge-Tunnel (VA)', href: '/chesapeake-bay-bridge-tunnel/' },
    { id: 'sunshine-skyway-bridge', name: 'Sunshine Skyway Bridge (FL)', href: '/sunshine-skyway-bridge/' },
    { id: 'mackinac-bridge-tolls', name: 'Mackinac Bridge Tolls (MI)', href: '/mackinac-bridge-tolls/' },
    { id: 'nyc-crossing', name: 'NYC Bridges & Tunnels (NY/NJ)', href: '/nyc-crossing/' },
    { id: 'ny-thruway-tolls', name: 'NY Thruway & Cuomo Bridge (NY)', href: '/ny-thruway-tolls/' },
    { id: 'mass-pike-tolls', name: 'Mass Pike & Boston Tunnels (MA)', href: '/mass-pike-tolls/' },
    { id: 'delaware-i95-tolls', name: 'Delaware I-95 & Mem. Bridge (DE)', href: '/delaware-i95-tolls/' },
    { id: 'virginia-express-lanes-tolls', name: 'VA Express Lanes & Dulles (VA)', href: '/virginia-express-lanes-tolls/' },
    { id: 'georgia-nc-toll-calculator', name: 'Georgia Peach Pass & NC Quick Pass', href: '/georgia-nc-toll-calculator/' },
    { id: 'kansas-oklahoma-colorado-tolls', name: 'K-TAG, PIKEPASS & CO E-470', href: '/kansas-oklahoma-colorado-tolls/' },
    { id: 'socal-fastrak-toll-calculator', name: 'SoCal FasTrak & 91 Express (CA)', href: '/socal-fastrak-toll-calculator/' },
    { id: 'washington-good-to-go-tolls', name: 'WA Good To Go! SR-520 & I-405', href: '/washington-good-to-go-tolls/' },
    { id: 'new-england-i95-tolls', name: 'Maine & NH I-95 Turnpikes', href: '/new-england-i95-tolls/' },
    { id: 'oregon-i5-mountain-passes', name: 'Siskiyou (I-5) & Mt. Hood Passes', href: '/oregon-i5-mountain-passes/' },
  ];

  const VALID_IDS = CROSSING_CATALOG.map((c) => c.id);

  function getCatalogEntry(id) {
    return CROSSING_CATALOG.find((c) => c.id === String(id || '').trim().toLowerCase()) || null;
  }

  function mountWidget() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const Mem = window.CizMemory;
    const hosts = [...document.querySelectorAll('[data-crossing-bookmarks]')];
    if (!Mem || !hosts.length) return;

    const memory = Mem.createSavedList({
      key: STORAGE_KEY,
      maxItems: 6,
      validIds: VALID_IDS,
    });

    for (const host of hosts) {
      const currentId = String(host.dataset.crossingId || '').trim().toLowerCase();
      const currentEntry = getCatalogEntry(currentId);
      const titleId = `crossing-bm-${Math.random().toString(36).slice(2, 8)}`;

      host.replaceChildren();
      host.style.cssText = 'background:#ffffff;border:1px solid #d5dfe7;border-left:4px solid #155372;border-radius:12px;padding:18px 20px;margin:0 0 18px;color:#17232c;';

      const kicker = document.createElement('p');
      kicker.textContent = 'Device-only commute & pass return list';
      kicker.style.cssText = 'margin:0 0 4px;font-size:0.74rem;text-transform:uppercase;letter-spacing:0.08em;font-weight:700;color:#155372;';

      const heading = document.createElement('h2');
      heading.id = titleId;
      heading.textContent = 'My Saved U.S. Crossings & Mountain Passes';
      heading.style.cssText = 'margin:0 0 6px;font-size:1.15rem;';
      host.setAttribute('aria-labelledby', titleId);

      const intro = document.createElement('p');
      intro.textContent = 'Pin up to 6 bridges or mountain passes on this device for one-click jumping between crossings. Saved locally — no account needed.';
      intro.style.cssText = 'margin:0 0 12px;font-size:0.9rem;color:#465866;';

      const controls = document.createElement('div');
      controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.style.cssText = 'background:#155372;color:#fff;border:1px solid #155372;border-radius:8px;padding:8px 14px;font:inherit;font-size:0.88rem;font-weight:700;cursor:pointer;';

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.textContent = 'Clear saved crossings';
      clearBtn.style.cssText = 'background:#fff;color:#155372;border:1px solid #155372;border-radius:8px;padding:8px 12px;font:inherit;font-size:0.86rem;font-weight:700;cursor:pointer;';

      if (currentEntry) controls.append(toggleBtn);
      controls.append(clearBtn);

      const chipsBox = document.createElement('div');
      chipsBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;';

      host.append(kicker, heading, intro, controls, chipsBox);

      function render() {
        const saved = memory.read();
        const isSaved = currentEntry ? saved.some((x) => x.id === currentEntry.id) : false;

        if (currentEntry) {
          toggleBtn.textContent = isSaved
            ? `Saved: ${currentEntry.name} (Click to remove)`
            : `Save ${currentEntry.name} to my crossings`;
          toggleBtn.style.background = isSaved ? '#e5f3ec' : '#155372';
          toggleBtn.style.color = isSaved ? '#165136' : '#ffffff';
          toggleBtn.style.borderColor = isSaved ? '#165136' : '#155372';
        }

        clearBtn.hidden = saved.length === 0;
        chipsBox.replaceChildren();

        if (!saved.length) {
          const empty = document.createElement('span');
          empty.textContent = 'No crossings saved on this device yet.';
          empty.style.cssText = 'font-size:0.86rem;color:#465866;';
          chipsBox.append(empty);
          return;
        }

        for (const item of saved) {
          const entry = getCatalogEntry(item.id);
          if (!entry) continue;
          const wrap = document.createElement('span');
          wrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#eef3f7;border:1px solid #cfdce6;border-radius:999px;padding:5px 11px;font-size:0.85rem;';
          const a = document.createElement('a');
          a.href = entry.href;
          a.textContent = entry.id === currentId ? `${entry.name} (here)` : entry.name;
          a.style.cssText = 'font-weight:700;text-decoration:none;color:#155372;';
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.textContent = '×';
          rm.setAttribute('aria-label', `Remove ${entry.name}`);
          rm.style.cssText = 'border:0;background:none;font:inherit;font-weight:700;cursor:pointer;padding:0 2px;color:#465866;';
          rm.addEventListener('click', () => {
            memory.forget(entry.id);
            render();
          });
          wrap.append(a, rm);
          chipsBox.append(wrap);
        }
      }

      if (currentEntry) {
        toggleBtn.addEventListener('click', () => {
          const saved = memory.read();
          if (saved.some((x) => x.id === currentEntry.id)) {
            memory.forget(currentEntry.id);
          } else {
            memory.save(currentEntry.id, new Date().toISOString(), { name: currentEntry.name });
          }
          render();
        });
      }

      clearBtn.addEventListener('click', () => {
        memory.clear();
        render();
      });

      memory.subscribe(render);
      render();
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountWidget);
    else mountWidget();
  }

  return {
    STORAGE_KEY,
    CROSSING_CATALOG,
    VALID_IDS,
    getCatalogEntry,
  };
});
