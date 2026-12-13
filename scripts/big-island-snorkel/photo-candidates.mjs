#!/usr/bin/env node
// Temporary review helper: lists Wikimedia Commons photos taken near each snorkel spot,
// with their license metadata, and prints small thumbnails to the log for a place check.
// Run in CI only (the review environment cannot reach Commons). Not used by the page.
import E from '../../public/big-island-snorkel/engine.js';
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'chrisizworski-com snorkel photo review (https://chrisizworski.com/)';
const ok = (lic) => /^(public domain|pd|cc0|cc[- ]by(-sa)?[- ]?\d|cc by(-sa)? \d)/i.test(lic || '') && !/nc|nd/i.test(lic || '');
async function api(params) {
  const u = new URL(API); Object.entries({ format: 'json', origin: '*', ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: { 'User-Agent': UA } }); return r.json();
}
const strip = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
const QUERIES = { mahukona: 'Mahukona', spencer: 'Spencer Beach Park Hawaii', waialea: 'Waialea Bay Hawaii', puako: 'Puako Hawaii', kamakahonu: 'Kamakahonu', kahaluu: 'Kahaluu Beach', hookena: 'Hookena Beach' };
for (const s of E.SPOTS.filter((x) => QUERIES[x.id])) {
  const g = await api({ action: 'query', list: 'search', srsearch: `${QUERIES[s.id]} filetype:bitmap`, srnamespace: 6, srlimit: 30 });
  const titles = (g.query?.search || []).map((x) => x.title);
  if (!titles.length) { console.log(`SPOT ${s.id} none`); continue; }
  const info = await api({ action: 'query', titles: titles.slice(0, 40).join('|'), prop: 'imageinfo|coordinates', iiprop: 'url|extmetadata|size|mime', iiurlwidth: 640 });
  const pages = Object.values(info.query?.pages || {});
  const rows = pages.map((p) => { const ii = p.imageinfo?.[0] || {}; const m = ii.extmetadata || {};
    return { title: p.title, lic: m.LicenseShortName?.value, artist: strip(m.Artist?.value), desc: strip(m.ImageDescription?.value), date: strip(m.DateTimeOriginal?.value), mime: ii.mime, w: ii.width, h: ii.height, thumb: ii.thumburl, page: ii.descriptionurl, coord: p.coordinates?.[0] ? `${p.coordinates[0].lat},${p.coordinates[0].lon}` : '' }; })
    .filter((r) => r.mime === 'image/jpeg' && ok(r.lic) && r.w >= 1000 && r.w > r.h);
  console.log(`SPOT ${s.id} ${rows.length} usable of ${pages.length}`);
  for (const [i, r] of rows.slice(0, 8).entries()) {
    console.log(`CAND ${s.id}#${i} ${JSON.stringify(r)}`);
    try { const t = await fetch(r.thumb.replace(/\/640px-/, '/320px-'), { headers: { 'User-Agent': UA } }); const b = Buffer.from(await t.arrayBuffer()); console.log(`SHOT cand-${s.id}-${i} ${b.toString('base64')}`); } catch (e) { console.log(`THUMBFAIL ${s.id}#${i}`); }
  }
}
