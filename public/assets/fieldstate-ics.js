(() => {
  'use strict';

  function pad(n) { return String(n).padStart(2, '0'); }

  function toIcsUtc(date) {
    return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}00Z`;
  }

  function downloadIcs({ title, description, location, startDate, durationMinutes = 90, filename = 'fieldstate-window.ics' }) {
    const start = startDate instanceof Date && !Number.isNaN(startDate.getTime()) ? startDate : new Date(Date.now() + 3600000);
    const end = new Date(start.getTime() + durationMinutes * 60000);
    const uid = `fs-${Date.now()}@chrisizworski.com`;
    const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ').replace(/[,;]/g, ' ');
    const body = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Chris Izworski//FieldState Outdoor Intelligence//EN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${toIcsUtc(new Date())}`,
      `DTSTART:${toIcsUtc(start)}`,
      `DTEND:${toIcsUtc(end)}`,
      `SUMMARY:${clean(title)}`,
      `DESCRIPTION:${clean(description)}`,
      `LOCATION:${clean(location)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([body], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
  }

  function recordAndReadDelta(domain, spotId, metricVal, metricUnit) {
    const key = `ciz:fieldstate:last:${domain}:${spotId}`;
    let prev = null;
    try {
      const hasKv = window.CizMemory && typeof window.CizMemory.get === 'function' && typeof window.CizMemory.set === 'function';
      prev = hasKv ? window.CizMemory.get(key) : JSON.parse(localStorage.getItem(key) || 'null');
      const next = { val: metricVal, at: new Date().toISOString() };
      if (hasKv) window.CizMemory.set(key, next);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    if (!prev || !Number.isFinite(Number(prev.val)) || !Number.isFinite(Number(metricVal))) return null;
    const diff = Math.round((Number(metricVal) - Number(prev.val)) * 100) / 100;
    const sign = diff > 0 ? '+' : '';
    const dateLabel = String(prev.at || '').slice(0, 10);
    return {
      diff,
      text: diff === 0
        ? `Unchanged since your last check (${dateLabel}).`
        : `${sign}${diff} ${metricUnit} since your last check (${dateLabel}).`,
    };
  }

  function readSaved(domain) {
    const key = `ciz:fieldstate:${domain}:v1`;
    try {
      const hasKv = window.CizMemory && typeof window.CizMemory.get === 'function';
      const raw = hasKv ? window.CizMemory.get(key) : JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  }

  function writeSaved(domain, list) {
    const key = `ciz:fieldstate:${domain}:v1`;
    try {
      const hasKv = window.CizMemory && typeof window.CizMemory.set === 'function';
      if (hasKv) window.CizMemory.set(key, list);
      else localStorage.setItem(key, JSON.stringify(list));
    } catch {}
  }

  window.FieldStateKit = { downloadIcs, recordAndReadDelta, readSaved, writeSaved };
})();
