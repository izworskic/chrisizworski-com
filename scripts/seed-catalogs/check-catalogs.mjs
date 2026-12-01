#!/usr/bin/env node
// Weekly seed catalog request-page check. Run by .github/workflows/seed-catalog-check.yml,
// which writes the result to the isolated seed-catalogs-data branch (never main, so it
// costs no Vercel build).
//
//   node scripts/seed-catalogs/check-catalogs.mjs --output status.json
//
// For each company in data/seed-catalogs/roster.json it records only:
//   - whether the request page loaded, was blocked for automated clients, or failed
//   - whether the page text names the coming season's year (for example 2027 in December 2026)
// It never fills in forms and never claims a catalog is in stock.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..', '..');
const ROSTER_PATH = path.join(root, 'data/seed-catalogs/roster.json');
const USER_AGENT = 'chrisizworski.com seed catalog link check (+https://chrisizworski.com/seed-catalogs/)';
const TIMEOUT_MS = 20000;

// Seed catalogs for a spring arrive the winter before, so from July on the coming season is
// next year's.
export function seasonYear(date) {
  const year = date.getUTCFullYear();
  return date.getUTCMonth() >= 6 ? year + 1 : year;
}

export function classify({ status, text, error }, season) {
  if (error) return { state: 'error', reason: 'did not respond' };
  if (status === 401 || status === 403 || status === 429) return { state: 'blocked', reason: `HTTP ${status}` };
  if (status < 200 || status >= 400) return { state: 'error', reason: `HTTP ${status}` };
  const html = String(text || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  // Image alt text counts: catalog covers often carry the year only there.
  const alts = [...html.matchAll(/\balt="([^"]*)"/gi)].map((m) => m[1]).join(' ');
  const visible = `${html.replace(/<[^>]+>/g, ' ')} ${alts}`;
  if (new RegExp(`\\b${season}\\b`).test(visible)) return { state: 'season', reason: `names ${season}` };
  return { state: 'reachable', reason: 'loads' };
}

async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
    });
    const text = res.ok ? (await res.text()).slice(0, 2_000_000) : '';
    return { status: res.status, text, finalUrl: res.url };
  } catch (err) {
    return { error: err.name === 'AbortError' ? 'timeout' : (err.cause?.code || err.message) };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAll(roster, { now = new Date(), fetcher = fetchPage } = {}) {
  const season = seasonYear(now);
  const results = {};
  for (const company of roster.companies) {
    const page = await fetcher(company.requestUrl);
    results[company.id] = { ...classify(page, season), status: page.status ?? null };
  }
  const counts = Object.values(results).reduce((acc, r) => ({ ...acc, [r.state]: (acc[r.state] || 0) + 1 }), {});
  return { schema: 1, checkedAt: now.toISOString(), seasonYear: season, counts, results };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const outIndex = process.argv.indexOf('--output');
  const output = outIndex > 0 ? process.argv[outIndex + 1] : null;
  const roster = JSON.parse(fs.readFileSync(ROSTER_PATH, 'utf8'));
  const report = await checkAll(roster);
  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (output) fs.writeFileSync(output, json);
  else process.stdout.write(json);
  console.error(`Checked ${roster.companies.length} request pages for season ${report.seasonYear}: ${JSON.stringify(report.counts)}`);
  // A site outage is reported in the data, not as a failed run. Fail only if nothing loaded,
  // which points at the runner's network rather than the seed companies.
  const loaded = (report.counts.season || 0) + (report.counts.reachable || 0);
  if (loaded === 0) process.exit(1);
}
