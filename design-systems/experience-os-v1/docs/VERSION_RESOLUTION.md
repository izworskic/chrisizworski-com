# Experience OS: canonical name and release selection

**Package ID:** `EXPERIENCE_OS_V1`. **Owning repository:** `izworskic/chrisizworski-com`. **Canonical path:** `design-systems/experience-os-v1/`. **Default rule:** resolve unqualified Experience OS to the active main manifest; explicit v1.2 is historical.

**Source of truth:** `manifest.json` at that path on the repository's default `main` branch. The owner-authorized 2.0 activation takes effect only when this manifest is merged to main. 1.2.1 is historical. Check `main` on each new task; the number in this note can become outdated.

## One framework; multiple historical names

| User phrase or code identifier | Required resolution |
| --- | --- |
| "Experience OS" / "use the experience OS" | Active released package at the canonical path on `main` |
| "Experience OS v1.2" / "use v1.2" | Latest released 1.2.x historically, 1.2.1; resolve an immutable reviewed revision |
| "EXPERIENCE_OS_V1" / folder `experience-os-v1` | Stable package ID/path, **not** a downgrade instruction or a separate design system |
| "v1.2.1 exactly" | The exact release if still on `main`; otherwise use an immutable reviewed commit or version tag that actually exists |
| "v1.2.0 exactly" or another historical version | Resolve to an existing immutable commit/tag and explicitly name it; do not pretend a stale feature branch is a released version |
| "v1.3" or "v2" | Resolve explicit v2 to the current released 2.x main manifest; otherwise report candidate status |

## Agent workflow (required for new substantial tool work)

1. **Read the tool's owning repository's `AGENTS.md` first.** It may be different from this site repository. Do not transplant implementation or move canonical ownership across repos.
2. Find this canonical `main` manifest and read `AGENTS.md`, `README.md`, `docs/EXPERIENCE_OS_2.md`, `docs/CONNECTED_EXPERIENCE_CONTRACT.md`, `docs/V1_2_OPERATING_KIT.md`, `docs/PILOT_LESSONS_V1_2.md`, `docs/GOOSEBERRY_PILOT_20261031.md`, and relevant lifecycle, patterns, inspiration, accessibility and QA documents. Use version-specific files only if present in the resolved release.
3. Before editing, inspect open pull requests, recently merged changes, current owner/source version and deployment for the **same tool**. Adopt or extend in-flight work; do not create a parallel engine, duplicated route, forked "1.2" framework, or conflicting PR.
4. For substantive work, use the experience brief, state matrix and evidence-record checker, then run the owning repository's full CI, real browser/media/map verification and honest production/live smoke. A passing checker or Vercel READY is not evidence of user conversion.
5. If a request specifies an exact historic behavior, preserve reproducibility via a verified commit/tag; otherwise follow the active released version from `main`.
6. For extracted tools, add an adoption pointer in the **owning repository** as a reviewed change where absent. Instructions in this central site are **not automatically injected** into other repositories, other conversations or unsupported bot harnesses.

## Versions and branches

- Merged [PR #1335](https://github.com/izworskic/chrisizworski-com/pull/1335) established the initial 1.2.0 connected-state and media QA standards.
- Merged [PR #1344](https://github.com/izworskic/chrisizworski-com/pull/1344) advanced the **same package** to 1.2.1, adding the operational kit and Gooseberry lessons.
- Feature branches named `docs/experience-os-v1-2-pilot-lessons-20261031` and `feat/experience-os-v12-operational-kit-20261031` remain historic implementation branches. Their existence is not evidence of competing active releases.
- The folder name `experience-os-v1` and ID `EXPERIENCE_OS_V1` intentionally remain stable for compatibility; **do not rename the folder or introduce a second v1.2 folder**.
- A new patch version changes the `main` manifest after PR review/tests. Do not edit `manifest.version` just to enforce this selection policy.

**Short answer for any agent:** unqualified Experience OS resolves to the released main manifest. Use the active main manifest (2.1.0 after reviewed merge). Historical v1.2 remains reproducible through a verified 1.2.1 commit; do not downgrade current work or apply both scorecards.
