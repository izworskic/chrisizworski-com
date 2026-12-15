"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const paths = ["CLAUDE.md","GEMINI.md",".github/copilot-instructions.md","README.md",
  "docs/PRIVATE_COMMERCIAL_SCORECARD.md","docs/COMMERCIAL_RECOVERY_SPRINT.md","docs/gsc-native-analytics.md",
  "docs/PRODUCT_ENGINEERING_OS.md","MILLION_IMPRESSIONS_PLAYBOOK.md",
  ".agents/skills/search-demand/SKILL.md",".claude/skills/search-demand/SKILL.md",
  ".github/skills/search-demand/SKILL.md","ops/growth-command-center/AUTO_INGESTION.md",
  "ops/growth-command-center/README.md"];
test("all agent entry points lead to the same private measurement instructions",()=>{
  for (const file of paths) {
    const doc=read(file);
    assert.match(doc,/AGENTS\.md#private-growth-data-for-agents/,file);
    assert.doesNotMatch(doc,/GROWTH_AGENT_TOKEN|growth-command-center\?view=agent/,file);
  }
});
test("one private archive supports all three sources without a dashboard token",()=>{
  const instructions=read("AGENTS.md").split("## Private growth data for agents")[1].split("\n## ")[0];
  for(const phrase of ["izworskic/portfolio-analytics","health/latest.json","agent_reports","health_generated_at",
    "agent/gsc.json","agent/ga4.json","agent/adsense.json","intelligence/latest.json","intelligence/revenue.json",
    "latest_current7","mature_current7","current28","prior28","26 hours","Pacific","NOT MEASURED"]) {
    assert.ok(instructions.includes(phrase),phrase);
  }
  for(const text of [instructions,read("docs/GROWTH_QUEUE.md")]) {
    assert.doesNotMatch(text,/GROWTH_AGENT_TOKEN|growth-command-center\?view=agent/);
  }
});
