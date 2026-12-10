(() => {
  'use strict';

  const parkSelect = document.getElementById('parkSelect');
  const dateInput = document.getElementById('visitDate');
  const passSelect = document.getElementById('passType');
  const badgeEl = document.getElementById('verdictBadge');
  const titleEl = document.getElementById('verdictTitle');
  const summaryEl = document.getElementById('verdictSummary');
  const releaseEl = document.getElementById('releaseWindowVal');
  const hoursEl = document.getElementById('hoursVal');
  const feeEl = document.getElementById('feeVal');
  const workaroundEl = document.getElementById('workaroundVal');
  const entranceNoteEl = document.getElementById('entranceNote');
  const recLinkEl = document.getElementById('recreationLink');
  const npsLinkEl = document.getElementById('npsLink');
  const ownedToolLinkEl = document.getElementById('ownedToolLink');
  const icsBtn = document.getElementById('downloadIcs');
  const saveTripBtn = document.getElementById('saveTripBtn');
  const saveStatusEl = document.getElementById('saveTripStatus');
  const savedTripSection = document.getElementById('savedTripSection');
  const savedTripList = document.getElementById('savedTripList');
  const clearTripBtn = document.getElementById('clearTripBtn');

  const dataNode = document.getElementById('parks-data');
  const parks = dataNode ? JSON.parse(dataNode.textContent) : [];
  const byId = new Map(parks.map((p) => [p.id, p]));
  const calc = window.NationalParkTimedEntry;

  const memory = window.CizMemory
    ? window.CizMemory.createSavedList({
        key: 'ciz:national-parks:trip:v1',
        maxItems: 6,
        validIds: parks.map((p) => p.id),
      })
    : null;

  let currentResult = null;
  let currentPark = null;

  function renderSavedTrips() {
    if (!memory || !savedTripSection || !savedTripList) return;
    const items = memory.read();
    if (!items.length) {
      savedTripSection.hidden = true;
      savedTripList.innerHTML = '';
      return;
    }
    savedTripSection.hidden = false;
    savedTripList.innerHTML = '';
    for (const item of items) {
      const p = byId.get(item.id);
      if (!p) continue;
      const row = document.createElement('div');
      row.className = 'saved-trip-item';
      const visitDate = item.baseline?.visitDate || dateInput.value;
      const res = calc.computeReleaseDates(p, visitDate);

      const left = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = p.name;
      const meta = document.createElement('div');
      meta.style.fontSize = '0.85rem';
      meta.style.color = '#4b5a4e';
      meta.textContent = `Visit ${calc.formatHumanDate(visitDate)} · ${res.primaryReleaseDate ? `Opens ${calc.formatHumanDate(res.primaryReleaseDate)}` : p.statusLabel}`;
      left.append(strong, meta);

      const right = document.createElement('div');
      right.style.display = 'flex';
      right.style.gap = '8px';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.textContent = 'Load';
      openBtn.addEventListener('click', () => {
        parkSelect.value = p.id;
        if (visitDate) dateInput.value = visitDate;
        update();
      });
      const forgetBtn = document.createElement('button');
      forgetBtn.type = 'button';
      forgetBtn.textContent = 'Forget';
      forgetBtn.addEventListener('click', () => {
        memory.forget(p.id);
        renderSavedTrips();
      });
      right.append(openBtn, forgetBtn);
      row.append(left, right);
      savedTripList.appendChild(row);
    }
  }

  function update() {
    const park = byId.get(parkSelect.value) || parks[0];
    if (!park) return;
    currentPark = park;
    const visitDate = dateInput.value || '2027-07-15';
    const passType = passSelect.value || 'standard';
    const res = calc.computeReleaseDates(park, visitDate);
    const fees = calc.estimateFees(park, passType);
    currentResult = res;

    const tone = !res.requiredOnDate || park.status === 'dropped' || park.status === 'none'
      ? 'dropped'
      : park.status === 'special'
      ? 'special'
      : 'required';
    badgeEl.dataset.tone = tone;
    badgeEl.textContent = res.verdict;
    titleEl.textContent = park.name;
    summaryEl.textContent = res.summary;
    releaseEl.textContent = res.primaryReleaseDate
      ? `${calc.formatHumanDate(res.primaryReleaseDate)} (${res.releaseClock || 'see rule'})`
      : 'No timed-entry release date';
    hoursEl.textContent = park.hoursRequired;
    feeEl.textContent = fees.reservationFeeUsd > 0 ? `$${fees.reservationFeeUsd.toFixed(2).replace(/\.00$/, '')} permit / tag` : '$0 timed-entry fee';
    workaroundEl.textContent = park.workaround;
    entranceNoteEl.textContent = fees.entranceNote;

    recLinkEl.href = park.recreationUrl;
    npsLinkEl.href = park.npsUrl;

    if (park.ownedToolPath && park.ownedToolLabel) {
      ownedToolLinkEl.hidden = false;
      ownedToolLinkEl.href = park.ownedToolPath;
      ownedToolLinkEl.textContent = `${park.ownedToolLabel} →`;
      ownedToolLinkEl.dataset.trackTool = park.id;
    } else {
      ownedToolLinkEl.hidden = true;
    }

    icsBtn.hidden = !(res.requiredOnDate && res.primaryReleaseDate);
    if (saveTripBtn && memory) {
      const saved = memory.has(park.id);
      saveTripBtn.setAttribute('aria-pressed', saved ? 'true' : 'false');
      saveTripBtn.textContent = saved ? 'Saved in My 2027 Trip' : 'Save to My 2027 Trip';
    }
  }

  if (icsBtn) {
    icsBtn.addEventListener('click', () => {
      if (!currentPark || !currentResult || !currentResult.primaryReleaseDate) return;
      const ics = calc.buildIcsReminder({
        park: currentPark,
        visitDate: currentResult.visitDate,
        releaseDate: currentResult.primaryReleaseDate,
        releaseClock: currentResult.releaseClock,
      });
      if (!ics) return;
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentPark.id}-permit-alarm-${currentResult.primaryReleaseDate}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  if (saveTripBtn && memory) {
    saveTripBtn.addEventListener('click', () => {
      if (!currentPark) return;
      if (memory.has(currentPark.id)) {
        memory.forget(currentPark.id);
        saveStatusEl.textContent = `Removed ${currentPark.name} from this device.`;
      } else {
        memory.save(currentPark.id, new Date().toISOString(), { visitDate: dateInput.value });
        saveStatusEl.textContent = `Saved ${currentPark.name} (${dateInput.value}) on this device.`;
      }
      renderSavedTrips();
      update();
    });
  }

  if (clearTripBtn && memory) {
    clearTripBtn.addEventListener('click', () => {
      memory.clear();
      saveStatusEl.textContent = 'Cleared saved trip parks on this device.';
      renderSavedTrips();
      update();
    });
  }

  const filterButtons = [...document.querySelectorAll('.filter-pill[data-filter]')];
  const tableRows = [...document.querySelectorAll('#parkTableBody tr[data-status]')];
  for (const btn of filterButtons) {
    btn.addEventListener('click', () => {
      const f = btn.dataset.filter;
      for (const b of filterButtons) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      for (const row of tableRows) {
        const s = row.dataset.status;
        row.hidden = f !== 'all' && !(f === 'required' ? (s === 'required' || s === 'partial') : s === f);
      }
    });
  }

  const params = new URLSearchParams(window.location.search);
  const paramPark = params.get('park');
  const paramDate = params.get('date');
  if (paramPark && byId.has(paramPark)) parkSelect.value = paramPark;
  if (paramDate && calc.parseIsoDate(paramDate)) dateInput.value = paramDate;

  parkSelect.addEventListener('change', update);
  dateInput.addEventListener('change', update);
  passSelect.addEventListener('change', update);

  renderSavedTrips();
  update();
})();
