// One server-rendered header. New templates can supply <header data-site-navigation>
// with just their local links. Legacy adapters accept only simple, leading site links.
const destinations = [
  ['/tools/', 'Tools'], ['/guides/', 'Guides'],
  ['/', 'Home'], ['/national-tools/', 'U.S. Tools'], ['/michigan-gardening/', 'Gardening'],
  ['/great-lakes/', 'Great Lakes'], ['/great-lakes-gazette/', 'Gazette'],
  ['/start-here/', 'Start Here'], ['/chris-izworski/', 'About Chris'], ['/blog/', 'Blog'],
];
const globalPaths = new Set(destinations.map(([path]) => path));
const home = '<a href="/" aria-label="Chris Izworski home"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><path fill="currentColor" d="M4 11a8 8 0 0 1 16 0Z"/><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M2 15q3-2 6 0t6 0 8 0M5 19q3-2 6 0t7 0"/></svg>Chris Izworski</a>';
const assets = '<link rel="stylesheet" href="/assets/site-navigation.css">\n<script defer src="/assets/site-navigation.js"></script>\n';

function render({ links, brand = home, ribbon = '' }, route) {
  // The homepage keeps Start Here and About beside Photos and Timeline.
  // Only move links present in its masthead, keeping Tools and Guides first.
  const promoted = new Set(route === '/' ? links
    .filter(({ href }) => href === '/start-here/' || href === '/chris-izworski/')
    .map(({ href }) => href) : []);
  const local = links.filter(link => !globalPaths.has(link.href) || promoted.has(link.href));
  const [tools, guides, ...menu] = destinations.filter(([path]) => !promoted.has(path)).map(([path, label]) => {
    const original = links.find(link => link.href === path);
    const tracking = original?.html.match(/\sdata-[\w-]+="[^"]*"/g)?.join('') || '';
    return `<a href="${path}"${tracking}${path === route ? ' aria-current="page"' : ''}>${label}</a>`;
  });
  const shortcuts = local.map(({href, html}) => href === route && !html.includes('aria-current=')
    ? html.replace('<a ', '<a aria-current="page" ') : html);
  const related = shortcuts.length ? `<nav aria-label="Related pages">${shortcuts.join('\n')}</nav>` : '';
  return `<header id="ci-nav" data-no-ads>
  <nav aria-label="Site">
    <div class="ci-brand">${brand}</div>
    ${tools}
    ${guides}
    <details><summary>Menu</summary>
      <div class="ci-more">${menu.join('\n')}</div>${ribbon}
    </details>
  </nav>${related}
</header>`;
}

// Do not infer navigation from arbitrary content, headings, IDs or interactive controls.
function plainLinks(fragment) {
  const anchor = /<a\b[^>]*?\shref="([^"]+)"[^>]*>[^]*?<\/a>/gi;
  const remainder = fragment.replace(anchor, '').replace(/<\/?(?:nav|div|p|span|strong)\b[^>]*>/gi, '');
  if (remainder.trim() || /<(?!\/?(?:a|nav|div|p|span|strong)\b)|\s(?:id|on\w+|aria-controls)\s*=/i.test(fragment)) return null;
  return [...fragment.matchAll(anchor)].map(([html, href]) => ({html, href}));
}

function readHeader(start, route) {
  // The home page and directories have a richer byline. Retain it, the h1, and dossier.
  const mast = start.match(/^(?<ribbon><div class="hm-authority-ribbon"[^]*?)?<header class="hm-masthead">([^]*?)<\/header>/);
  if (mast) {
    const brand = mast[2].match(/<div class="hm-brand-group">[^]*?<\/div>\s*<\/div>/)?.[0];
    const nav = mast[2].match(/<nav class="hm-primary-nav"[^>]*>([^]*?)<\/nav>/);
    if (!brand || !nav) return null;
    // Keep the homepage's two source landmarks separate until both sets of links are validated.
    const profile = route === '/' && mast[2].match(/<nav class="hm-primary-nav hm-profile-nav" aria-label="About Chris and his work">([^]*?)<\/nav>/);
    const withoutNav = mast[2].replace(brand, '').replace(nav[0], '');
    const rest = (profile ? withoutNav.replace(profile[0], '') : withoutNav)
      .replace(/<button class="hf-menu"[^>]*>Menu<\/button>/, '').replace(/<\/?div\b[^>]*>/g, '');
    const links = plainLinks(nav[1] + (profile ? profile[1] : ''));
    if (!links || rest.trim()) return null;
    return { source: mast[0], brand, ribbon: mast.groups.ribbon, links };
  }

  const explicit = start.match(/^<header data-site-navigation>([^]*?)<\/header>/);
  if (explicit) {
    const links = plainLinks(explicit[1]);
    return links ? { source: explicit[0], links } : null;
  }
  // Older templates can place the navigation directly after a brand-only header.
  const match = start.match(/^<header(?: class="[\w -]+")?>([^]*?)<\/header>/)
    || start.match(/^<div class="header">([^]*?)<\/div>/)
    || start.match(/^<nav aria-label="Site">([^]*?)<\/nav>/);
  if (!match) return null;
  let source = match[0];
  const following = start.slice(source.length);
  const sibling = following.match(/^\s*<nav class="(?:site-)?nav"[^>]*>([^]*?)<\/nav>/)
    || following.match(/^\s*<div class="nav">([^]*?)<\/div>/);
  if (sibling) source += sibling[0];
  else if (/^\s*<nav\b/.test(following) || source.startsWith('<div')) return null;

  const links = plainLinks(match[1] + (sibling?.[1] || ''));
  if (!links) return null;
  const first = links[0];
  if (first?.href !== '/' || /\s(?:target|data-[\w-]+)=/i.test(first.html)) return null;
  const name = first.html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const identity = name.match(/^Chris Izworski(?: (?:\/ )?(Great Lakes Desk|Waterways|Field notes|National Tools|Outdoor decision tools))?$/i);
  if (!identity) return null;
  const brand = identity[1] ? home + `<span class="ci-section">${identity[1]}</span>` : home;
  return { source, brand, links: links.slice(1) };
}

export function addSiteNavigation(html, route) {
  if (/^\/(?:synced-national-tools|national-tools|isle-royale|ballard-locks|ontario-fishing-lake-finder)(?:\/|$)/.test(route)) return html;
  const lead = html.match(/<\/head>\s*<body\b[^>]*>\s*(?:<a\b[^>]*class="[^"]*skip[^"]*"[^>]*>[^<]*<\/a>\s*)?/i);
  if (!lead || html.includes('id="ci-nav"')) return html;
  const offset = lead.index + lead[0].length;
  const header = readHeader(html.slice(offset, offset + 6000), route);
  if (!header) return html;
  return html.slice(0, lead.index) + assets + lead[0] + render(header, route) + html.slice(offset + header.source.length);
}
