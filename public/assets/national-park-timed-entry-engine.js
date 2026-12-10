((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NationalParkTimedEntry = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function parseIsoDate(str) {
    if (typeof str !== 'string' || !ISO_DATE_RE.test(str)) return null;
    const [y, m, d] = str.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function formatIsoDate(dt) {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatHumanDate(str) {
    const dt = parseIsoDate(str);
    if (!dt) return String(str || '');
    return `${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
  }

  function addDaysIso(str, deltaDays) {
    const dt = parseIsoDate(str);
    if (!dt) return null;
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return formatIsoDate(dt);
  }

  function isInSeason(visitDate, seasonStart, seasonEnd) {
    if (!seasonStart || !seasonEnd) return true;
    return visitDate >= seasonStart && visitDate <= seasonEnd;
  }

  function computeReleaseDates(park, visitDate) {
    const dt = parseIsoDate(visitDate);
    if (!dt) return { error: 'Enter a valid date in YYYY-MM-DD format.' };
    if (!park || typeof park !== 'object') return { error: 'Unknown park.' };

    const rule = park.releaseRule || { type: 'none' };
    const inSeason = isInSeason(visitDate, park.seasonStart, park.seasonEnd);

    if (rule.type === 'none') {
      return {
        parkId: park.id,
        visitDate,
        requiredOnDate: false,
        inSeason: false,
        verdict: 'NO GENERAL TIMED ENTRY NEEDED',
        primaryReleaseDate: null,
        secondaryReleaseDate: null,
        summary: `${park.name} does not require a general vehicle timed-entry reservation on ${formatHumanDate(visitDate)}.`,
      };
    }

    if (rule.type === 'unlimited') {
      return {
        parkId: park.id,
        visitDate,
        requiredOnDate: true,
        inSeason: true,
        verdict: 'PARKING TAG REQUIRED (NO CAPACITY CAP)',
        primaryReleaseDate: visitDate,
        secondaryReleaseDate: null,
        summary: `Buy a $5/day, $15/week, or $40/year Parking Tag anytime online or at the park if stopping longer than 15 minutes on ${formatHumanDate(visitDate)}.`,
      };
    }

    if (!inSeason) {
      return {
        parkId: park.id,
        visitDate,
        requiredOnDate: false,
        inSeason: false,
        verdict: 'OUTSIDE TYPICAL TIMED-ENTRY SEASON',
        primaryReleaseDate: null,
        secondaryReleaseDate: null,
        summary: `${formatHumanDate(visitDate)} falls outside the typical ${park.typicalSeason}. Confirm seasonal road openings and current NPS rules before going.`,
      };
    }

    let primaryReleaseDate = null;
    let secondaryReleaseDate = null;
    if (rule.type === 'first-of-prior-month') {
      const y = dt.getUTCFullYear();
      const m = dt.getUTCMonth(); // 0-indexed
      const prev = new Date(Date.UTC(y, m - 1, 1));
      primaryReleaseDate = formatIsoDate(prev);
      secondaryReleaseDate = addDaysIso(visitDate, -1);
    } else if (rule.type === 'rolling-days') {
      primaryReleaseDate = addDaysIso(visitDate, -(rule.advanceDays || 30));
      secondaryReleaseDate = rule.shortDays ? addDaysIso(visitDate, -rule.shortDays) : null;
    }

    const hourStr = rule.releaseHourLocal || '08:00';
    const tzStr = rule.tzLabel || 'local time';
    return {
      parkId: park.id,
      visitDate,
      requiredOnDate: true,
      inSeason: true,
      verdict: park.status === 'partial' ? 'RESERVATION REQUIRED FOR SPECIFIC AREA' : 'RESERVATION REQUIRED',
      primaryReleaseDate,
      secondaryReleaseDate,
      releaseClock: `${hourStr} ${tzStr}`,
      summary: primaryReleaseDate
        ? `Primary booking window opens ${formatHumanDate(primaryReleaseDate)} at ${hourStr} ${tzStr}.${secondaryReleaseDate ? ` Secondary/last-minute release opens ${formatHumanDate(secondaryReleaseDate)}.` : ''}`
        : rule.secondaryWindow || '',
    };
  }

  function estimateFees(park, passType) {
    const resFee = Number(park?.reservationFeeUsd || 0);
    const hasPass = passType === 'america-beautiful';
    const isNonresident = passType === 'nonresident';
    let entranceNote = park?.entranceFeeNote || '';
    if (hasPass) {
      entranceNote = 'America the Beautiful Pass covers park vehicle entrance fees (except Great Smoky Mountains Parking Tags and tour fees), but NEVER replaces a required timed-entry reservation.';
    } else if (isNonresident) {
      entranceNote = 'Check official NPS nonresident fee rules for international visitors age 16+ (select major parks apply a $100/person surcharge unless covered by an eligible annual/interagency pass) plus the Recreation.gov reservation fee.';
    }
    return {
      reservationFeeUsd: resFee,
      entranceNote,
    };
  }

  function buildIcsReminder({ park, visitDate, releaseDate, releaseClock }) {
    if (!park || !releaseDate || !ISO_DATE_RE.test(releaseDate)) return '';
    const stamp = releaseDate.replace(/-/g, '');
    const nextDay = (addDaysIso(releaseDate, 1) || releaseDate).replace(/-/g, '');
    const uid = `ciz-nps-${park.id}-${visitDate || stamp}@chrisizworski.com`;
    const clean = (s) => String(s || '').replace(/[\r\n]+/g, ' ').replace(/[;,]/g, ' ');
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Chris Izworski//National Park Timed Entry Calculator//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}T080000Z`,
      `DTSTART;VALUE=DATE:${stamp}`,
      `DTEND;VALUE=DATE:${nextDay}`,
      `SUMMARY:${clean(park.name)} permit window opens (${clean(releaseClock || 'check Recreation.gov')})`,
      `DESCRIPTION:${clean(`Booking window for your ${formatHumanDate(visitDate)} visit. Official portal: ${park.recreationUrl}`)}`,
      `URL:${park.recreationUrl}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  }

  return {
    parseIsoDate,
    formatIsoDate,
    formatHumanDate,
    addDaysIso,
    isInSeason,
    computeReleaseDates,
    estimateFees,
    buildIcsReminder,
  };
});
