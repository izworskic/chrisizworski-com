// Name the maker at the end of a page title.
//
// Owner decision, December 30, 2026: every tool and field guide names
// Chris Izworski in its published <title>, as every tool page did in June 2026.
// Used by the site build for pages published here and by the page shell for
// tools hosted by their own apps. It changes the text inside <title> only.
export const creator = 'Chris Izworski';
const suffix = ' | ' + creator;
// Comments, scripts and styles are skipped so a title written inside one is never read as the page title.
const token = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<title\b[^>]*>([\s\S]*?)<\/title\s*>|<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const attr = (tag, name) => {
  const m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(tag);
  return m ? (m[1] ?? m[2]) : undefined;
};

// Returns the page with the creator's name at the end of its title, or the page unchanged.
// Drafts marked noindex, pages without a title and titles that already name him are left alone.
export function creditTitle(html) {
  const end = html.search(/<\/head\s*>/i);
  if (end < 0) return html;
  let title;
  for (const m of html.slice(0, end).matchAll(token)) {
    const tag = m[0];
    if (/^<meta\b/i.test(tag)) {
      if ((attr(tag, 'name') || '').toLowerCase() === 'robots' && /\b(?:noindex|none)\b/i.test(attr(tag, 'content') || '')) return html;
    } else if (/^<title\b/i.test(tag) && !title) {
      const open = tag.indexOf('>') + 1;
      title = {text: m[1], start: m.index + open, end: m.index + open + m[1].length};
    }
  }
  if (!title) return html;
  const written = title.text.replace(/\s+$/, '');
  if (!written.trim() || /izworski/i.test(written)) return html;
  return html.slice(0, title.start) + written + suffix + html.slice(title.end);
}
