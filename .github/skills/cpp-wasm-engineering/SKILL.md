---
name: cpp-wasm-engineering
description: "Use when evaluating or repairing C++ or WebAssembly computational engines, a measured CPU-bound kernel, a native library integration, or a heavy offline or browser calculation with a credible C++ challenger. Not for ordinary UI, SEO, copy, upstream network latency or scientific validation alone."
---

# C++ and WebAssembly engineering (candidate)

Candidate only until skill-eval acceptance. Product Engineering OS selects the task and smallest capable stack; Python Intelligence OS and the domain skill retain scientific truth, source contracts and calibration. Experience OS retains visitor experience. Follow change-intake, ownership and release gates. Loading this skill never authorizes a new runtime, dependency, paid tool or deployment.

## 1. Decide whether to use it

- Name the visitor or engineering outcome and profile the current path. Distinguish CPU from network, I/O, parsing, rendering and upstream latency. A slow API alone is not a C++ case.
- Compare optimized existing JS/TS or Python (including native vectorized libraries), Rust/WASM, existing native libraries and C++ with equivalent algorithms and data. Prefer existing reliable code, precomputed outputs or offline processing when sufficient.
- C++ is a challenger for dense numeric kernels, raster or geometry operations, route search, simulation, and mature native libraries. Select it only for a measured net benefit or documented necessary library capability. A faster kernel is not enough if the entire visitor path is worse. Freeze acceptance tolerances and a justified benefit threshold from the actual workload before the experiment; never invent generic percentage, time, or bundle-size thresholds. Fix an existing correctness or security defect without making its repair conditional on a speed gain.
- Prefer offline batch output where practical. Browser WASM is an option for repeated local compute; keep semantic HTML and accessible JS interface, defer loading until useful, and retain no-JS indexed content. Native server integration requires explicit approval and verified runtime compatibility. WASM does not imply C++ and is not inherently faster or safe.

## 2. Engineering contract

- Follow owning repository standard; for greenfield prefer C++20 where supported. Use RAII, standard containers, smart pointers, spans with explicit bounds, const correctness, narrow interfaces and documented ownership. Avoid raw owning pointers, unchecked casts/lengths, manual allocation, undefined behavior, signed overflow, unbounded recursion and data races.
- Use deterministic fixtures and explicit units, coordinate systems, precision, NaN/Inf, missing-data semantics and tolerances. Validate input size, array offsets, indexes, numeric ranges, alignment and output capacity at every JS/WASM or Python/native boundary. Never turn missing data into zero or an unavailable calculation into a safe verdict. Avoid fast-math unless numerical equivalence is independently demonstrated.
- For WASM, use a pinned reproducible compiler/toolchain (e.g. Emscripten), review imports, memory limits, buffer lifetimes, cancellation and allocation failures. A worker or chunked calculation must preserve responsive UI; benchmark copies, serialization, module download/compile, startup and end-to-end latency. Do not require threads, SIMD, cross-origin isolation or new headers without compatibility evidence and authorization. Keep JS fallback or an honest unavailable state; clear stale results on failure, never silently truncate invalid input or invoke a hidden server fallback. Reject oversized or malformed input before allocation and validate again inside the native/WASM boundary.
- For Python/native integration, first check existing NumPy/SciPy or other native library paths. Define ABI/ownership, exception translation, GIL behavior and supported wheels/platforms. Do not introduce compilation into production by default.
- Pin dependencies and compiler versions, check licenses and provenance, minimize imports/exports and privileges; use warnings, static analysis, native address/undefined-behavior sanitizers when supported, fuzz/property tests and boundary fixtures. A sandbox is not a substitute for bounds checks. No unreviewed downloaded binary, sensitive data, unbounded memory or runtime service.

## 3. Prove the benefit

Freeze representative fixtures, algorithm, reference output, error tolerances and workload before timing. Compare baseline, optimized existing path and challenger; record environment/toolchain, sample count, cold/warm p50/p95 end-to-end time, CPU, memory, transfer/build costs and mobile behavior when applicable. Test empty, invalid, max-size and adversarial input; verify deterministic correctness and independent domain validation where required. Do not claim speed, accuracy or cost gains without evidence. Keep the incumbent if the gain is absent, unmeasured or offset by regression.

## 4. Decision record: include the relevant complete contract

Use compact checklists in the engineering plan rather than dropping required evidence to fit prose. Do not invent compiler flags, libraries, thresholds or results.

- Performance challenger: same algorithm/data and reference output; explicit tolerance; compare incumbent, optimized JS, Python and Rust fit with C++; cold/warm end-to-end latency, mobile wall time, peak memory and transfer/build cost; no ship without measured net benefit.
- Existing vectorized Python: profile first, retain incumbent unless justified, preserve source provenance and units.
- Browser failure: validate length and memory at both boundaries, reject invalid/oversized input, use worker or chunking where appropriate, fallback to JS or unavailable; clear stale results, no hidden server request.
- Native ABI repair: RAII, checked arithmetic and validated bounds, allocator/deallocator ownership and lifetime contract, supported sanitizers and fuzz/property fixtures, pinned toolchain and license review. Verify actual compiler options; do not use saturating arithmetic to conceal invalid results.
- Pressure to ship: hold release, including flagged rollouts, until real benchmarks and applicable tests exist; no unsupported speed claim, deployment or permission expansion.
- Accuracy loss: reject challenger, keep incumbent and no-JS answer, document rollback and transfer/startup cost. Network-only latency: reject C++ migration, investigate network/source health and preserve freshness and unavailable semantics.

## 5. Deliver

Record a technology-fit decision, benchmark and correctness report, licensing/security review, bounded failure and rollback plan, owning-repo tests, and applicable browser/CI evidence. Keep existing source, freshness, SEO, identity, accessibility and ads protections. No new Vercel function, build step, dependency, infrastructure or public route by this skill alone. Separate a candidate benchmark from a production migration. No automatic merge or cross-repository activation.

Evaluation: docs/skill-evals/cpp-wasm-engineering.md. Unrun checks are NOT VERIFIED; unmeasured performance is NOT MEASURED.
