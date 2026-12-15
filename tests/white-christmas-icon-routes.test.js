const {test} = require('node:test');
const assert = require('node:assert/strict');
const {rewrites} = require('../vercel.json');
test('holiday icons resolve as exact filenames at the White Christmas asset owner', () => {
  for (const name of ['arrow','confidence','data','forecast','history','location','ruler','seasonal','share','snowpack']) {
    const path = '/assets/wc-icon-' + name + '.svg';
    const routes = rewrites.filter(rule => rule.source === path);
    assert.equal(routes.length,1,path);
    assert.equal(routes[0].destination,'https://national-white-christmas.vercel.app'+path);
  }
});
