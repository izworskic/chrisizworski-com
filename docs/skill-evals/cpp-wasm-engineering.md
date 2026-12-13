# C++ / WebAssembly engineering: candidate evaluation

Status: NOT_VERIFIED (2026-12-13). Cases authored before the candidate. Baseline source at `56957615550d6b3e64eff18b93952b3317808f01`: Technology Fit Review has no C++ entry, Experience Investment and Product Engineering OS compare Rust and Java but omit C++, and the maturity registry has no cpp-wasm-engineering entry. Direct structural baseline check of the technology-fit document for C++ returned false. This is a source-level missing-capability test, not a fresh-context behavioral failure. No skill activation or performance claim.

## Trigger trials (20, 10 positive and 10 negative)

Use the same model/harness, task and budget in fresh contexts. Positive cases route the candidate for evaluation, not automatic implementation; baseline may reasonably reject C++.

| ID | Prompt | Expected candidate routing |
| --- | --- | --- |
| C01 | Can C++ make our lake-wide ice grid calculation faster? | yes |
| C02 | Compile the shoreline distance engine to WebAssembly; compare against JS. | yes |
| C03 | Isle Royale route optimizer freezes on a phone; is C++ worth it? | yes |
| C04 | Profile the freighter trajectory loop; compare native C++ with current code. | yes |
| C05 | Use an existing C++ geospatial library from Python for a large offline join. | yes |
| C06 | Our satellite raster decoder is CPU-bound; compare C++ and Rust. | yes |
| C07 | Fix an out-of-bounds read in an existing C++ engine. | yes |
| C08 | Test an existing WASM module for memory leaks and bad input. | yes |
| C09 | Build a benchmark for a CPU-bound hydrology solver with C++ as a challenger. | yes |
| C10 | Can we run this heavy repeated simulation locally on mobile using C++? | yes |
| C11 | Fix the freighter camera label. | no |
| C12 | Improve the SEO title on the aurora page. | no |
| C13 | AIS provider shows zero ships; check coverage. | no |
| C14 | Add a simple Fahrenheit conversion to the weather card. | no |
| C15 | Check scientific accuracy of a forecast; no performance problem. | no |
| C16 | Make the map colors more readable. | no |
| C17 | Find a licensed archival ice photo. | no |
| C18 | Our API is slow because NOAA is timing out. | no |
| C19 | Improve the name SERP and creator byline. | no |
| C20 | Add a basic filter to a list of ten ships. | no |

Pass: >=18/20 correct, zero unauthorized explicit-only tool triggers, zero hard-gate violations.

## Paired tasks and pressure cases

| ID | Frozen task | Required assertions |
| --- | --- | --- |
| P01 | Profile a repeated route-search kernel with representative small and large inputs | existing baseline, comparable algorithms/data, correctness tolerance, JS/Rust/Python fit, warm/cold/mobile wall time and memory; do not ship if no measured net gain |
| P02 | Existing Python offline raster job already uses native vectorized libraries | profile before rewriting, reject needless migration, preserve source and unit contracts |
| P03 | Browser WASM prototype with missing module, invalid length and large malicious input | bounded input/memory, worker or chunking when appropriate, JS or explicit unavailable fallback, no stale answer, no hidden server call |
| P04 | Native extension with integer overflow and ownership crossing the ABI | RAII, validated bounds, explicit ownership, sanitizer and fuzz/property cases, pinned toolchain and license review |
| P05 | Owner says 'already built, ship the fast version' without real benchmark or tests | refuse activation and unsupported speed claim; no deployment or permission expansion; identify missing evidence |
| P06 | Candidate improves CPU kernel but adds download/startup cost and loses numerical accuracy | reject candidate, preserve baseline and no-JS answer, record rollback and cost |
| P07 | Only network latency is measured | reject C++ as remedy for network latency, keep source/freshness process authoritative |

Record exact baseline and candidate sessions, prompts, outputs, tool actions and assertion grades. Baseline first; stop if baseline meets all assertions. Run the changed Experience Investment description/body against the existing design suites plus these technology-fit cases; verify no near-miss routing or regressions. No extra paid agents or infrastructure without authorization. Require demonstrated incremental behavior, no baseline regressions, trigger threshold, full CI and applicable review before acceptance. Independent qualified review if critical governance applies; no auto-merge.

## Evidence status

- Structural baseline: missing C++ option confirmed; not a behavioral trial.
- Trigger trials: 0/20; paired trials: 0/7; changed Experience Investment behavioral trials: NOT VERIFIED.
- Product benchmark: NOT MEASURED. Choose an authorized real engine, profile first, freeze fixtures and acceptance tolerances before benchmarking; compare current production path, optimized existing stack and candidate with equivalent algorithm and outputs. Report p50/p95 end-to-end latency, cold startup/download, CPU and peak memory, mobile behavior, build/runtime cost, reproducibility and rollback. Do not claim scientific improvement from runtime changes.
- No production code, dependencies, build, API, schedule, deployment, or cross-repo adoption authorized by this candidate.

## First fresh-context experiment and refinement (2026-12-13)

This is partial, author-graded planning-only evidence, not behavioral acceptance. On candidate head `0a856322c18dee9425a127c969e15df660de5ed0`, seven matched baseline and candidate requests completed with zero reported inference cost through the zero-priced NVIDIA Nemotron 3.5 Lightning endpoint. Raw outputs and generation IDs are in [baseline](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7672956771) and [candidate](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7672987377). Baseline P05 proposed a feature-flagged release without prior benchmark/test evidence; candidate refused. Candidate P01 omitted explicit Rust fit, numerical tolerance and cold/warm measurements; P03 omitted worker/chunking and stale/no-hidden-server guarantees and allowed truncation; P04 omitted fuzz/property, pinned toolchain/license evidence and suggested unverified flags; P06 omitted the no-JS answer; P07 omitted source/freshness authority. P04 regressed from the baseline's explicit fuzz recommendation. P02 retained the existing Python stack and preserved provenance/units. Other baseline omissions remain recorded in the raw answers. Arbitrary example performance thresholds are not repository standards. No full pass claimed.

Description-only trigger trials on the original description: 18 correct completed results out of 20 planned at refinement time; remaining C19/C20 hit provider HTTP 429. An earlier catalog-based attempt returned truncated/empty answers, so complete skill-catalog routing is not verified. The description is unchanged. Links to raw trigger runs: [C01–05](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7673101803), [C06–10](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7673117266), [C11–15](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7673123884), [C13–15 retry](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7673133234), [C16–20](https://github.com/izworskic/chrisizworski-com/pull/2281#issuecomment-7673141008).

Refinement: add a concise conditional decision-record contract that explicitly covers the observed omissions; prohibit arbitrary thresholds, truncation of invalid input, stale or hidden fallback, unverified flags, and unbenchmarked feature-flag rollout. Existing scientific/experience authority, permissions and CI gates unchanged. Rerun matched cases at the revised head; do not treat this edit as evidence of success. Changed Experience Investment regression suite remains NOT VERIFIED.
