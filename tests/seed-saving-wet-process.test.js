import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('seed saving separates cleaning methods and cautions against discarding floating squash seed',()=>{
 const s=readFileSync('public/heirloom-seed-saving-guide/index.html','utf8');
 assert.match(s,/For tomatoes,[\s\S]{0,200}ferment/);
 assert.match(s,/Squash and pumpkins do not need fermentation/);
 assert.match(s,/viable squash seeds float/);
 assert.match(s,/do not discard seed solely because it floats/);
 assert.match(s,/https:\/\/seedsavers\.org\/grow-tomato\//);
 assert.match(s,/https:\/\/seedsavers\.org\/grow-squash\//);
 assert.doesNotMatch(s,/since good seed sinks/);
});
