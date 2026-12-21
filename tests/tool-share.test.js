const test = require('node:test');
const assert = require('node:assert/strict');
const share = require('../public/assets/tool-share-v1');

test('links and frames carry explicit public state only and escape markup', () => {
  assert.equal(share.url('/tools/demo/', {item:'A & B',day:'2'}),
    'https://chrisizworski.com/tools/demo/#item=A+%26+B&day=2');
  assert.throws(() => share.url('//evil.test/', {}));
  assert.throws(() => share.url('/demo/?private=1', {}));
  assert.throws(() => share.embed('/tools/', {}, 'test'));
  const frame = share.embed('/embed/demo/', {item:'town'}, '"><script>');
  assert.doesNotMatch(frame, /<script>/);
  assert.match(frame, /referrerpolicy="no-referrer"/);
});

test('manual copy stays usable without a clipboard', async () => {
  const field = {hidden:true,focus(){},select(){this.selected=true;}};
  assert.equal(await share.copy('copy', field),false);
  assert.equal(field.value,'copy');
  assert.equal(field.hidden,false);
  assert.ok(field.selected);
});
