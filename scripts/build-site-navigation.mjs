import { readdir, readFile, writeFile } from 'node:fs/promises';
import { addSiteNavigation } from '../lib/site-navigation.mjs';

let count = 0;
for (const path of await readdir('public', { recursive: true })) {
  if (path !== 'index.html' && !path.endsWith('/index.html')) continue;
  const file = 'public/' + path;
  const html = await readFile(file, 'utf8');
  const next = addSiteNavigation(html, '/' + path.slice(0, -'index.html'.length));
  if (next.includes('<header data-site-navigation>')) {
    throw new Error(`${file} has an unresolved site header. Put only navigation links in the leading header.`);
  }
  if (next === html) continue;
  await writeFile(file, next);
  count++;
}
console.log(`Shared site navigation applied to ${count} pages.`);
