# Repository-level coding instructions

**Experience OS 2.0 activation:** On every new visitor tool, substantial redesign or meaningful interaction, resolve `design-systems/experience-os-v1/manifest.json` on `main` and read `design-systems/experience-os-v1/docs/EXPERIENCE_OS_2.md` before choosing a design. Follow its three credible concepts, measured visitor decisions, independent creative acceptance (EVS >=90, each dimension >=85), vetoes and separate engineering gates. Do not use the retired 1.2.1 score as a second creative vote. Small repairs stay proportionate; no portfolio-wide redesign, automatic merge or unmeasured benefit claim. Report the resolved version and evidence; do not assume separate repositories or chats loaded these instructions.

For an ordinary request to build, improve or continue a tool, apply [the root tool workflow](../AGENTS.md#build-improve-or-continue-a-visitor-tool) before editing.

Read the repository root `AGENTS.md` before any change, starting with its **Start here: where each job starts** table (navigation only; the linked documents keep every requirement), and route tasks and single-lead skills via `docs/PRODUCT_ENGINEERING_OS.md` (`change-intake` before opening a PR). Preserve authoritative extracted-tool repositories, SEO/canonical/Person identity, existing ad configuration, source accuracy, no-Redis policy and all owning-repo test gates.

**Pull request review:** choose review by cumulative risk under `change-intake` section 3. There is no default or mandatory Codex review: use the active agent's three-hat stress test by default for low/moderate/high risk, escalate unresolved high risk, retain independent critical review, exact-head receipts, and the owner's explicit merge authorization.

**Growth figures stay private:** never put Search Console, GA4 or AdSense figures (clicks, impressions, CTR, position, earnings, RPM, views, sessions) in commits, PRs, reviews, comments, issues or docs. Cite page paths and direction only (AGENTS.md, Private growth data for agents).

**Default EXPERIENCE_OS_V1 governance:** For any new visitor-facing tool, substantial interface redesign or new meaningful interaction, consult `design-systems/experience-os-v1/AGENTS.md` and its linked research, pattern, technology, accessibility and QA documentation **without requiring the owner to invoke a template name**. Write a brief for substantial work, test rendered mobile/desktop experiences, and capture a reusable lesson. Small corrections/bug fixes need only relevant guardrails. This package guides experience research; it does not require React, Rust, 3D or a shared page layout. Never claim CI or browser verification not actually performed.

**Penpot is opt-in:** When the user specifically asks for Penpot, read `.agents/skills/penpot-design/SKILL.md` and `docs/PENPOT_DESIGN_WORKFLOW.md`. Do not equate repository MCP configuration with a live authenticated design session. Leave the default Experience OS and Foundry process unchanged for other work.

**Experience Investment:** For substantial new visitor tools, major UI reviews and requested redesigns, consult .agents/skills/experience-investment/SKILL.md and its reference guides. Choose a visitor-task-specific composition and meaningfully different interaction, rather than applying the Michigan Snow Totals style to every page. For proposals/reviews, do not edit code; when implementation is requested, follow research with actual source changes and browser/CI proof. Existing Experience OS, Foundry, owner, ads, SEO and Penpot opt-in rules remain authoritative.

**REA is explicit-use only:** When the owner directly requests REA for a named, authorized investigation, consult `.agents/skills/rea/SKILL.md` and `docs/REA_DEVELOPMENT_WORKFLOW.md`. Do not auto-run REA, register MCP, add dependencies, or invoke it for routine Experience Investment, Foundry or Penpot work.


**Playwright browser QA:** For Playwright requests and significant interactive, map or responsive UI work, read `.github/skills/playwright-browser-qa/SKILL.md` and `docs/PLAYWRIGHT_BROWSER_QA_WORKFLOW.md`. Use an executable browser for screenshots, state changes and console/network evidence, then targeted regression tests and full CI. No browser runtime or MCP server is installed by the skill alone.

**Agent Browser investigation (opt-in):** For requested AI-led browser exploration, read `.github/skills/agent-browser-qa/SKILL.md` and `docs/AGENT_BROWSER_WORKFLOW.md`. The optional local smoke runner uses an installed Agent Browser CLI; do not assume browser execution is available or add production dependencies/MCP. Playwright remains the regression gate. Preserve existing source, SEO, Auto ads, maps and CI rules.
