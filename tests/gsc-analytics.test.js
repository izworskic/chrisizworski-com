const test = require('node:test');
const assert = require('node:assert/strict');

async function load(name) { return import(`../lib/gsc/${name}.mjs`); }

test('buildWindows uses final-data lag and aligned 28 day windows', async () => {
  const { buildWindows } = await load('search-console');
  const w = buildWindows({ now: new Date('2026-10-04T16:00:00Z'), finalLagDays: 2 });
  assert.deepEqual(w.current, { startDate: '2026-09-05', endDate: '2026-10-02' });
  assert.deepEqual(w.previous, { startDate: '2026-08-08', endDate: '2026-09-04' });
  assert.deepEqual(w.current7, { startDate: '2026-09-26', endDate: '2026-10-02' });
});

test('pageFamily groups national tools without losing nested families', async () => {
  const { pageFamily } = await load('classify');
  assert.equal(pageFamily('https://chrisizworski.com/fall-color/porcupine-mountains-fall-color/'), 'fall-color');
  assert.equal(pageFamily('https://chrisizworski.com/national-tools/niagara-rainbow/'), 'niagara-rainbow');
  assert.equal(pageFamily('https://chrisizworski.com/national-tools/coastal/thunder-hole-live/'), 'coastal/thunder-hole-live');
});

test('compareDimension identifies breakout, decay, seasonal return, and CTR leak', async () => {
  const { compareDimension } = await load('classify');
  const current = [
    { page: 'https://x.test/new/', clicks: 30, impressions: 900, ctr: 0.033, position: 8 },
    { page: 'https://x.test/seasonal/', clicks: 20, impressions: 500, ctr: 0.04, position: 6 },
    { page: 'https://x.test/decay/', clicks: 5, impressions: 200, ctr: 0.025, position: 12 },
    { page: 'https://x.test/benchmark/', clicks: 50, impressions: 500, ctr: 0.10, position: 8 },
  ];
  const previous = [
    { page: 'https://x.test/new/', clicks: 5, impressions: 200, ctr: 0.025, position: 18 },
    { page: 'https://x.test/seasonal/', clicks: 2, impressions: 80, ctr: 0.025, position: 20 },
    { page: 'https://x.test/decay/', clicks: 20, impressions: 600, ctr: 0.033, position: 8 },
    { page: 'https://x.test/benchmark/', clicks: 45, impressions: 480, ctr: 0.094, position: 8 },
  ];
  const yearAgo = [
    { page: 'https://x.test/new/', clicks: 0, impressions: 10, ctr: 0, position: 30 },
    { page: 'https://x.test/seasonal/', clicks: 18, impressions: 450, ctr: 0.04, position: 7 },
    { page: 'https://x.test/decay/', clicks: 10, impressions: 300, ctr: 0.033, position: 10 },
  ];
  const { rows } = compareDimension(current, previous, yearAgo, 'page');
  const by = Object.fromEntries(rows.map((r) => [r.page, r]));
  assert.equal(by['https://x.test/new/'].classification, 'BREAKOUT');
  assert.equal(by['https://x.test/seasonal/'].classification, 'SEASONAL');
  assert.equal(by['https://x.test/decay/'].classification, 'DECAYING');
  assert.ok(by['https://x.test/new/'].potentialClicks > 0);
});

test('querySearchAnalytics paginates beyond a single response', async () => {
  const { querySearchAnalytics } = await load('search-console');
  let calls = 0;
  const fetchImpl = async (_url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    const rows = body.startRow === 0 ? Array.from({ length: 2 }, (_, i) => ({ keys: [`q${i}`] })) : [{ keys: ['q2'] }];
    return { ok: true, status: 200, json: async () => ({ rows }) };
  };
  const rows = await querySearchAnalytics({ accessToken: 'x', siteUrl: 'sc-domain:x.test', startDate: '2026-01-01', endDate: '2026-01-02', dimensions: ['query'], rowLimit: 2, maxRows: 10, fetchImpl });
  assert.equal(calls, 2);
  assert.equal(rows.length, 3);
});

