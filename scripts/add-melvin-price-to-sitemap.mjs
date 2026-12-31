import fs from 'node:fs';

const file = 'public/sitemap.xml';
const url = 'https://chrisizworski.com/melvin-price/';
const page = fs.readFileSync('public/melvin-price/index.html', 'utf8');
const date = page.match(/"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})/)?.[1];
if (!date) throw new Error('Missing Melvin Price page modification date');
const loc = `<loc>${url}</loc>`;
let xml = fs.readFileSync(file, 'utf8');

if (!xml.includes(loc)) {
  const entry = `  <url>\n    ${loc}\n    <lastmod>${date}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>0.85</priority>\n  </url>\n`;
  if (!xml.includes('</urlset>')) throw new Error('sitemap.xml is missing </urlset>');
  xml = xml.replace('</urlset>', `${entry}</urlset>`);
  fs.writeFileSync(file, xml);
  console.log('Melvin Price sitemap entry added.');
} else {
  const start = xml.indexOf(loc) + loc.length;
  const tail = xml.slice(start);
  const updated = tail.replace(/^(\s*<lastmod>)\d{4}-\d{2}-\d{2}(<\/lastmod>)/,
    (_, open, close) => open + date + close);
  if (updated !== tail) fs.writeFileSync(file, xml.slice(0, start) + updated);
}
