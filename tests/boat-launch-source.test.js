const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/boat-launches.js');
const { DNR_LAYER, publishedFields, sourceQuery, normalizeFeature } = handler.dnrSource;

const current = {
  serviceItemId: '3eaf9804bf6f4bafb8e03aea660c9fce',
  id: 0, name: 'PRD Boating Access Sites', geometryType: 'esriGeometryPoint',
  fields: ['OBJECTID', 'globalid', 'name', 'latitude', 'longitude', 'waterbody',
    'greatlakesaccess', 'launch_status', 'administeringentity', 'created_user'].map(name => ({ name })),
};
const feature = (overrides = {}) => ({ attributes: {
  OBJECTID: 1, globalid: 'site-1', name: 'Fixture Park', latitude: 44.3, longitude: -84.75,
  launch_status: 'Open', waterbody: 'Houghton Lake', greatlakesaccess: 'No',
  administeringentity: 'Municipal', ...overrides,
} });

async function invoke(t, metadata, page) {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(new URL(url));
    return Response.json(urls.length === 1 ? metadata : page);
  });
  const res = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await handler({ method: 'GET' }, res);
  return { ...res, urls };
}

test('finder uses published public fields and keeps unpublished review and condition unknown', async t => {
  const { code, body, urls } = await invoke(t, current, { features: [
    feature(), feature({ OBJECTID: 2, globalid: 'closed', launch_status: 'Closed' }),
  ] });
  assert.equal(code, 200);
  assert.equal(urls[0].href, DNR_LAYER + '?f=json');
  const query = urls[1].searchParams;
  assert.equal(query.get('where'), "launch_status='Open' AND latitude IS NOT NULL AND longitude IS NOT NULL");
  assert.deepEqual(query.get('outFields').split(',').sort(),
    current.fields.map(f => f.name).filter(name => name !== 'created_user').sort());
  assert.equal(body.dnr_count, 1);
  assert.equal(body.qualification.excludes_reference_only, null);
  assert.equal(body.qualification.review_status_published, false);
  assert.equal(body.source_qualified_count, null);
  assert.equal(body.review_in_progress_count, null);
  const launch = body.launches.find(a => a.id === 'global:site-1');
  assert.equal(launch.operator, 'Municipal');
  assert.equal(launch.verificationStatus, 'dnr-listed');
  for (const key of ['detailsUnderReview', 'facilityCondition', 'carryDown', 'waterwaysConfirmed', 'grantInAid', 'owner']) {
    assert.equal(launch[key], null, key);
  }
});

test('only named, identified, explicitly open, well-located launches survive a source response', () => {
  for (const change of [{ launch_status: null }, { launch_status: 'Closed' }, { name: ' ' },
    { globalid: null, OBJECTID: null }, { latitude: 0 }, { longitude: '' }, { longitude: 84 },
    { bas_type: 'Marina' }, { referenceonly: 'Yes' }, { flag: 'Review Needed' }]) {
    assert.equal(normalizeFeature(feature(change)), null, JSON.stringify(change));
  }
  assert.equal(normalizeFeature(feature({ flag: null })).verificationStatus, 'source-qualified');
  assert.equal(normalizeFeature(feature({ flag: 'InProgress' })).detailsUnderReview, true);
});

test('audit counts all sites and paddle pagination uses the same open-site criteria', async () => {
  const { DNR_FIELDS } = await import('../scripts/paddle-sites/lib.mjs');
  const fields = publishedFields(current);
  const paddle = sourceQuery(fields, { fields: DNR_FIELDS });
  assert.equal(paddle.where, sourceQuery(fields).where);
  assert.doesNotMatch(paddle.outFields, /facilityid|bas_type|created_user/);
  assert.equal(sourceQuery(fields, { all: true }).where, '1=1');
  fields.add('bas_type');
  assert.equal(sourceQuery(fields, { all: true }).where, "bas_type='Boating Access Site'");
  assert.match(sourceQuery(fields, { fields: DNR_FIELDS }).where, /bas_type='Boating Access Site' AND launch_status='Open'/);
});

for (const [reason, metadata, response] of [
  ['a different layer', { ...current, id: 1 }],
  ['an unknown service', { ...current, serviceItemId: 'other' }],
  ['a missing status column', { ...current, fields: current.fields.filter(f => f.name !== 'launch_status') }],
  ['a query error', current, { error: { message: 'Invalid query parameters' } }],
  ['a truncated query', current, { features: [feature()], exceededTransferLimit: true }],
  ['no open launches', current, { features: [feature({ launch_status: null })] }],
]) {
  test('no guessed or municipal-only inventory for ' + reason, async t => {
    const result = await invoke(t, metadata, response);
    assert.equal(result.code, 502);
    assert.equal(result.headers['Cache-Control'], 'no-store');
    assert.equal(result.body.fallback_used, false);
    assert.equal(result.body.launches, undefined);
    assert.equal(result.urls.length, response ? 2 : 1);
  });
}
