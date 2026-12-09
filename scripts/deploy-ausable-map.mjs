#!/usr/bin/env node
// Deploys tool-sources/ausable-river-map/index.html to the separate
// ausable-river-map Vercel project, keeping every other original file
// (API functions, share images, vercel.json, robots, sitemap) by its
// recorded SHA-1. Preview unless `--target production` is passed.
// Run only from the manual "Au Sable map deploy" workflow on main.
import { readFileSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'tool-sources/ausable-river-map');
export const TEAM_ID = 'team_SibGYOKdlEddaSrq3xHqX8z0';
export const PROJECT_ID = 'prj_RxnFBKojdNecsId0tSc90C0Z3b5r';
export const PROJECT_NAME = 'ausable-river-map';
const API = 'https://api.vercel.com';
const sha1 = buf => createHash('sha1').update(buf).digest('hex');

export function parseTarget(argv) {
  const i = argv.indexOf('--target');
  const value = i === -1 ? 'preview' : argv[i + 1];
  if (value !== 'preview' && value !== 'production') throw new Error(`--target must be preview or production, got ${value}`);
  return value;
}

// Every original file except index.html, which is replaced by the repo copy.
export function originalFilesToKeep(provenance) {
  if (provenance.projectId !== PROJECT_ID) throw new Error('provenance projectId does not match the Au Sable project');
  const files = (provenance.originalFiles || []).filter(f => f.path !== 'index.html');
  for (const f of files) {
    if (!/^[a-f0-9]{40}$/.test(f.sha || '') || !f.path || f.path.startsWith('/') || f.path.includes('..')) throw new Error(`bad provenance entry ${JSON.stringify(f)}`);
  }
  if (!files.some(f => f.path === 'vercel.json') || !files.some(f => f.path === 'api/snapshot.js')) throw new Error('provenance is missing supporting files');
  return files;
}

export function deploymentBody({ kept, sizes, index, target }) {
  const files = kept.map(f => {
    const size = sizes.get(f.sha);
    if (!Number.isInteger(size)) throw new Error(`no verified size for ${f.path}`);
    return { file: f.path, sha: f.sha, size };
  });
  files.push({ file: 'index.html', sha: index.sha, size: index.size });
  const body = { name: PROJECT_NAME, project: PROJECT_ID, files, meta: { source: 'izworskic/chrisizworski-com tool-sources/ausable-river-map', commit: process.env.GITHUB_SHA || 'local' } };
  if (target === 'production') body.target = 'production';
  return body;
}

async function vercel(method, url, { token, body, headers = {}, raw = false, fetchFn = fetch } = {}) {
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetchFn(`${API}${url}${sep}teamId=${TEAM_ID}`, { method, headers: { Authorization: `Bearer ${token}`, ...headers }, body });
  if (!res.ok) throw new Error(`Vercel ${method} ${url.split('?')[0]} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return raw ? res : res.json();
}

// Reads one original file back from Vercel and returns its verified byte size.
async function verifiedSize(deploymentId, file, token, fetchFn) {
  const res = await vercel('GET', `/v8/deployments/${deploymentId}/files/${file.sha}`, { token, raw: true, fetchFn });
  let bytes;
  if (String(res.headers.get('content-type') || '').includes('application/json')) {
    const json = await res.json();
    bytes = Buffer.from(String(json.data ?? ''), 'base64');
  } else {
    bytes = Buffer.from(await res.arrayBuffer());
  }
  if (sha1(bytes) !== file.sha) throw new Error(`content of ${file.path} does not match its recorded SHA-1`);
  return bytes.length;
}

export function readProvenance() { return JSON.parse(readFileSync(path.join(SOURCE, 'provenance.json'), 'utf8')); }

export async function deploy({ target, token, fetchFn = fetch, log = console.log, sleep = ms => new Promise(r => setTimeout(r, ms)), provenance = null }) {
  if (!token) throw new Error('VERCEL_TOKEN is not set. Add it as a repository secret before running this workflow.');
  provenance = provenance || readProvenance();
  const kept = originalFilesToKeep(provenance);
  const html = readFileSync(path.join(SOURCE, 'index.html'));
  const index = { sha: sha1(html), size: html.length };

  // Read the kept files back from the recovered deployment, or from the current
  // production deployment if that one has been removed. Both hold the same hashes.
  const sources = [provenance.deploymentId];
  try {
    const list = await vercel('GET', `/v6/deployments?projectId=${PROJECT_ID}&target=production&state=READY&limit=1`, { token, fetchFn });
    const current = list.deployments && list.deployments[0] && list.deployments[0].uid;
    if (current && current !== provenance.deploymentId) sources.push(current);
  } catch (error) { log(`Could not list production deployments: ${error.message}`); }
  const sizes = new Map();
  for (const f of kept) {
    let lastError;
    for (const source of sources) {
      try { sizes.set(f.sha, await verifiedSize(source, f, token, fetchFn)); lastError = null; break; }
      catch (error) { lastError = error; }
    }
    if (lastError) throw lastError;
  }
  log(`Verified ${kept.length} original files against their recorded SHA-1.`);

  await vercel('POST', '/v2/files', { token, fetchFn, body: html, headers: { 'Content-Type': 'application/octet-stream', 'x-vercel-digest': index.sha, 'Content-Length': String(index.size) } });
  log(`Uploaded index.html (${index.size} bytes, sha1 ${index.sha}).`);

  const created = await vercel('POST', '/v13/deployments', { token, fetchFn, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(deploymentBody({ kept, sizes, index, target })) });
  log(`Created ${target} deployment ${created.id}.`);

  let state = created.readyState, info = created;
  for (let i = 0; i < 60 && !['READY', 'ERROR', 'CANCELED'].includes(state); i++) {
    await sleep(5000);
    info = await vercel('GET', `/v13/deployments/${created.id}`, { token, fetchFn });
    state = info.readyState;
  }
  if (state !== 'READY') throw new Error(`deployment ${created.id} ended ${state}`);
  const url = `https://${info.url}`;

  const page = await fetchFn(url + '/');
  const served = Buffer.from(await page.arrayBuffer());
  if (!page.ok || sha1(served) !== index.sha) throw new Error(`${url}/ did not serve the repo index.html (HTTP ${page.status})`);
  const snap = await fetchFn(url + '/api/snapshot');
  log(`Ready: ${url}  page sha1 matches; /api/snapshot HTTP ${snap.status}`);
  if (target === 'production') {
    const live = await fetchFn('https://ausable.chrisizworski.com/', { headers: { 'Cache-Control': 'no-cache' } });
    const liveSha = sha1(Buffer.from(await live.arrayBuffer()));
    log(`ausable.chrisizworski.com: HTTP ${live.status}, ${liveSha === index.sha ? 'serving the new page' : 'not yet serving the new page (cache or alias); recheck in a few minutes'}`);
  }
  return { id: created.id, url, state };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const target = parseTarget(process.argv);
    const result = await deploy({ target, token: process.env.VERCEL_TOKEN });
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Au Sable map ${target} deployment: ${result.url}\n`);
  } catch (error) {
    console.error(String(error.message || error));
    process.exitCode = 1;
  }
}
