// Optional local check. Input consists of three saved Dec 20, 2026 HTML
// reports in an external folder. No fetch, publishing or local storage.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { parsePukaskwaConditions } from '../lib/pukaskwa/conditions.mjs';
import { recordSuccess } from '../lib/pukaskwa/condition-monitor.mjs';
import { projectPukaskwaFeed } from '../lib/pukaskwa/public-status.mjs';
import ski from '../lib/michigan-ski/official-reports.js';
import { pukaskwa, skiVisit } from '../tests/platform/operating-windows.mjs';
const dir=process.argv[2];
if (!dir) throw Error('Supply the folder with dated source samples. See docs/PLATFORM_INTELLIGENCE.md.');
const read=name=>fs.readFileSync(path.join(dir,name+'.html'),'utf8');
const nowMs=Date.parse('2026-12-20T19:30Z'), minute=60000;
const trip={nowMs,arrivalMs:nowMs,returnByMs:nowMs+180*minute,returnMinutes:30};
const stamp=new Date(nowMs).toISOString();
const snapshot=parsePukaskwaConditions(read('pukaskwa'),stamp);
const {feed}=recordSuccess(null,snapshot,stamp);
const hikes=projectPukaskwaFeed(feed,nowMs).dayHikes;
const park=pukaskwa({...trip,preferences:{minutes:120,effort:'moderate',vibe:'coast'}},feed,null);
assert.equal(park.status,'unknown');
assert.equal(park.reason,'parking');
assert.equal(hikes.filter(t=>t.status==='recently-reported-open').length,0);
console.log('Pukaskwa',hikes.length,'day hikes, no recent affirmative trail reports, parking unverified');
for (const slug of ['nubs-nob','caberfae-peaks']) {
  const report={slug,html:read(slug),url:ski.SOURCES[slug].url,checkedMs:nowMs};
  const plan={...trip,slug,durationMinutes:120};
  const result=skiVisit(plan,report);
  assert.equal(result.status,slug==='nubs-nob'?'fits':'closed');
  if (slug==='nubs-nob') {
    assert.equal(result.windows[0].latestStartMs,nowMs);
    assert.equal(result.windows[0].endMs,nowMs+120*minute);
    assert.equal(skiVisit({...plan,arrivalMs:nowMs+minute},report).longestMs,119*minute);
  }
  console.log(slug,'simulated 2:30 pm arrival for two hours',result.status);
}
