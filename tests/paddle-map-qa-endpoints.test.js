const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveQaEndpoints } = require('../scripts/paddle-map-qa-endpoints.cjs');
function fixture(ids = ['dnr:new-a', 'dnr:new-b']) {
  const [a,b] = ids;
  const common = { water:{name:'Au Sable River'}, publicAccess:'yes', sources:['dnr'], putIn:true,takeOut:true };
  return [{ schema:'paddle-sites/v1', generatedAt:'same', sites:[
    {...common,id:a,name:'Keystone Landing State Forest Campground',lat:44.66572,lon:-84.62174,details:{carParking:3}},
    {...common,id:b,name:'Stephans Bridge',lat:44.67906,lon:-84.57351,details:{carParking:6}}
  ]}, {schema:'paddle-floats/v1',generatedAt:'same',floats:{[a]:{river:'Au Sable River',legs:[{to:b,km:5.2,hazards:[]}]}}}];
}
test('QA resolves the exact same public run with current DNR IDs', () => {
  for(const ids of [['dnr:prev-a','dnr:prev-b'],['dnr:new-a','dnr:new-b']])
    assert.deepEqual(resolveQaEndpoints(...fixture(ids)), {keystone:ids[0],stephans:ids[1]});
});
test('QA fails closed on wrong generation, ambiguity, wrong launch, or missing exact leg', () => {
  const mutations = [
    ([a,b])=>{b.generatedAt='different'},
    ([a])=>{a.sites.push({...a.sites[0],id:'duplicate'})},
    ([a])=>{a.sites[0].lat=43},
    ([a])=>{a.sites[1].publicAccess='unknown'},
    ([a])=>{a.sites[1].details.carParking=0},
    ([a,b])=>{b.floats[a.sites[0].id].legs[0].to='wrong'},
    ([a,b])=>{b.floats[a.sites[0].id].legs[0].hazards.push('dam')}
  ];
  for(const mutate of mutations){const sample=fixture();mutate(sample);assert.throws(()=>resolveQaEndpoints(...sample),/Paddle QA/);}
});
