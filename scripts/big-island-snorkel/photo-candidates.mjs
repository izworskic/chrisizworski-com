#!/usr/bin/env node
// Temporary review helper: prints the chosen Commons photos (960 px thumbnails) and their
// license metadata to the CI log, so they can be checked and committed with credits.
// The review environment cannot reach Commons directly. Not used by the page.
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'chrisizworski-com snorkel photo review (https://chrisizworski.com/)';
const FILES = {
  spencer: 'File:Spencer Beach, Samuel M. Spencer Beach Park, Waimea (504685) (24178609306).jpg',
  hapuna: 'File:Hapuna Beach (26172337253).jpg',
  abay: "File:View of Anaeho'omalu Bay.JPG",
  kiholo: 'File:Kiholo Bay Palms.jpg',
  kamakahonu: 'File:Kamakahonu, Kona.jpg',
  kahaluu: 'File:Kahaluu Beach Park.jpg',
  kealakekua: "File:Captain James Cook's Monument - panoramio.jpg",
  twostep: 'File:Honaunau Bay, Captain Cook (504626) (23471462844).jpg'
};
const u = new URL(API);
Object.entries({ action: 'query', format: 'json', origin: '*', titles: Object.values(FILES).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: 960 }).forEach(([k, v]) => u.searchParams.set(k, v));
const j = await (await fetch(u, { headers: { 'User-Agent': UA } })).json();
const pages = Object.values(j.query?.pages || {});
for (const [id, title] of Object.entries(FILES)) {
  const p = pages.find((x) => x.title === title || x.title === title.replace(/_/g, ' '));
  const ii = p?.imageinfo?.[0]; const m = ii?.extmetadata || {};
  if (!ii) { console.log(`MISSING ${id} ${title}`); continue; }
  const meta = { id, title: p.title, page: ii.descriptionurl, license: m.LicenseShortName?.value, licenseUrl: m.LicenseUrl?.value, artist: String(m.Artist?.value || '').replace(/<[^>]+>/g, '').trim(), credit: String(m.Credit?.value || '').replace(/<[^>]+>/g, '').trim().slice(0, 200), date: m.DateTimeOriginal?.value, w: ii.width, h: ii.height };
  console.log(`META ${JSON.stringify(meta)}`);
  const b = Buffer.from(await (await fetch(ii.thumburl, { headers: { 'User-Agent': UA } })).arrayBuffer());
  console.log(`IMG ${id} ${b.toString('base64')}`);
}
