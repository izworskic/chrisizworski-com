const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname,"../design-systems/experience-os-v1");

test("Experience OS routes ad proposals through its brief, review and quality checks", () => {
  const read = file => fs.readFileSync(path.join(root,file),"utf8");
  for (const file of ["docs/EXPERIENCE_OS_2.md","docs/QA_SCORECARD.md","templates/EXPERIENCE_BRIEF.md"])
    assert.match(read(file),/ADVERTISING_REVIEW\.md/);
  assert.match(read("docs/ADVERTISING_REVIEW.md"),/reviewAdExperience/);
});

test("an incomplete or blocked visitor task cannot be cleared by duplicate samples or inferred success",async()=>{
  const {reviewAdExperience, widths, states}=await import("../design-systems/experience-os-v1/lib/advertising-review.mjs");
  const observations=widths.flatMap(width=>states.map(state=>({width,state,answerPreserved:true,
    controlsClear:true,layoutStable:true,taskCompleted:true,focusPreserved:true,navigationClear:true})));
  const result=reviewAdExperience(observations);
  assert.equal(result.status,"ready for review");
  assert.equal(result.releaseAuthorized,false);
  assert.equal(reviewAdExperience([]).status,"incomplete");
  assert.equal(reviewAdExperience(observations.slice(1)).status,"incomplete");
  assert.equal(reviewAdExperience([...observations,observations[0]]).status,"incomplete");
  observations[0].focusPreserved="true";
  assert.equal(reviewAdExperience(observations).status,"incomplete");
  observations[5].answerPreserved=false;
  observations[7].controlsClear=false;
  const blocked=reviewAdExperience([...observations,{...observations[7],controlsClear:true}]);
  assert.equal(blocked.status,"blocked");
  assert.deepEqual(blocked.blocked,[{width:390,state:"delayed",check:"answerPreserved"},
    {width:390,state:"overlay",check:"controlsClear"}]);
});
