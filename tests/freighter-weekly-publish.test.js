const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const publisher = path.resolve(__dirname, '../scripts/publish-freighter-weekly.mjs');
test('weekly publishing keeps the map first, retains every episode, and rejects duplicates without writes', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'freighter-weekly-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const page = path.join(root, 'public/great-lakes-freighter-tracking/index.html');
  const assets = path.join(root, 'public/audio/freighter-weekly');
  const manifest = path.join(root, 'data/freighter-weekly/episodes.json');
  const pkg = path.join(root, 'package');
  fs.mkdirSync(path.dirname(page), { recursive: true });
  fs.mkdirSync(pkg);
  fs.writeFileSync(page, '<main>\n  <section id="live-map"><div>Map</div></section>\n  <aside class="layup-handoff">Winter</aside>\n</main>\n');
  fs.writeFileSync(path.join(pkg, 'script.txt'), 'Transcript');
  const publish = (day, bytes = 'original', extra = []) => {
    fs.writeFileSync(path.join(pkg, 'episode.mp3'), bytes);
    return spawnSync(process.execPath, [publisher, '--root', root, '--package', pkg,
      '--date', '2026-12-0' + day, '--title', 'Episode ' + day,
      '--description', 'Test & description', '--duration-seconds', '391', ...extra],
      { encoding: 'utf8', env: { ...process.env, BLOB_READ_WRITE_TOKEN: '' } });
  };
  for (const day of [1, 2, 4, 3, 5]) {
    const r = publish(day);
    assert.equal(r.status, 0, r.stderr);
  }
  const list = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  assert.deepEqual(list.map(e => e.date), ['2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01']);
  const html = fs.readFileSync(page, 'utf8');
  assert.ok(html.indexOf('id="live-map"') < html.indexOf('id="freighter-weekly"'));
  assert.equal((html.match(/freighter-weekly:start/g) || []).length, 1);
  assert.equal(html.includes('2026-12-01-episode-1'), true);
  assert.equal(fs.readdirSync(assets).length, 10);
  for (const e of list) for (const url of [e.audio, e.transcript]) {
    assert.ok(html.includes(url));
    assert.ok(fs.existsSync(path.join(assets, path.basename(url))));
  }
  const before = fs.readFileSync(manifest, 'utf8');
  const duplicate = publish(5, 'replacement');
  assert.notEqual(duplicate.status, 0);
  assert.equal(fs.readFileSync(path.join(assets, '2026-12-05-episode-5.mp3'), 'utf8'), 'original');
  assert.equal(fs.readFileSync(manifest, 'utf8'), before);
  assert.equal(fs.readFileSync(page, 'utf8'), html);
  assert.notEqual(publish(1).status, 0);
  assert.notEqual(publish(6, 'new', ['--slug', '../bad']).status, 0);
  const remote = publish(6, 'new', ['--audio-url', 'https://test.public.blob.vercel-storage.com/episode-6.mp3']);
  assert.equal(remote.status, 0, remote.stderr);
  assert.match(fs.readFileSync(page, 'utf8'), /https:\/\/test\.public\.blob\.vercel-storage\.com\/episode-6\.mp3/);
  assert.equal(fs.existsSync(path.join(assets, '2026-12-06-episode-6.mp3')), false);
  assert.equal(fs.existsSync(path.join(assets, '2026-12-06-episode-6-transcript.txt')), true);
});

test('paused podcast rejects publisher writes and public asset or player regressions', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'freighter-weekly-paused-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const page = path.join(root, 'public/great-lakes-freighter-tracking/index.html');
  const assets = path.join(root, 'public/audio/freighter-weekly');
  const pkg = path.join(root, 'package');
  const checker = path.resolve(__dirname, '../scripts/check-freighter-weekly.mjs');
  fs.mkdirSync(path.dirname(page), { recursive: true });
  fs.mkdirSync(pkg);
  const paused = '<main><section id="live-map">Map</section><!-- freighter-weekly:paused --><aside class="layup-handoff">Winter</aside></main>';
  fs.writeFileSync(page, paused);
  fs.writeFileSync(path.join(pkg, 'script.txt'), 'Transcript');
  fs.writeFileSync(path.join(pkg, 'episode.mp3'), 'audio');
  const run = (script, args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const result = run(publisher, ['--root', root, '--package', pkg, '--date', '2026-12-14',
    '--title', 'Not for publishing', '--description', 'Regression test', '--duration-seconds', '360']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Freighter Weekly is paused/);
  assert.equal(fs.readFileSync(page, 'utf8'), paused);
  assert.equal(fs.existsSync(path.join(root, 'data')), false);
  assert.equal(fs.existsSync(assets), false);
  assert.equal(run(checker, [root]).status, 0);
  fs.mkdirSync(assets, { recursive: true });
  fs.writeFileSync(path.join(assets, 'old.mp3'), 'old audio');
  assert.match(run(checker, [root]).stderr, /still in the public tree/);
  fs.rmSync(assets, { recursive: true });
  fs.writeFileSync(page, paused + '<!-- freighter-weekly:start -->');
  assert.match(run(checker, [root]).stderr, /still appears on the tracker/);
});
