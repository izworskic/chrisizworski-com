// robots.txt gate for the weekly seed price read. Each store's own rules decide what the
// harvest may fetch: a disallowed feed is skipped and logged, never fetched.
// Follows RFC 9309: the group for our agent token or "*", longest matching rule wins,
// Allow wins a tie, "*" is a wildcard and "$" anchors the end.

export const AGENT_TOKEN = 'chrisizworski-seed-finder';

export function parseRobots(text, agent = AGENT_TOKEN) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) { current = { agents: [], rules: [], delay: null }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === 'allow' || key === 'disallow') current.rules.push({ allow: key === 'allow', pattern: value });
    else if (key === 'crawl-delay' && Number.isFinite(Number(value))) current.delay = Number(value);
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.toLowerCase().includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
  return {
    rules: chosen.flatMap((g) => g.rules).filter((r) => r.pattern !== ''), // an empty Disallow allows everything
    delaySeconds: chosen.map((g) => g.delay).filter((d) => d != null).reduce((a, b) => Math.max(a, b), 0),
  };
}

function toRegex(pattern) {
  const anchored = pattern.endsWith('$');
  const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

export function robotsAllows(parsed, pathAndQuery) {
  let best = null;
  for (const r of parsed.rules) {
    if (!toRegex(r.pattern).test(pathAndQuery)) continue;
    const len = r.pattern.length;
    if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
  }
  return best ? best.allow : true;
}

// The paths each reader requests, so the gate checks exactly what will be fetched.
export function pathsFor(store) {
  if (store.platform === 'shopify') return ['/products.json?limit=250&page=1', ...(store.pageSeedCount ? ['/products/example'] : [])];
  if (store.platform === 'woo') return ['/wp-json/wc/store/v1/products?per_page=100&page=1'];
  if (store.platform === 'johnnys') return [...Object.values(store.categories).map((c) => `${c}?sz=500`), '/vegetables/example-1234.html'];
  return ['/'];
}
