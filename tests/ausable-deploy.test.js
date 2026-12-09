const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');

const root = path.join(__dirname, '..');
const provenance = JSON.parse(readFileSync(path.join(root, 'tool-sources/ausable-river-map/provenance.json'), 'utf8'));
const html = readFileSync(path.join(root, 'tool-sources/ausable-river-map/index.html'));
const sha1 = buf => createHash('sha1').update(buf).digest('hex');
const load = () => import('../scripts/deploy-ausable-map.mjs');

test('Au Sable deploy defaults to preview and accepts only preview or production', async () => {
  const { parseTarget } = await load();
  assert.equal(parseTarget(['node', 'x']), 'preview');
  assert.equal(parseTarget(['node', 'x', '--target', 'production']), 'production');
  assert.throws(() => parseTarget(['node', 'x', '--target', 'prod']));
});

test('Au Sable deploy keeps all 49 supporting files and replaces only index.html', async () => {
  const { originalFilesToKeep, deploymentBody, PROJECT_ID } = await load();
  const kept = originalFilesToKeep(provenance);
  assert.equal(kept.length, 49);
  assert.ok(!kept.some(f => f.path === 'index.html'));
  const sizes = new Map(kept.map(f => [f.sha, 10]));
  const index = { sha: sha1(html), size: html.length };
  const preview = deploymentBody({ kept, sizes, index, target: 'preview' });
  assert.equal(preview.project, PROJECT_ID);
  assert.equal(preview.target, undefined);
  assert.equal(preview.files.length, 50);
  assert.deepEqual(preview.files.at(-1), { file: 'index.html', sha: index.sha, size: index.size });
  assert.equal(deploymentBody({ kept, sizes, index, target: 'production' }).target, 'production');
  assert.throws(() => deploymentBody({ kept, sizes: new Map(), index, target: 'preview' }), /no verified size/);
  assert.throws(() => originalFilesToKeep({ ...provenance, projectId: 'prj_other' }));
});

// A fake Vercel API. Original files are served as fixture bytes keyed by their real SHA-1.
function mockVercel(contents, { tamper = false } = {}) {
  const calls = [];
  const res = (body, type = 'application/json') => ({ ok: true, status: 200, headers: new Map([['content-type', type]]), json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => body });
  const fetchFn = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body });
    const u = new URL(url);
    if (u.pathname === '/v6/deployments') return res({ deployments: [{ uid: 'dpl_current' }] });
    const file = u.pathname.match(/^\/v8\/deployments\/[^/]+\/files\/([a-f0-9]{40})$/);
    if (file) return res({ data: (tamper ? Buffer.from('tampered') : contents.get(file[1])).toString('base64') });
    if (u.pathname === '/v2/files') return res({});
    if (u.pathname === '/v13/deployments' && opts.method === 'POST') return res({ id: 'dpl_new', readyState: 'BUILDING', url: 'ausable-new.vercel.app' });
    if (u.pathname === '/v13/deployments/dpl_new') return res({ id: 'dpl_new', readyState: 'READY', url: 'ausable-new.vercel.app' });
    if (u.hostname === 'ausable-new.vercel.app' && u.pathname === '/') return res(new Uint8Array(html).buffer, 'text/html');
    if (u.hostname === 'ausable-new.vercel.app') return res({});
    throw new Error('unexpected ' + url);
  };
  return { calls, fetchFn };
}

function fixtureProvenance() {
  const contents = new Map();
  const fake = { ...provenance, originalFiles: provenance.originalFiles.map((f, i) => {
    if (f.path === 'index.html') return f;
    const bytes = Buffer.from(`fixture-${i}`);
    contents.set(sha1(bytes), bytes);
    return { ...f, sha: sha1(bytes) };
  }) };
  return { fake, contents };
}

const quiet = { log: () => {}, sleep: async () => {} };

test('Au Sable deploy refuses to run without a token and stops on a file that fails its hash check', async () => {
  const { deploy } = await load();
  await assert.rejects(deploy({ target: 'preview', token: '' }), /VERCEL_TOKEN/);
  const { fake, contents } = fixtureProvenance();
  const { calls, fetchFn } = mockVercel(contents, { tamper: true });
  await assert.rejects(deploy({ target: 'preview', token: 't', fetchFn, provenance: fake, ...quiet }), /does not match its recorded SHA-1/);
  assert.ok(!calls.some(c => c.url.includes('/v13/deployments') && c.method === 'POST'), 'nothing deployed after a failed check');
});

test('Au Sable deploy uploads the page, creates a preview and checks the served page', async () => {
  const { deploy } = await load();
  const { fake, contents } = fixtureProvenance();
  const { calls, fetchFn } = mockVercel(contents);
  const out = await deploy({ target: 'preview', token: 't', fetchFn, provenance: fake, ...quiet });
  assert.deepEqual(out, { id: 'dpl_new', url: 'https://ausable-new.vercel.app', state: 'READY' });
  const upload = calls.find(c => c.url.includes('/v2/files'));
  assert.ok(upload.url.includes('teamId=team_SibGYOKdlEddaSrq3xHqX8z0'));
  const body = JSON.parse(calls.find(c => c.url.includes('/v13/deployments') && c.method === 'POST').body);
  assert.equal(body.target, undefined, 'preview by default');
  assert.equal(body.files.length, 50);
  assert.ok(body.files.every(f => Number.isInteger(f.size)));
});

test('Au Sable deploy workflow runs only by hand, on main, preview by default', () => {
  const wf = readFileSync(path.join(root, '.github/workflows/ausable-map-deploy.yml'), 'utf8');
  assert.match(wf, /on:\n  workflow_dispatch:/);
  assert.doesNotMatch(wf, /schedule:|push:|pull_request/);
  assert.match(wf, /default: preview/);
  assert.match(wf, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /secrets\.VERCEL_TOKEN/);
  assert.match(wf, /permissions:\n  contents: read/);
});