test('GSC scheduled endpoint accepts CRON secret or injected valid GitHub OIDC token only', async () => {
  const { authorizeGscRequest } = require('../lib/gsc/github-actions-oidc.js');
  assert.equal(await authorizeGscRequest({ authorization: 'Bearer cron-x', cronSecret: 'cron-x' }), true);
  assert.equal(await authorizeGscRequest({ authorization: 'Bearer oidc-x', cronSecret: 'cron-x', verifyToken: async (token) => token === 'oidc-x' }), true);
  assert.equal(await authorizeGscRequest({ authorization: 'Bearer bad', cronSecret: 'cron-x', verifyToken: async () => false }), false);
  assert.equal(await authorizeGscRequest({ authorization: '', cronSecret: 'cron-x', verifyToken: async () => true }), false);
});

test('preliminary GSC includes today, labels missing days and keeps source cutoff', async () => {
  const { collectPreliminaryGsc } = await load('preliminary');
  const requests = [];
  const fetchImpl = async (_url, opts) => {
    const body = JSON.parse(opts.body); requests.push(body);
    const metric = { clicks: 2, impressions: 20, ctr: .1, position: 5 };
    return { ok: true, json: async () => body.dimensions.length === 1
      ? { metadata: { first_incomplete_date: '2026-12-01' }, rows: ['2026-11-30','2026-12-01','2026-12-02'].map(date => ({ keys:[date], ...metric })) }
      : { rows: [{ keys:['2026-12-01','https://x.test/'], ...metric }] } };
  };
  const report = await collectPreliminaryGsc({ accessToken:'mock', now:new Date('2026-12-02T16:00:00Z'), fetchImpl });
  assert.ok(requests.every(r => r.dataState === 'all'));
  assert.equal(requests.length,8);
  assert.ok(requests.some(r => r.dimensions.length===2 && r.startDate === '2026-12-02' && r.endDate === '2026-12-02'));
  assert.equal(report.days[0].metrics, null);
  assert.deepEqual(report.days.slice(-3).map(d => d.status), ['final','preliminary','partial-current-day']);
  assert.equal(report.pageRows[0].status,'preliminary');
  assert.equal(report.purpose,'awareness-only');
});

test('preliminary GSC handles missing metadata and page failure without invented zeros', async () => {
  const { collectPreliminaryGsc } = await load('preliminary');
  const fetchImpl = async (_url, opts) => JSON.parse(opts.body).dimensions.length === 1
    ? { ok:true, json:async()=>({ rows:[{ keys:['2026-12-01'], clicks:0, impressions:5, ctr:0, position:4 }] }) }
    : { ok:false, status:503 };
  const report = await collectPreliminaryGsc({ accessToken:'mock', now:new Date('2026-12-02T16:00:00Z'), fetchImpl });
  assert.equal(report.days[5].status,'completeness-unconfirmed');
  assert.equal(report.days[5].metrics.clicks,0);
  assert.equal(report.days[6].status,'unavailable');
  assert.equal(report.pageRows,null);
});

test('per-day quotas retain the newest days even when older page results exceed the cap', async () => {
  const { collectPreliminaryGsc } = await load('preliminary');
  const requests = [];
  const dates = ['2026-11-26','2026-11-27','2026-11-28','2026-11-29','2026-11-30','2026-12-01','2026-12-02'];
  const metric = { clicks:1, impressions:10, ctr:.1, position:5 };
  const fetchImpl = async (_url,opts) => {
    const b=JSON.parse(opts.body); requests.push(b);
    if (b.dimensions.length === 1) return {ok:true,json:async()=>({metadata:{first_incomplete_date:'2026-12-01'},rows:dates.map(d=>({keys:[d],...metric}))})};
    if (b.startDate==='2026-11-27') return {ok:false,status:503};
    return {ok:true,json:async()=>({rows:Array.from({length:200},(_,i)=>({keys:[b.startDate,'https://x.test/'+i],...metric}))})};
  };
  const r=await collectPreliminaryGsc({accessToken:'mock',now:new Date('2026-12-02T16:00:00Z'),fetchImpl});
  assert.equal(requests.length,8);
  assert.ok(requests.filter(b=>b.dimensions.length===2).every(b=>b.startDate===b.endDate && b.rowLimit===140));
  assert.equal(r.pageRows.length,840);
  assert.equal(r.pageRows.filter(row=>row.date==='2026-12-02').length,140);
  assert.equal(r.pageRows.filter(row=>row.date==='2026-12-01').length,140);
  assert.equal(r.pageCoverage,'partial-days-top-rows-not-exhaustive');
  assert.equal(r.pageDays[1].status,'unavailable');
});
