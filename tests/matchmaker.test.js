const test = require("node:test");
const assert = require("node:assert/strict");
const { chooseVarieties, match, varieties } = require("../lib/matchmaker");

test("matchmaker returns three unique, renderable varieties", () => {
  const result = chooseVarieties({
    zone: "Zone 6a: Bay City, Michigan area",
    sun: "Full sun: 8+ hours",
    space: "Medium in-ground garden",
    experience: "Beginner",
    goal: "Best flavor",
  });
  assert.equal(result.length, 3);
  assert.equal(new Set(result.map((item) => item.name)).size, 3);
  for (const item of result) {
    assert.ok(item.name);
    assert.ok(item.type);
    assert.ok(item.why.length > 80);
    assert.ok(item.seed_saving.length > 80);
  }
});

test("small, shaded spaces receive container-capable recommendations", () => {
  const result = chooseVarieties({
    zone: "Zone 5",
    sun: "Partial shade: 4 to 6 hours",
    space: "Very small space: balcony or patio",
    experience: "Beginner",
    goal: "High yield",
  });
  assert.equal(result.length, 2);
  assert.deepEqual(new Set(result.map(x=>x.type)),new Set(["Lettuce","Kale"]));
});

const base={zone:"6a",sun:"full",space:"raised",experience:"beginner",goal:"flavor"};
test("all 1024 choices enforce sunlight and space before ranking",()=>{
 let count=0;
 for(const zone of ["3-4","5","6a","6b-7"])for(const sun of ["full","mostly","partial","shade"])for(const space of ["large","medium","raised","balcony"])for(const experience of ["beginner","intermediate","experienced","expert"])for(const goal of ["flavor","seed","yield","rare"]){
   const a={zone,sun,space,experience,goal},r=match(a),min={full:8,mostly:6,partial:4,shade:0}[sun];
   const eligible=varieties.filter(v=>v.sun<=min&&v.spaces.includes(space));
   assert.equal(r.varieties.length,Math.min(3,eligible.length));
   assert.ok(r.varieties.every(v=>eligible.some(e=>e.name===v.name)&&v.fits.season===null));
   assert.ok(r.alternatives.every(v=>v.fit==="conditional"&&!v.fits.sun&&v.fits.space));
   assert.equal(new Set([...r.varieties,...r.alternatives].map(v=>v.name)).size,r.varieties.length+r.alternatives.length);
   assert.deepEqual(chooseVarieties(a).map(v=>v.name),r.varieties.map(v=>v.name));count++;
 }
 assert.equal(count,1024);
});
test("under four hours does not certify a match; only leafy trials",()=>{
 const r=match({...base,sun:"shade",space:"balcony"});
 assert.equal(r.status,"NO_MATCH");assert.equal(r.varieties.length,0);
 assert.deepEqual(new Set(r.alternatives.map(v=>v.type)),new Set(["Lettuce","Kale"]));
});
test("unknown fields, null, injection-like and unsupported zones are invalid",()=>{
 for(const key of Object.keys(base))for(const bad of ["",null,8,{},'"] input[name="sun', "unknown"]){
   const r=match({...base,[key]:bad});assert.equal(r.status,"INVALID");assert.deepEqual(r.varieties,[]);
 }
 assert.equal(match(null).status,"INVALID");
});
test("same-season seed saving does not confuse food maturity with seed maturity",()=>{
 const r=match({...base,sun:"partial",goal:"seed"});
 const kale=r.varieties.find(x=>x.type==="Kale");
 assert.equal(kale.seedTiming,"second-season");assert.ok(kale.reasons.some(x=>/second season/.test(x)));
 assert.equal(r.varieties[0].type,"Lettuce");
});
test("legacy API response shape and explicit invalid answer rejection",async()=>{
 const handler=require("../api/matchmaker");
 const response=()=>({code:0,body:null,setHeader(){},status(n){this.code=n;return this;},json(x){this.body=x;return this;}});
 const a=response();await handler({method:"POST",body:{...base,sun:"unknown"}},a);assert.equal(a.code,400);
 const b=response();await handler({method:"POST",body:{...base,sun:"shade"}},b);assert.equal(b.code,200);assert.deepEqual(b.body.varieties,[]);
 const c=response();await handler({method:"POST",body:base},c);assert.equal(c.code,200);assert.deepEqual(Object.keys(c.body.varieties[0]).sort(),["name","seed_saving","type","why"]);
});
